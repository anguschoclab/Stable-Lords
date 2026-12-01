/**
 * Bout Offer Matchmaking
 * Helpers extracted from the Promoter Pass: stale-offer pruning, warrior
 * availability sets, score-windowed opponent search, and offer construction.
 */
import { GameState, Warrior, Promoter, BoutOffer } from '@/types/state.types';
import type { BoutOfferId, WeatherType } from '@/types/shared.types';
import { FightingStyle } from '@/types/shared.types';
import type { IRNGService } from '@/engine/core/rng/IRNGService';
import { FIGHT_PURSE, MATCHMAKING_SCORE_CONSTANTS } from '@/constants/economy';
import { getPairKey } from '@/utils/keyUtils';
import { TIER_MULTIPLIERS } from '@/engine/promoters/promoterConfig';
import {
  PERSONALITY_MATCH_SCORE_MAX_X100,
  calculatePersonalityMatchScore,
  calculatePersonalityPurseModifier,
} from '@/engine/promoters/personalityScoring';
import { calculateHype } from '@/engine/promoters/hypeCalculator';
import { selectArenaForMatchup } from '@/engine/matchmaking/arenaFit';
import {
  displayWeek,
  boutOfferAbsoluteWeek,
  boutOfferExpirationAbsoluteWeek,
} from '@/engine/core/absoluteWeek';

/**
 * Binary search: returns the first index where arr[index] >= target.
 * If all elements are < target, returns arr.length.
 */
export function lowerBound(arr: number[], target: number): number {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if ((arr[mid] || 0) < target) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return lo;
}

/**
 * Binary search: returns the first index where arr[index] > target.
 * If all elements are <= target, returns arr.length.
 */
export function upperBound(arr: number[], target: number): number {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if ((arr[mid] || 0) <= target) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return lo;
}

/**
 * Returns true if the warrior's style is heavily penalized by the current weather,
 * making them a poor choice for promoter matchmaking.
 */
export function isWeatherDisadvantaged(warrior: Warrior, weather: WeatherType): boolean {
  const isLunger = warrior.style === FightingStyle.LungingAttack;
  if (weather === 'Rainy' && isLunger) return true;
  if (weather === 'Dense Fog' && isLunger) return true;
  if (weather === 'Blizzard' && (isLunger || warrior.attributes.CN < 12)) return true;
  if (weather === 'Sandstorm' && (isLunger || warrior.style === FightingStyle.AimedBlow))
    return true;
  if (weather === 'Gale' && (warrior.style === FightingStyle.StrikingAttack || isLunger))
    return true;
  if (weather === 'Tornado') return true;
  if (weather === 'Acid Rain') return true;
  return false;
}

/**
 * Garbage collection: returns the bout offers that are still live —
 * drops offers whose bout week has passed and expired unsigned offers.
 */
export function pruneStaleBoutOffers(state: GameState): GameState['boutOffers'] {
  const newOffers: GameState['boutOffers'] = {};
  for (const [key, offer] of Object.entries(state.boutOffers)) {
    if (!offer) continue;
    const isPast = boutOfferAbsoluteWeek(offer) < state.absoluteWeek;
    const isExpired =
      boutOfferExpirationAbsoluteWeek(offer) < state.absoluteWeek && offer.status !== 'Signed';

    if (!isPast && !isExpired) {
      newOffers[key as BoutOfferId] = offer;
    }
  }
  return newOffers;
}

/**
 * Builds the set of warrior ids unavailable for new bout offers: warriors
 * already Signed/Proposed for the target week (or the week after), plus —
 * on tournament weeks — every participant in an incomplete tournament.
 */
export function collectUnavailableWarriorIds(
  state: GameState,
  offers: GameState['boutOffers'],
  targetWeek: number
): Set<string> {
  const unavailableWarriorIds = new Set<string>();
  Object.values(offers).forEach((o) => {
    const isBooked =
      (o.status === 'Signed' || o.status === 'Proposed') &&
      (boutOfferAbsoluteWeek(o) === targetWeek || boutOfferAbsoluteWeek(o) === targetWeek + 1);
    if (isBooked) {
      o.warriorIds.forEach((id) => unavailableWarriorIds.add(id));
    }
  });

  if (state.isTournamentWeek) {
    state.tournaments?.forEach((t) => {
      if (!t.completed) {
        t.participants?.forEach((p) => unavailableWarriorIds.add(p.id));
      }
    });
  }

  // Booking-locked arena champions (active or pendingReengagement titles)
  // only fight title bouts — producers must not generate ordinary offers.
  Object.values(state.arenaChampions ?? {}).forEach((t) => {
    if (t.champion && t.status !== 'dormant') unavailableWarriorIds.add(t.champion.warriorId);
  });

  return unavailableWarriorIds;
}

/**
 * Shared context for opponent scoring within a single promoter's pass.
 */
export interface OpponentSearchContext {
  promoter: Promoter;
  matchedIds: Set<string>;
  recentFightPairs: Set<string>;
  playerWarriorIds: Set<string>;
  avoidSet: Set<string>;
  challengeSet: Set<string>;
  /** V24: stable-level avoids — candidates from these stables take a score
   *  penalty rather than the hard skip individual avoids get. */
  stableAvoidSet?: Set<string>;
  /** V24: challenge multiplicity — a warrior listed N times earns
   *  CHALLENGE_BONUS × N (canon double-challenge ≈ doubles the chance). */
  challengeCounts?: Map<string, number>;
  /** V24/V26: bloodfeud entitlement targets keyed by the OWED stable —
   *  top-priority offers that also bypass the score window (canon:
   *  bloodfeuds transcend classes). Every stable spends its own marks. */
  feudTargetsByStable?: Map<string, Set<string>>;
  /** The player stable's id — the feud-owner key for roster warriors. */
  playerStableId?: string;
  /** Additive score-window width in compositeScore points (1.2). */
  gapWidth: number;
}

/**
 * Scans the score-sorted candidate window around warriorA and returns the
 * best opponent for the promoter, or null when none are eligible.
 * Pure with respect to RNG — mutates nothing in ctx.
 */
export function findBestOpponent(
  warriorA: Warrior,
  scoreA: number,
  sortedByScore: Warrior[],
  sortedScores: number[],
  ctx: OpponentSearchContext
): Warrior | null {
  const maxScoreA = Math.max(1, scoreA);

  // Additive score window (1.2) — width in compositeScore points, constant
  // at every scale. Candidate PREFERENCE still ranks by proportional gap in
  // evalOpponentCandidate; the width only gates admission.
  const minScoreB = scoreA - ctx.gapWidth;
  const maxScoreB = scoreA + ctx.gapWidth;

  // Binary search to find the contiguous window in sortedByScore
  const lo = lowerBound(sortedScores, minScoreB);
  const hi = upperBound(sortedScores, maxScoreB);

  // V24/V26 canon (Rose of Shanon): a warrior chasing its own stable's
  // bloodfeud transcends the score window and outranks every ordinary
  // candidate — player stables and rival stables alike. The searcher's
  // owed key is its stableId (rivals) or the player key (roster warriors).
  // Real constraints still apply — already booked this pass, fought within
  // the recent window, or individually avoided.
  const feudTargets = ctx.feudTargetsByStable?.get(warriorA.stableId ?? ctx.playerStableId ?? '');
  if (feudTargets?.size) {
    for (let i = 0; i < sortedByScore.length; i++) {
      const candidate = sortedByScore[i];
      if (!candidate || !feudTargets.has(candidate.id)) continue;
      if (candidate.id === warriorA.id) continue;
      if (sameStable(warriorA, candidate, ctx)) continue;
      if (ctx.matchedIds.has(candidate.id)) continue;
      if (ctx.recentFightPairs.has(getPairKey(warriorA.id, candidate.id))) continue;
      if (ctx.avoidSet.has(candidate.id)) continue;
      return candidate;
    }
  }

  if (ctx.promoter.personality === 'Greedy') {
    let bestCandidate: Warrior | null = null;
    let bestScore = -Infinity;
    for (let i = lo; i < hi; i++) {
      const candidate = sortedByScore[i];
      const scoreB = sortedScores[i];
      if (!candidate || scoreB === undefined) continue;
      const gap = Math.abs(scoreA - scoreB) / maxScoreA;
      const s = evalOpponentCandidate(warriorA, candidate, gap, ctx);
      if (s !== null && s > bestScore) {
        bestScore = s;
        bestCandidate = candidate;
      }
    }
    return bestCandidate;
  }

  return bestNonGreedyOpponent({
    warriorA,
    scoreA,
    maxScoreA,
    sortedByScore,
    sortedScores,
    lo,
    ins: Math.min(lowerBound(sortedScores, scoreA), hi),
    hi,
    ctx,
  });
}

/**
 * Adjudicated cross-stable rule (plan-45cf62bdf4039e7d Part 1b V1): promoter
 * matchmaking never pairs stablemates. An intra-stable bout is zero-sum
 * within the stable — one warrior must lose, both burn the week — and it
 * cannibalizes the exact fight supply the offer pipeline exists to create.
 * Canon establishes the principle for every matchmaking lane it specifies
 * (AIvsAI "never same-stable", tournament-bracket guards); the promoter
 * system postdates the spec. Two lanes: equal non-null stableIds (rival
 * pairs), or joint player-roster membership — roster warriors carry no
 * stableId, mirroring the feud-owner keying below.
 */
export function sameStable(
  warriorA: Warrior,
  candidate: Warrior,
  ctx: Pick<OpponentSearchContext, 'playerWarriorIds'>
): boolean {
  if (
    warriorA.stableId !== undefined &&
    candidate.stableId !== undefined &&
    warriorA.stableId === candidate.stableId
  )
    return true;
  return ctx.playerWarriorIds.has(warriorA.id) && ctx.playerWarriorIds.has(candidate.id);
}

/** Eligibility + candidate score for one window slot; null when ineligible. */
function evalOpponentCandidate(
  warriorA: Warrior,
  candidate: Warrior,
  gap: number,
  ctx: OpponentSearchContext
): number | null {
  if (candidate.id === warriorA.id) return null;
  if (sameStable(warriorA, candidate, ctx)) return null;
  if (ctx.matchedIds.has(candidate.id)) return null;
  if (ctx.recentFightPairs.has(getPairKey(warriorA.id, candidate.id))) return null;

  // Player avoid — skip avoided warriors when a player warrior is in the matchup
  if (ctx.playerWarriorIds.has(warriorA.id) && ctx.avoidSet.has(candidate.id)) return null;
  if (ctx.playerWarriorIds.has(candidate.id) && ctx.avoidSet.has(warriorA.id)) return null;

  const personalityScore = calculatePersonalityMatchScore(warriorA, candidate, ctx.promoter);

  let candidateScore: number;
  if (ctx.promoter.personality === 'Greedy') {
    candidateScore = gap * 100 + personalityScore;
  } else {
    candidateScore = personalityScore * 100 - gap;
  }

  // Player challenge — boost challenged warriors when a player warrior is
  // in the matchup. V24 canon (Consortium Q&A): a double challenge
  // "appx doubles" the odds — the bonus scales with listing count.
  if (ctx.playerWarriorIds.has(warriorA.id) && ctx.challengeSet.has(candidate.id)) {
    const n = ctx.challengeCounts?.get(candidate.id) ?? 1;
    candidateScore += MATCHMAKING_SCORE_CONSTANTS.CHALLENGE_BONUS * n;
  }
  if (ctx.playerWarriorIds.has(candidate.id) && ctx.challengeSet.has(warriorA.id)) {
    const n = ctx.challengeCounts?.get(warriorA.id) ?? 1;
    candidateScore += MATCHMAKING_SCORE_CONSTANTS.CHALLENGE_BONUS * n;
  }

  // V24 canon: stable-level avoids penalise (~50% rejection) — they
  // deprioritise, they never make a candidate invisible.
  if (candidate.stableId && ctx.stableAvoidSet?.has(candidate.stableId)) {
    candidateScore += MATCHMAKING_SCORE_CONSTANTS.AVOID_PENALTY;
  }

  return candidateScore;
}

/**
 * Non-Greedy window scan with an early-exit bound. candidateScore is
 * personality×100 − gap + bonuses, so any candidate's ceiling at gap g is
 * pMax×100 − g + maxBonus. gap grows monotonically away from scoreA's
 * insertion point in both directions — once a side's ceiling can no longer
 * displace bestScore, the rest of that side is dead. Winner semantics are
 * identical to the plain ascending scan (smallest index among maxima): the
 * left side scans descending and lets ties replace (later = smaller index),
 * the right side scans ascending and requires a strict beat.
 */
interface NonGreedySearchArgs {
  warriorA: Warrior;
  scoreA: number;
  maxScoreA: number;
  sortedByScore: Warrior[];
  sortedScores: number[];
  lo: number;
  ins: number;
  hi: number;
  ctx: OpponentSearchContext;
}

function bestNonGreedyOpponent(args: NonGreedySearchArgs): Warrior | null {
  const { warriorA, scoreA, maxScoreA, sortedByScore, sortedScores, lo, ins, hi, ctx } = args;
  const pMax100 = PERSONALITY_MATCH_SCORE_MAX_X100[ctx.promoter.personality];

  // Exact additive ceiling: the first challenge clause fires only when
  // warriorA is a player warrior (n = candidate's count); the second only
  // when warriorA itself is challenged and some candidate is a player
  // warrior (n = warriorA's count — constant per call).
  let maxChallengeN = 1;
  if (ctx.challengeCounts) {
    for (const n of ctx.challengeCounts.values()) if (n > maxChallengeN) maxChallengeN = n;
  }
  const maxBonus =
    (ctx.playerWarriorIds.has(warriorA.id) && ctx.challengeSet.size > 0
      ? MATCHMAKING_SCORE_CONSTANTS.CHALLENGE_BONUS * maxChallengeN
      : 0) +
    (ctx.playerWarriorIds.size > 0 && ctx.challengeSet.has(warriorA.id)
      ? MATCHMAKING_SCORE_CONSTANTS.CHALLENGE_BONUS * (ctx.challengeCounts?.get(warriorA.id) ?? 1)
      : 0);

  let bestCandidate: Warrior | null = null;
  let bestScore = -Infinity;

  for (let i = ins - 1; i >= lo; i--) {
    const candidate = sortedByScore[i];
    const scoreB = sortedScores[i];
    if (!candidate || scoreB === undefined) continue;
    const gap = (scoreA - scoreB) / maxScoreA;
    // Remaining (smaller) indices have gap >= this one — break only when
    // they can't even tie bestScore, since a tie at a smaller index wins.
    if (pMax100 - gap + maxBonus < bestScore) break;
    const s = evalOpponentCandidate(warriorA, candidate, gap, ctx);
    if (s !== null && s >= bestScore) {
      bestScore = s;
      bestCandidate = candidate;
    }
  }
  for (let i = ins; i < hi; i++) {
    const candidate = sortedByScore[i];
    const scoreB = sortedScores[i];
    if (!candidate || scoreB === undefined) continue;
    const gap = (scoreB - scoreA) / maxScoreA;
    // Ascending winner needs a strict beat; equal scores lose to the
    // lower-index candidate, so the ceiling must exceed bestScore.
    if (pMax100 - gap + maxBonus <= bestScore) break;
    const s = evalOpponentCandidate(warriorA, candidate, gap, ctx);
    if (s !== null && s > bestScore) {
      bestScore = s;
      bestCandidate = candidate;
    }
  }
  return bestCandidate;
}

/**
 * Shared context for bout-offer construction within a pass.
 */
export interface OfferBuildContext {
  playerWarriorIds: Set<string>;
  weather: WeatherType;
}

interface CreateBoutOfferArgs {
  warriorA: Warrior;
  opponentB: Warrior;
  promoter: Promoter;
  state: GameState;
  rngService: IRNGService;
  ctx: OfferBuildContext;
}

/**
 * Constructs a Proposed bout offer for a matched pair: hype, purse
 * (tier-scaled, personality-adjusted), player-favored arena selection, and
 * pending responses. Consumes rngService.uuid() then selectArenaForMatchup.
 */
export function createBoutOffer(args: CreateBoutOfferArgs): BoutOffer {
  const { warriorA, opponentB, promoter, state, rngService } = args;
  const { ctx } = args;
  const offerId = rngService.uuid();
  const hype = calculateHype(warriorA, opponentB, promoter);
  const basePurse = FIGHT_PURSE * TIER_MULTIPLIERS[promoter.tier];
  const purseModifier = calculatePersonalityPurseModifier(warriorA, opponentB, promoter, hype);
  const finalPurse = Math.floor(basePurse * (hype / 100) * purseModifier);

  // Favour the player's warrior when selecting arena fit
  const isWarriorAPlayer = ctx.playerWarriorIds.has(warriorA.id);
  const favorWarrior = isWarriorAPlayer ? warriorA : opponentB;
  const otherWarrior = isWarriorAPlayer ? opponentB : warriorA;
  const arenaId = selectArenaForMatchup(favorWarrior, otherWarrior, rngService, {
    favorWeight: 1.2,
    arenaPool: promoter.arenaPool,
    planA: favorWarrior.plan ?? undefined,
    planB: otherWarrior.plan ?? undefined,
    weather: ctx.weather,
    arenaHistory: state.arenaHistory,
    currentWeek: state.absoluteWeek,
  });

  const typedOfferId = offerId as BoutOfferId;
  return {
    id: typedOfferId,
    promoterId: promoter.id,
    warriorIds: [warriorA.id, opponentB.id],
    boutWeek: displayWeek(state.absoluteWeek + 2),
    expirationWeek: displayWeek(state.absoluteWeek + 1),
    createdAbsoluteWeek: state.absoluteWeek,
    purse: finalPurse,
    hype,
    status: 'Proposed',
    responses: {
      [warriorA.id]: 'Pending',
      [opponentB.id]: 'Pending',
    },
    arenaId,
  };
}
