/**
 * resolveChallengeClaims — canon M1 enforcement core (V24-F1 phase C3a).
 *
 * Pure deterministic resolution: no rng consumed anywhere — competition
 * tiebreaks use a week-rotated stable hash so no stable is systematically
 * favored while resolution order stays reproducible. Output feeds the
 * booking integration (C3b): winners become pre-accepted offers, losers
 * fall back to ordinary matchmaking eligibility.
 */
import { hashStr } from '@/utils/random';
import { CHALLENGE_CLASS_PRECEDENCE, type ChallengeClaim } from './types';
import type { WarriorId } from '@/types/shared.types';

/**
 * Minimal warrior view required for deterministic challenge-claim resolution.
 */
interface ClaimWorldWarrior {
  id: WarriorId;
  stableId: string;
  score: number;
  bookable: boolean;
}

/**
 * Inputs for one deterministic week of challenge-claim resolution.
 */
interface ResolveClaimsArgs {
  claims: ChallengeClaim[];
  week: number;
  warriors: ClaimWorldWarrior[];
  /** Recent-fight keys in canonical "lo|hi" sorted-id form. */
  recentPairs: Set<string>;
}

/**
 * A winning claim paired with the target and the stablemate who fulfills it.
 */
export interface ClaimBooking {
  targetId: WarriorId;
  fulfillerId: WarriorId;
  claim: ChallengeClaim;
}

/**
 * Resolution output split into booked pairings and claims that lapsed unfulfilled.
 */
interface ResolveClaimsResult {
  bookings: ClaimBooking[];
  lapsed: ChallengeClaim[];
}

const pairKey = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** Week-rotated stable ordering key — deterministic per week, rotating across
 *  weeks so same-class same-ordinal competition never systematically favors
 *  one stable. Zero rng consumed. */
function stableTiebreak(stableId: string, week: number): number {
  return hashStr(`${stableId}::${week}`);
}

/**
 * Resolves competing challenge claims into deterministic bookings and lapses.
 * Canon class precedence is applied first, then challenge ordinal, then a week-rotated
 * stable hash; no RNG is consumed.
 */
export function resolveChallengeClaims(args: ResolveClaimsArgs): ResolveClaimsResult {
  const { claims, week, warriors, recentPairs } = args;
  const bookings: ClaimBooking[] = [];
  const lapsed: ChallengeClaim[] = [];

  const byId = new Map(warriors.map((w) => [String(w.id), w]));
  const consumed = new Set<string>();

  // Group claims by target — iteration order irrelevant since we sort after.
  const byTarget = new Map<string, ChallengeClaim[]>();
  for (const c of claims) {
    const key = String(c.targetId);
    const list = byTarget.get(key) ?? [];
    list.push(c);
    byTarget.set(key, list);
  }

  // Deterministic target resolution order.
  const targetOrder = [...byTarget.keys()].sort();

  for (const targetKey of targetOrder) {
    const target = byId.get(targetKey);
    const targetClaims = byTarget.get(targetKey);
    if (!targetClaims) continue;

    // Unbookable or missing targets lapse every claim on them.
    if (!target || !target.bookable || consumed.has(targetKey)) {
      lapsed.push(...targetClaims);
      continue;
    }

    // Canon precedence walk: class, then ordinal, then week-rotated stable hash.
    const sorted = [...targetClaims].sort(
      (a, b) =>
        CHALLENGE_CLASS_PRECEDENCE[a.class] - CHALLENGE_CLASS_PRECEDENCE[b.class] ||
        a.ordinal - b.ordinal ||
        stableTiebreak(a.challengerStableId, week) - stableTiebreak(b.challengerStableId, week)
    );

    let booked = false;
    for (const c of sorted) {
      if (booked) {
        lapsed.push(c);
        continue;
      }
      const fulfiller = selectFulfiller(c, target, byId, consumed, recentPairs);
      if (fulfiller) {
        bookings.push({ targetId: target.id, fulfillerId: fulfiller.id, claim: c });
        consumed.add(String(fulfiller.id));
        consumed.add(targetKey);
        booked = true;
      } else {
        lapsed.push(c);
      }
    }
  }

  return { bookings, lapsed };
}

/** Best-fit fulfiller: the challenging stable's bookable stablemate with the
 *  closest composite score to the target — never the target itself, never a
 *  recent opponent, never already consumed. Ties break by warrior id so the
 *  pick is deterministic. */
function selectFulfiller(
  claim: ChallengeClaim,
  target: ClaimWorldWarrior,
  byId: Map<string, ClaimWorldWarrior>,
  consumed: Set<string>,
  recentPairs: Set<string>
): ClaimWorldWarrior | undefined {
  let best: ClaimWorldWarrior | undefined;
  let bestGap = Infinity;
  for (const w of byId.values()) {
    if (w.stableId !== claim.challengerStableId) continue;
    if (w.id === target.id) continue;
    if (!w.bookable || consumed.has(String(w.id))) continue;
    if (recentPairs.has(pairKey(String(w.id), String(target.id)))) continue;
    const gap = Math.abs(w.score - target.score);
    if (gap < bestGap || (gap === bestGap && best && String(w.id) < String(best.id))) {
      best = w;
      bestGap = gap;
    }
  }
  return best;
}
