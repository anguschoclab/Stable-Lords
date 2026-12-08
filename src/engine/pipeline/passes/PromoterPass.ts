import { GameState, Warrior } from '@/types/state.types';
import type { Promoter } from '@/types/state/championship';
import { StateImpact } from '@/engine/impacts';
import type { WeatherType } from '@/types/shared.types';
import type { IRNGService } from '@/engine/core/rng/IRNGService';
import { resolveRng } from '@/utils/random';
import { collectAllWarriors } from '@/engine/core/warriorCollection';
import { isBookable } from '@/engine/warrior/warriorStatus';
import { buildRecentFightPairs } from '@/engine/core/historyUtils';
import { RANK_REQUIREMENTS, PERSONALITY_GAP_WIDTHS } from '@/engine/promoters/promoterConfig';
import {
  isWeatherDisadvantaged,
  pruneStaleBoutOffers,
  collectUnavailableWarriorIds,
  findBestOpponent,
  createBoutOffer,
  type OpponentSearchContext,
  type OfferBuildContext,
} from '@/engine/promoters/offerMatchmaking';
import { deriveClaims } from '@/engine/matchmaking/challenges/deriveClaims';
import { resolveChallengeClaims } from '@/engine/matchmaking/challenges/resolveClaims';
import { buildClaimOffer } from '@/engine/matchmaking/challenges/claimOffers';
import { selectArenaForMatchup } from '@/engine/matchmaking/arenaFit';

/**
 * Stable Lords — Promoter Pass
 * Phase 2: Promoters scan the world and dispatch bout offers.
 * Logic incorporates Hype Matrix, Rank Requirements, and Personality biases.
 */

/** Shared scan context for one promoter pass: ranking lookup + pairing constraints. */
interface PromoterPassContext {
  state: GameState;
  rngService: IRNGService;
  rankings: GameState['realmRankings'];
  weather: WeatherType;
  weatherSuitableWarriors: Warrior[];
  playerWarriorIds: Set<string>;
  challengeSet: Set<string>;
  avoidSet: Set<string>;
  stableAvoidSet: Set<string>;
  challengeCounts: Map<string, number>;
  /** Live bloodfeud targets keyed by the owed stable (V26 — every stable's
   *  marks, not only the player's). */
  feudTargetsByStable: Map<string, Set<string>>;
  recentFightPairs: ReturnType<typeof buildRecentFightPairs>;
}

/**
 * One promoter's booking sweep: shuffle-eligible warriors, window by score,
 * match pairs under the personality gap threshold, emit offers into
 * `newOffers` up to the promoter's weekly capacity.
 */
function generatePromoterOffers(
  promoter: Promoter,
  ctx: PromoterPassContext,
  newOffers: Record<string, ReturnType<typeof createBoutOffer>>
): void {
  const { state, rngService, rankings, weather } = ctx;
  const capacity = promoter.capacity;
  let generated = 0;

  // Shuffle full array first (preserves RNG state consumption)
  const shuffledWarriors = rngService.shuffle(ctx.weatherSuitableWarriors);

  // Post-shuffle rank filter (RNG-free)
  const rankReq = RANK_REQUIREMENTS[promoter.tier];
  const shuffledEligible = shuffledWarriors.filter(
    (w) => (rankings[w.id]?.overallRank ?? 999) <= rankReq
  );

  if (shuffledEligible.length < 2) return;

  // Get personality-specific gap threshold
  const gapWidth = PERSONALITY_GAP_WIDTHS[promoter.personality] ?? 150;

  // Build score-sorted array for binary-search windowing — decorated sort so
  // the rankings lookup runs once per warrior, not once per comparison.
  const scoreOf = (w: Warrior) => rankings[w.id]?.compositeScore ?? 0;
  const decorated = shuffledEligible.map((w) => [w, scoreOf(w)] as const);
  decorated.sort((a, b) => a[1] - b[1]);
  const sortedByScore: Warrior[] = new Array(decorated.length);
  const sortedScores: number[] = new Array(decorated.length);
  for (let i = 0; i < decorated.length; i++) {
    const d = decorated[i];
    if (d) {
      sortedByScore[i] = d[0];
      sortedScores[i] = d[1];
    }
  }

  // Track matched warriors to prevent reuse within this promoter's pass
  const matchedIds = new Set<string>();
  const searchCtx: OpponentSearchContext = {
    promoter,
    matchedIds,
    recentFightPairs: ctx.recentFightPairs,
    playerWarriorIds: ctx.playerWarriorIds,
    avoidSet: ctx.avoidSet,
    challengeSet: ctx.challengeSet,
    stableAvoidSet: ctx.stableAvoidSet,
    challengeCounts: ctx.challengeCounts,
    feudTargetsByStable: ctx.feudTargetsByStable,
    playerStableId: state.player?.id as string | undefined,
    gapWidth,
  };
  const offerCtx: OfferBuildContext = { playerWarriorIds: ctx.playerWarriorIds, weather };

  for (const warriorA of shuffledEligible) {
    if (generated >= capacity) break;
    if (matchedIds.has(warriorA.id)) continue;

    const scoreA = scoreOf(warriorA);
    const opponentB = findBestOpponent(warriorA, scoreA, sortedByScore, sortedScores, searchCtx);

    if (opponentB) {
      matchedIds.add(warriorA.id);
      matchedIds.add(opponentB.id);

      const offer = createBoutOffer({
        warriorA: warriorA,
        opponentB: opponentB,
        promoter: promoter,
        state: state,
        rngService: rngService,
        ctx: offerCtx,
      });
      newOffers[offer.id] = offer;
      generated++;
    }
  }
}

/**
 * Assemble the weekly scan pool: bookable warriors (active, not resting, not
 * too injured, not training) → available (no signed/proposed week+2/+3 bout,
 * tournament lock) → weather-suitable → minus claim-consumed warriors. Canon
 * M1 claim enforcement happens inside: claims resolve against the
 * weather-suitable pool BEFORE any promoter scans, winners are born as Signed
 * offers (the challenge goes through, no decline gauntlet), losers lapse to
 * ordinary eligibility. rng consumption: one uuid per booking (deliberate,
 * documented in the campaign plan).
 */
function assembleScanPool(args: {
  state: GameState;
  rngService: IRNGService;
  rankings: GameState['realmRankings'];
  weather: WeatherType;
  newOffers: Record<string, ReturnType<typeof createBoutOffer>>;
}): Warrior[] {
  const { state, rngService, rankings, weather, newOffers } = args;
  const targetWeek = state.absoluteWeek + 2; // Forward booking
  const allWarriors = collectAllWarriors(state, (w) =>
    isBookable(w, {
      restStates: state.restStates || [],
      trainingAssignments: state.trainingAssignments || [],
      targetWeek,
    })
  );
  const unavailableWarriorIds = collectUnavailableWarriorIds(state, newOffers, targetWeek);
  const availableWarriors = allWarriors.filter((warrior) => !unavailableWarriorIds.has(warrior.id));
  const weatherSuitableWarriors = availableWarriors.filter(
    (w) => !isWeatherDisadvantaged(w, weather)
  );

  const consumed = new Set<string>();
  const playerStableId = state.player?.id as string | undefined;
  const week = state.absoluteWeek ?? state.week;
  const claims = deriveClaims({
    week,
    playerStableId: playerStableId ?? 'player',
    playerChallenges: state.playerChallenges ?? [],
    bloodfeudMarks: state.bloodfeudMarks ?? [],
  });
  if (claims.length === 0) return weatherSuitableWarriors;

  const claimWorld = weatherSuitableWarriors.map((w) => ({
    id: w.id,
    stableId: (w.stableId ?? playerStableId ?? 'player') as string,
    score: rankings?.[w.id]?.compositeScore ?? 0,
    bookable: true,
  }));
  const resolution = resolveChallengeClaims({
    claims,
    week,
    warriors: claimWorld,
    recentPairs: buildRecentFightPairs(state.arenaHistory || [], state.absoluteWeek, 4),
  });
  const warriorById = new Map(weatherSuitableWarriors.map((w) => [w.id, w]));
  for (const booking of resolution.bookings) {
    const fulfiller = warriorById.get(booking.fulfillerId);
    const target = warriorById.get(booking.targetId);
    if (!fulfiller || !target) continue;
    const isPlayerFulfiller = playerWarriorIdsProbe(state, booking.fulfillerId);
    const arenaId = selectArenaForMatchup(
      isPlayerFulfiller ? fulfiller : target,
      isPlayerFulfiller ? target : fulfiller,
      rngService,
      {
        favorWeight: 1.2,
        planA: fulfiller.plan ?? undefined,
        planB: target.plan ?? undefined,
        weather,
        arenaHistory: state.arenaHistory,
        currentWeek: state.absoluteWeek,
      }
    );
    const fameOf = (id: never) => warriorById.get(id)?.fame ?? 50;
    const offer = buildClaimOffer({
      booking,
      state,
      rng: rngService,
      arenaId,
      fameOf: fameOf as never,
    });
    newOffers[offer.id] = offer;
    consumed.add(String(booking.fulfillerId));
    consumed.add(String(booking.targetId));
  }
  return consumed.size > 0
    ? weatherSuitableWarriors.filter((w) => !consumed.has(w.id))
    : weatherSuitableWarriors;
}

/** Promoters scan the world and dispatch bout offers for week+2. */
export function runPromoterPass(state: GameState, rng?: IRNGService): StateImpact {
  const rngService = resolveRng(rng, (state.absoluteWeek ?? state.week) * 881 + 17);
  const rankings = state.realmRankings || {};

  // 0. Garbage Collection: Prune expired or stale bout offers
  const newOffers = pruneStaleBoutOffers(state);

  // 1. Assemble the scan pool: bookable → available → weather-suitable →
  // claim-consumed exclusions. Canon M1 claims resolve inside this step —
  // winners are born as Signed offers in newOffers before any promoter scans.
  const weather = (state.weather ?? 'Clear') as WeatherType;
  const scanWarriors = assembleScanPool({
    state,
    rngService,
    rankings,
    weather,
    newOffers,
  });

  // Pre-build a set of player warrior ids for arena-selection favour weighting
  const playerWarriorIds = new Set<string>();
  for (const w of state.roster || []) playerWarriorIds.add(w.id);

  const ctx: PromoterPassContext = {
    state,
    rngService,
    rankings,
    weather,
    weatherSuitableWarriors: scanWarriors,
    playerWarriorIds,
    // Player challenge/avoid sets for bout offer biasing
    challengeSet: new Set(state.playerChallenges || []),
    avoidSet: new Set(state.playerAvoids || []),
    // V24 canon: stable-level avoids deprioritise (~50%), they don't hide.
    stableAvoidSet: new Set(state.playerStableAvoids || []),
    // V24 canon: a double challenge ~doubles the odds.
    challengeCounts: (state.playerChallenges || []).reduce((m, id) => {
      m.set(id, (m.get(id) ?? 0) + 1);
      return m;
    }, new Map<string, number>()),
    // V24/V26 canon: live bloodfeud marks grouped by owed stable — every
    // stable (player and rivals) hunts the killers it is owed.
    feudTargetsByStable: (state.bloodfeudMarks || [])
      .filter((m) => m.expiresWeek > state.absoluteWeek)
      .reduce((m, mark) => {
        const set = m.get(mark.owedStableId) ?? new Set<string>();
        set.add(mark.killerWarriorId);
        m.set(mark.owedStableId, set);
        return m;
      }, new Map<string, Set<string>>()),
    // Repeat-opponent avoidance: pairs that fought within last 4 weeks
    recentFightPairs: buildRecentFightPairs(state.arenaHistory || [], state.absoluteWeek, 4),
  };

  // 2. Iterate through Promoters
  Object.values(state.promoters || []).forEach((promoter) => {
    generatePromoterOffers(promoter, ctx, newOffers);
  });

  return {
    boutOffers: newOffers,
  };
}

/** Player-roster membership probe for claim booking arena favoring. */
function playerWarriorIdsProbe(state: GameState, id: unknown): boolean {
  return (state.roster || []).some((w) => w.id === id);
}
