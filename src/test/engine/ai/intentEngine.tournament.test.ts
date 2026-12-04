// @vitest-environment jsdom
/**
 * TOURNAMENT_CAMPAIGN intent: fires in the run-up to each
 * seasonal tournament (the prep window plus the event week) for stables
 * healthy enough to contend. It shapes preparation only — committee
 * selection stays rank-based.
 */
import { describe, it, expect } from 'vitest';
import { pickWeeklyIntent, updateAIStrategy } from '@/engine/ai/intentEngine';
import { makeRival, makeWarrior, makeGameState, makeAgentMemory } from '@/test/_fixtures/factories';
import { FightingStyle } from '@/types/shared.types';

const contenders = () =>
  Array.from({ length: 5 }, (_, i) =>
    makeWarrior({ style: FightingStyle.StrikingAttack, id: `w${i}` as never, fame: 60 })
  );

describe('TOURNAMENT_CAMPAIGN', () => {
  it('fires inside the seasonal prep window for an eligible stable', () => {
    const rival = makeRival({ treasury: 900, roster: contenders() });
    const state = makeGameState({ rivals: [rival], week: 8, weather: 'Clear', arenaHistory: [] });
    expect(pickWeeklyIntent(rival, state, { seed: 42 })).toBe('TOURNAMENT_CAMPAIGN');
  });

  it('still fires inside the window when a season objective is live (calendar deadline outranks plan-of-record)', () => {
    // Regression: stage-C servicing preempts the weekly cascade, but the
    // tournament prep window is fixed — a TREASURY program must not bury it.
    const rival = makeRival({
      treasury: 900,
      roster: contenders(),
      agentMemory: makeAgentMemory({
        seasonObjective: { kind: 'TREASURY', weeksRemaining: 10, reason: 'bank runway' },
      }),
    });
    const state = makeGameState({ rivals: [rival], week: 8, weather: 'Clear', arenaHistory: [] });
    expect(pickWeeklyIntent(rival, state, { seed: 42 })).toBe('TOURNAMENT_CAMPAIGN');
  });

  it('does not fire outside the window', () => {
    const rival = makeRival({ treasury: 900, roster: contenders() });
    const state = makeGameState({ rivals: [rival], week: 3, weather: 'Clear', arenaHistory: [] });
    expect(pickWeeklyIntent(rival, state, { seed: 42 })).not.toBe('TOURNAMENT_CAMPAIGN');
  });

  it('does not fire for a crisis stable (thin roster / broke)', () => {
    const broke = makeRival({ treasury: 50, roster: contenders() });
    const thin = makeRival({ treasury: 900, roster: [makeWarrior()] });
    const state = makeGameState({ week: 8, weather: 'Clear', arenaHistory: [] });
    expect(pickWeeklyIntent(broke, state, { seed: 42 })).not.toBe('TOURNAMENT_CAMPAIGN');
    expect(pickWeeklyIntent(thin, state, { seed: 42 })).not.toBe('TOURNAMENT_CAMPAIGN');
  });

  it('strategy carries a human-readable reason', () => {
    const rival = makeRival({ treasury: 900, roster: contenders() });
    const state = makeGameState({ rivals: [rival], week: 8, weather: 'Clear', arenaHistory: [] });
    const next = updateAIStrategy(rival, state, 42);
    expect(next.intent).toBe('TOURNAMENT_CAMPAIGN');
    expect(next.reason).toBeTruthy();
  });

  it('campaign ends after the tournament window', () => {
    const rival = makeRival({
      treasury: 900,
      roster: contenders(),
      strategy: { intent: 'TOURNAMENT_CAMPAIGN', planWeeksRemaining: 0 },
      agentMemory: makeAgentMemory(),
    });
    // Week 1 of the new season — window closed
    const state = makeGameState({ rivals: [rival], weather: 'Clear', arenaHistory: [] });
    const next = updateAIStrategy(rival, state, 42);
    expect(next.intent).not.toBe('TOURNAMENT_CAMPAIGN');
  });

  it('crisis stables decline tournament conscription (decline hook)', async () => {
    const { committeeSelection } =
      await import('@/engine/matchmaking/tournamentSelection/committee');
    const crisis = makeRival({
      roster: contenders().map((w, i) => ({ ...w, id: `crisis-${i}` as never })),
      strategy: { intent: 'RECOVERY', planWeeksRemaining: 2 },
    });
    const eager = makeRival({
      roster: contenders().map((w, i) => ({ ...w, id: `eager-${i}` as never })),
      strategy: { intent: 'VENDETTA', planWeeksRemaining: 4 },
    });
    const state = makeGameState({
      rivals: [crisis, eager],
    });
    // Give every warrior a ranking so they're eligible
    for (const r of state.rivals) {
      for (const w of r.roster) {
        state.realmRankings[w.id] = { overallRank: 10, classRank: 1, compositeScore: 50 };
      }
    }
    const { warriors } = committeeSelection(state, 'Regional', 42, new Set());
    const crisisIds = new Set(crisis.roster.map((w) => w.id));
    expect(warriors.every((w) => !crisisIds.has(w.id))).toBe(true);
    expect(warriors.some((w) => eager.roster.some((ew) => ew.id === w.id))).toBe(true);
  });
});
