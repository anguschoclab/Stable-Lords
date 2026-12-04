// @vitest-environment node
/**
 * Continuous dominance pressure in negotiation (Phase 4.0b).
 *
 * Legacy shape: dominant-player pressure was a binary switch on the Dominant
 * BAND — a player at composite score 0.59 (Moderate) got zero extra respect
 * in negotiation, and at 0.60 the full treatment. Migrated shape: pressure
 * ramps linearly through the Moderate band —
 *   pressure = clamp01((score - 0.2) / 0.4)
 * zero at/below 0.2, saturated at the Dominant threshold 0.6 — exact
 * continuity with every legacy behavior at both ends.
 *
 * Fixture score math (composite = rank*0.5 + fame*0.3 + form*0.2):
 *   rank 3/10 → inverted percentile 0.7 * 0.5 = 0.35; no fame texture, no
 *   fights (form neutral 0.5 * 0.2 = 0.1) → score exactly 0.45 (Moderate).
 *   rank 1/10 → 0.45 + 0.1 = 0.55 — STILL Moderate, yet continuous pressure
 *   is 0.875, nearly full: the anti-cliff evidence this migration exists for.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import {
  makeGameState,
  makeOwner,
  makeWarrior,
  resetFixtureIds,
} from '@/test/_fixtures/factories';
import { FightingStyle } from '@/types/shared.types';
import type { WarriorId } from '@/types/shared.types';
import { computePlayerThreatScore } from '@/engine/ai/memory/perceptionSnapshot';
import {
  evalBoutOffer,
  playerBoundScenario,
} from '@/test/_fixtures/competitionWorker';
import type { GameState } from '@/types/state.types';
import type { RankingEntry } from '@/types/state.types';

beforeEach(() => resetFixtureIds());

/** Rankings with `topId` at `rank` of 10 — inverted percentile (10-rank)/10. */
function rankingsAt(topId: string, rank: number): Record<string, RankingEntry> {
  const entries: Record<string, RankingEntry> = {};
  let slot = 1;
  for (let i = 1; i <= 10; i++) {
    const id = i === rank ? topId : `dummy-${i}`;
    entries[id] = { overallRank: slot, classRank: slot, compositeScore: 100 - slot } as RankingEntry;
    slot++;
  }
  return entries;
}

/** Player state at a controlled composite score — rank-only texture, so the
 *  score is exactly invertedPercentile*0.5 + 0.1 (neutral form). */
function scoreState(opponentId: string, rank: number): GameState {
  return makeGameState({
    week: 5,
    absoluteWeek: 5,
    roster: [{ id: opponentId, status: 'Active' } as never],
    realmRankings: rankingsAt(opponentId, rank) as never,
  });
}

function methodicalCoinFlip(state: GameState) {
  // BA vs AB — the mild -1 edge the legacy pin documents: accepted at the
  // Neutral floor (-2), declined at the Dominant floor (0). Shared shape:
  // playerBoundScenario in the competitionWorker fixture harness.
  return playerBoundScenario({ personality: 'Methodical' });
}

describe('matchup skepticism — continuous ramp', () => {
  it('score 0.45 (Moderate) tightens the Methodical floor enough to decline a -1 edge', () => {
    // pressure = (0.45-0.2)/0.4 = 0.625 → floor -2+2*0.625 = -0.75; edge -1 ≤ -0.75
    // → Declined. Legacy Moderate: floor -2 → edge -1 slips through → Accepted.
    const state = scoreState('pw1', 3);
    expect(computePlayerThreatScore(state)).toBeCloseTo(0.45, 5);
    const { warrior, opponent, rival, offer } = methodicalCoinFlip(state);
    expect(
      evalBoutOffer({ offer, rival, warrior, opponent, state })
    ).toBe('Declined');
  });

  it('score 0.55 — still the Moderate band — already carries near-full skepticism', () => {
    // The anti-cliff pin: pressure 0.875 → floor -0.25 → -1 edge declined,
    // where legacy Moderate applied zero pressure at any sub-0.6 score.
    const state = scoreState('pw1', 1);
    expect(computePlayerThreatScore(state)).toBeCloseTo(0.55, 5);
    const { warrior, opponent, rival, offer } = methodicalCoinFlip(state);
    expect(
      evalBoutOffer({ offer, rival, warrior, opponent, state })
    ).toBe('Declined');
  });

  it('an unranked player (score ≤ 0.2) keeps the legacy Neutral floor — accepted', () => {
    const state = makeGameState({ week: 5, absoluteWeek: 5, roster: [], realmRankings: {} });
    expect(computePlayerThreatScore(state)).toBeLessThanOrEqual(0.2);
    const { warrior, opponent, rival, offer } = methodicalCoinFlip(state);
    expect(
      evalBoutOffer({ offer, rival, warrior, opponent, state })
    ).not.toBe('Declined');
  });
});

describe('purse squeeze — continuous tightness', () => {
  function purseScenario(state: GameState) {
    // Non-greedy promoter — isolates the dominance-tightness term.
    return playerBoundScenario({
      warriorFame: 100,
      warriorStyle: FightingStyle.StrikingAttack,
      opponentStyle: undefined,
      personality: 'Methodical',
      purse: 60,
    });
  }

  it('score 0.45 squeezes a 60g purse that legacy Moderate accepted', () => {
    // tightness 0.625 → margin 50-30*0.625 = 31.25 → floor 100-31.25 = 68.75
    // → purse 60 < 68.75 → Countered. Legacy Moderate: margin 50, floor 50
    // → 60 clears it → no counter.
    const state = scoreState('pw1', 3);
    const { warrior, opponent, rival, offer } = purseScenario(state);
    expect(
      evalBoutOffer({ offer, rival, warrior, opponent, state })
    ).toMatch(/Countered/);
  });

  it('an unranked player leaves the wide margin — 60g purse accepted', () => {
    const state = makeGameState({ week: 5, absoluteWeek: 5, roster: [], realmRankings: {} });
    const { warrior, opponent, rival, offer } = purseScenario(state);
    expect(
      evalBoutOffer({ offer, rival, warrior, opponent, state })
    ).not.toMatch(/Countered/);
  });
});
