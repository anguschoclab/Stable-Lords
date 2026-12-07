import type {
  GameState,
  Warrior,
  TournamentEntry,
  TournamentBout,
  Season,
} from '@/types/state.types';
import { FightingStyle, type TournamentId, type WarriorId } from '@/types/shared.types';
import { SeededRNG } from '@/utils/random';
import { committeeWeatherSkip } from '@/engine/ai/weatherSuitability';
import { generateFreelancer } from './utils';
import { isActive } from '@/engine/warrior/warriorStatus';
import { collectUsedWarriorNames } from '@/engine/core/warriorCollection';

/**
 * Committee selection.
 */
export function committeeSelection(
  state: GameState,
  tier: string,
  seed: number,
  lockedIds: Set<string>
): { warriors: Warrior[]; updatedLockedIds: Set<string> } {
  const rng = new SeededRNG(seed);
  const qualified: Warrior[] = [];
  const newLocks = new Set<string>();

  // Sort pool by rank
  const sortedPool = collectEligiblePool(state, lockedIds).sort((a, b) => a.rank - b.rank);

  // 1. Mandatory Invites (Top 40 of available)
  const top40 = sortedPool.slice(0, 40);
  top40.forEach((p) => {
    qualified.push(p.w);
    newLocks.add(p.w.id);
  });

  // 2. Style Champions Auto-Bid (Top 1 of each style not yet invited)
  addStyleChampions(sortedPool, qualified, newLocks);

  // 3. Bubble Watch (Fill to 64 from the next 40 candidates)
  const remainingNeeded = 64 - qualified.length;
  const bubblePool = sortedPool.filter((p) => !newLocks.has(p.w.id)).slice(0, 40);
  const shuffledBubble = rng.shuffle(bubblePool);

  shuffledBubble.slice(0, remainingNeeded).forEach((p) => {
    qualified.push(p.w);
    newLocks.add(p.w.id);
  });

  // 4. Emergency Fillers (If world population is decimated)
  if (qualified.length < 64) {
    const fillersNeeded = 64 - qualified.length;
    const usedNames = collectUsedWarriorNames(state);
    for (const w of qualified) usedNames.add(w.name);
    for (let i = 0; i < fillersNeeded; i++) {
      const freelancer = generateFreelancer(tier, i, rng, usedNames);
      usedNames.add(freelancer.name);
      qualified.push(freelancer);
    }
  }

  return { warriors: qualified.slice(0, 64), updatedLockedIds: newLocks };
}

/** Gather all active, unlocked, ranked warriors across player + rival stables. */
function collectEligiblePool(
  state: GameState,
  lockedIds: Set<string>
): { w: Warrior; rank: number; score: number }[] {
  const rankings = state.realmRankings || {};
  const pool: { w: Warrior; rank: number; score: number }[] = [];

  const collect = (roster: Warrior[], stable?: (typeof state.rivals)[number]) => {
    // G13 decline hook: a stable in crisis (RECOVERY/SURVIVAL intent) declines
    // tournament conscription for its warriors — agency over preparation,
    // not over selection math.
    const declines =
      stable?.strategy?.intent === 'RECOVERY' || stable?.strategy?.intent === 'SURVIVAL';
    if (declines) return;
    for (const w of roster) {
      if (!isActive(w)) continue;
      if (!lockedIds.has(w.id)) {
        // 🌩️ Tournament Entry Skepticism: Weather Check — consolidated gate
        if (committeeWeatherSkip(w, state.weather)) continue;

        const r = rankings[w.id];
        if (r) pool.push({ w, rank: r.overallRank, score: r.compositeScore });
      }
    }
  };

  collect(state.roster);
  state.rivals.forEach((r) => collect(r.roster, r));
  return pool;
}

/**
 * Style Champions Auto-Bid (Top 1 of each style not yet invited).
 * Single pass over the rank-sorted pool: first unlocked entry per style is
 * that style's champion. Equivalent to a per-style find() — warriors carry
 * exactly one style, so a lead locked for one style can never lead another.
 */
function addStyleChampions(
  sortedPool: { w: Warrior; rank: number; score: number }[],
  qualified: Warrior[],
  newLocks: Set<string>
): void {
  const styleLeads = new Map<FightingStyle, (typeof sortedPool)[number]>();
  for (const p of sortedPool) {
    if (newLocks.has(p.w.id)) continue;
    if (!styleLeads.has(p.w.style)) styleLeads.set(p.w.style, p);
  }
  for (const style of Object.values(FightingStyle)) {
    if (qualified.length >= 50) break;
    const lead = styleLeads.get(style);
    if (lead && !newLocks.has(lead.w.id)) {
      qualified.push(lead.w);
      newLocks.add(lead.w.id);
    }
  }
}

interface BuildTournamentArgs {
  tierId: string;
  tierName: string;
  warriors: Warrior[];
  week: number;
  season: Season;
  rng: SeededRNG;
  year?: number;
  /** Realm rankings driving canonical bracket seeding — entrants absent here
   *  seed after every ranked warrior (rng-shuffled among themselves). */
  rankings?: Record<string, { overallRank: number }>;
}

/**
 * Canonical bracket seed positions — the recursive 1,2 nesting of standard
 * bracket topology: slot order for a power-of-two bracket size, so seed 1
 * meets seed 2 only in the final, seeds 1-4 not before the semis, seeds 1-8
 * not before the quarters. Adjacent slot pairs always sum to size+1 with the
 * smaller seed in the even slot — which is why bye slots (the high seed
 * numbers of a padded field) always land in the D position.
 */
function canonicalSeedOrder(size: number): number[] {
  let order = [1, 2];
  while (order.length < size) {
    const nextSize = order.length * 2;
    const next: number[] = [];
    for (const p of order) next.push(p, nextSize + 1 - p);
    order = next;
  }
  return order;
}

/**
 * Build tournament.
 */
export function buildTournament(args: BuildTournamentArgs): TournamentEntry {
  const { tierId, tierName, warriors, week, season } = args;
  const { rng, year = 1 } = args;
  // The year must be in the id: the same season+week recurs annually, and a
  // year-2 tournament sharing an id with a completed year-1 entry makes every
  // find-by-id resolution target the stale one.
  const id = `t-${tierId.toLowerCase()}-${season.toLowerCase()}-y${year}-w${week}` as TournamentId;
  const bracket: TournamentBout[] = [];

  // Canon-adjudicated bracket seeding (2026-12-04): ranked entrants seed by
  // overallRank into canonical positions; the unranked tail seeds after them,
  // rng-shuffled among themselves so open slots still vary. Non-power-of-two
  // fields pad with empty slots — byes fall to the worst seeds and the top
  // seeds earn the easier path, exactly like real seeded tournaments.
  const rankings = args.rankings ?? {};
  const ranked: { warrior: Warrior; overallRank: number }[] = [];
  const unranked: Warrior[] = [];
  for (const w of warriors.slice(0, 64)) {
    const ranking = rankings[w.id as string];
    if (ranking) ranked.push({ warrior: w, overallRank: ranking.overallRank });
    else unranked.push(w);
  }
  ranked.sort((a, b) => a.overallRank - b.overallRank);
  const seeded = [...ranked.map((r) => r.warrior), ...rng.shuffle(unranked)];

  const n = seeded.length;
  let size = 2;
  while (size < n) size *= 2;
  const order = canonicalSeedOrder(size);
  const slots: (Warrior | undefined)[] = new Array(size);
  for (const [i, seedNum] of order.entries()) {
    if (seedNum <= n) slots[i] = seeded[seedNum - 1];
  }

  for (let i = 0; i < size; i += 2) {
    let wA = slots[i];
    let wD = slots[i + 1];
    if (!wA && !wD) continue; // unreachable by the size+1 pairing argument — defensive
    // Empty slots are always high seeds in odd positions, so a real entrant
    // never sits in D while A is empty; normalize defensively regardless.
    if (!wA) {
      wA = wD;
      wD = undefined;
    }
    if (!wA) continue;
    // An unmatched entrant takes a bye — the bout stays unresolved so round
    // resolution advances them like any other winner.
    bracket.push({
      round: 1,
      matchIndex: i / 2,
      warriorIdA: wA.id,
      warriorIdD: wD ? wD.id : ('bye' as unknown as WarriorId),
      stableIdA: wA.stableId,
      stableIdD: wD?.stableId,
    });
  }

  return {
    id,
    season,
    week,
    tierId,
    name: tierName,
    bracket,
    participants: warriors,
    completed: false,
  };
}
