/**
 * Agent Core — exhaustive coverage for createAgentContext, logAgentAction,
 * consolidateAgentMemory, and computePlayerThreatLevel.
 */
import { describe, it, expect } from 'vitest';
import {
  createAgentContext,
  logAgentAction,
  consolidateAgentMemory,
  computePlayerThreatLevel,
} from '@/engine/ai/agentCore';
import type {
  GameState,
  RivalStableData,
  AIAgentMemory,
  AIEvent,
  RankingEntry,
} from '@/types/state.types';
import { makeAiTestRival, makeAiTestState } from '@/test/_fixtures/aiTestState';
import { buildPerceptionSnapshot } from '@/engine/ai/memory/perceptionSnapshot';

function createMockRival(overrides: Partial<RivalStableData> = {}): RivalStableData {
  return makeAiTestRival(overrides);
}

function createMockState(overrides: Partial<GameState> = {}): GameState {
  return makeAiTestState(overrides);
}

describe('agentCore — createAgentContext', () => {
  it('returns an AgentContext with rival, state, meta, and playerThreatLevel', () => {
    const rival = createMockRival();
    const state = createMockState();
    const ctx = createAgentContext(rival, state);
    expect(ctx.rival).toBeDefined();
    expect(ctx.state).toBe(state);
    expect(ctx.meta).toBeDefined();
    expect(ctx.playerThreatLevel).toBeDefined();
  });

  it('initializes agentMemory when rival.agentMemory is missing', () => {
    const rival = createMockRival({ agentMemory: undefined });
    const state = createMockState();
    const ctx = createAgentContext(rival, state);
    expect(ctx.rival.agentMemory).toBeDefined();
    expect(ctx.rival.agentMemory!.lastTreasury).toBe(1000);
    expect(ctx.rival.agentMemory!.burnRate).toBe(0);
    // metaAwareness is now populated each tick — an empty arena history
    // yields a neutral (all-zero) perceived meta.
    expect(Object.values(ctx.rival.agentMemory!.metaAwareness).every((v) => v === 0)).toBe(true);
    expect(ctx.rival.agentMemory!.currentIntent).toBe('CONSOLIDATION');
    expect(ctx.rival.agentMemory!.opponentDossiers).toBeDefined();
  });

  it('uses existing agentMemory when present', () => {
    const existingMemory: AIAgentMemory = {
      lastTreasury: 500,
      burnRate: 50,
      metaAwareness: { STRIKING_ATTACK: 1 },
      knownRivals: ['owner_2' as any],
      currentIntent: 'VENDETTA',
      opponentDossiers: {},
    };
    const rival = createMockRival({ agentMemory: existingMemory });
    const state = createMockState();
    const ctx = createAgentContext(rival, state);
    // Identity fields are preserved; perception fields are refreshed.
    expect(ctx.rival.agentMemory!.lastTreasury).toBe(500);
    expect(ctx.rival.agentMemory!.burnRate).toBe(50);
    expect(ctx.rival.agentMemory!.currentIntent).toBe('VENDETTA');
  });

  it('initializes knownRivals from state.rivals excluding self', () => {
    const rival = createMockRival({ agentMemory: undefined });
    const state = createMockState({
      rivals: [
        createMockRival({ owner: { ...createMockRival().owner, id: 'owner_1' as any } }),
        createMockRival({ owner: { ...createMockRival().owner, id: 'owner_2' as any } }),
        createMockRival({ owner: { ...createMockRival().owner, id: 'owner_3' as any } }),
      ],
    });
    const ctx = createAgentContext(rival, state);
    expect(ctx.rival.agentMemory!.knownRivals).toEqual(['owner_2', 'owner_3']);
  });

  it('initializes knownRivals as empty array when state.rivals is empty', () => {
    const rival = createMockRival({ agentMemory: undefined });
    const state = createMockState({ rivals: [] });
    const ctx = createAgentContext(rival, state);
    expect(ctx.rival.agentMemory!.knownRivals).toEqual([]);
  });

  it('initializes knownRivals as empty array when state.rivals is undefined', () => {
    const rival = createMockRival({ agentMemory: undefined });
    const state = createMockState({ rivals: undefined as any });
    const ctx = createAgentContext(rival, state);
    expect(ctx.rival.agentMemory!.knownRivals).toEqual([]);
  });

  it('uses cachedMetaDrift when available', () => {
    const cachedMeta = { STRIKING_ATTACK: 5 } as any;
    const rival = createMockRival();
    const state = createMockState({ cachedMetaDrift: cachedMeta });
    const ctx = createAgentContext(rival, state);
    expect(ctx.meta).toBe(cachedMeta);
  });

  it('computes metaDrift from arenaHistory when cachedMetaDrift is not available', () => {
    const rival = createMockRival();
    const state = createMockState({ cachedMetaDrift: undefined, arenaHistory: [] });
    const ctx = createAgentContext(rival, state);
    expect(ctx.meta).toBeDefined();
    expect(typeof ctx.meta).toBe('object');
  });

  it('computes metaDrift from empty arenaHistory when both are undefined', () => {
    const rival = createMockRival();
    const state = createMockState({ cachedMetaDrift: undefined, arenaHistory: undefined as any });
    const ctx = createAgentContext(rival, state);
    expect(ctx.meta).toBeDefined();
  });

  it('spreads rival with agentMemory in returned context', () => {
    const rival = createMockRival({ treasury: 999 });
    const state = createMockState();
    const ctx = createAgentContext(rival, state);
    expect(ctx.rival.treasury).toBe(999);
    expect(ctx.rival.agentMemory).toBeDefined();
  });
});

describe('agentCore — computePlayerThreatLevel', () => {
  it('returns Neutral when realmRankings is empty', () => {
    const state = createMockState({ realmRankings: {} });
    expect(computePlayerThreatLevel(state)).toBe('Neutral');
  });

  it('returns Neutral when realmRankings is undefined', () => {
    const state = createMockState({ realmRankings: undefined as any });
    expect(computePlayerThreatLevel(state)).toBe('Neutral');
  });

  it('returns Neutral when no player warriors are in rankings', () => {
    const state = createMockState({
      roster: [{ id: 'w1' as any, status: 'Active' } as any],
      realmRankings: { w_other: { overallRank: 1, classRank: 1, compositeScore: 100 } } as Record<
        string,
        RankingEntry
      >,
    });
    expect(computePlayerThreatLevel(state)).toBe('Neutral');
  });

  it('returns Neutral when roster is empty', () => {
    const state = createMockState({
      roster: [],
      realmRankings: { w1: { overallRank: 1, classRank: 1, compositeScore: 100 } } as Record<
        string,
        RankingEntry
      >,
    });
    expect(computePlayerThreatLevel(state)).toBe('Neutral');
  });

  it('caps rank-only dominance at Moderate — the composite demands fame/form support', () => {
    // MIGRATED 2026-12-01 (Phase 4): the continuous threat score composes rank
    // standing + fame share + recent form. Top rank with no measurable fame or
    // winning form is paper dominance — it must not read Dominant on its own.
    const state = createMockState({
      roster: [{ id: 'w1' as any, status: 'Active' } as any],
      realmRankings: {
        w1: { overallRank: 1, classRank: 1, compositeScore: 100 },
        w2: { overallRank: 2, classRank: 2, compositeScore: 90 },
        w3: { overallRank: 3, classRank: 3, compositeScore: 80 },
        w4: { overallRank: 4, classRank: 4, compositeScore: 70 },
        w5: { overallRank: 5, classRank: 5, compositeScore: 60 },
        w6: { overallRank: 6, classRank: 6, compositeScore: 50 },
        w7: { overallRank: 7, classRank: 7, compositeScore: 40 },
      } as Record<string, RankingEntry>,
    });
    expect(computePlayerThreatLevel(state)).not.toBe('Dominant');
  });

  it('returns Dominant when top rank is backed by fame share and winning form', () => {
    // Genuine dominance: #1 of 7, a rich stable against a modest rival field,
    // and recent wins inside the form window.
    const winFight = (week: number) =>
      ({
        id: `pf_${week}`,
        week,
        absoluteWeek: week,
        warriorIdA: 'w1',
        warriorIdD: 'rw-x',
        stableIdA: 'p1',
        stableIdD: 'rF0',
        winner: 'A',
        by: 'KO',
      }) as any;
    const state = {
      ...createMockState({
        roster: [{ id: 'w1' as any, status: 'Active' } as any],
        rivals: [
          { id: 'rF0', fame: 100 } as any,
          { id: 'rF1', fame: 100 } as any,
        ],
        realmRankings: {
          w1: { overallRank: 1, classRank: 1, compositeScore: 100 },
          w2: { overallRank: 2, classRank: 2, compositeScore: 90 },
          w3: { overallRank: 3, classRank: 3, compositeScore: 80 },
          w4: { overallRank: 4, classRank: 4, compositeScore: 70 },
          w5: { overallRank: 5, classRank: 5, compositeScore: 60 },
          w6: { overallRank: 6, classRank: 6, compositeScore: 50 },
          w7: { overallRank: 7, classRank: 7, compositeScore: 40 },
        } as Record<string, RankingEntry>,
        arenaHistory: [winFight(4), winFight(3), winFight(2)],
      }),
      fame: 400,
    };
    expect(computePlayerThreatLevel(state)).toBe('Dominant');
  });

  it('returns Moderate when best warrior rank percentile <= 0.4 but > 0.15', () => {
    const state = createMockState({
      roster: [{ id: 'w1' as any, status: 'Active' } as any],
      realmRankings: {
        w1: { overallRank: 3, classRank: 3, compositeScore: 80 },
        w2: { overallRank: 1, classRank: 1, compositeScore: 100 },
        w3: { overallRank: 2, classRank: 2, compositeScore: 90 },
        w4: { overallRank: 4, classRank: 4, compositeScore: 70 },
        w5: { overallRank: 5, classRank: 5, compositeScore: 60 },
        w6: { overallRank: 6, classRank: 6, compositeScore: 50 },
        w7: { overallRank: 7, classRank: 7, compositeScore: 40 },
        w8: { overallRank: 8, classRank: 8, compositeScore: 30 },
        w9: { overallRank: 9, classRank: 9, compositeScore: 20 },
        w10: { overallRank: 10, classRank: 10, compositeScore: 10 },
      } as Record<string, RankingEntry>,
    });
    // percentile = 3/10 = 0.3 <= 0.4 → Moderate
    expect(computePlayerThreatLevel(state)).toBe('Moderate');
  });

  it('returns Neutral when best warrior rank percentile > 0.4', () => {
    const state = createMockState({
      roster: [{ id: 'w1' as any, status: 'Active' } as any],
      realmRankings: {
        w1: { overallRank: 9, classRank: 9, compositeScore: 20 },
        w2: { overallRank: 1, classRank: 1, compositeScore: 100 },
        w3: { overallRank: 2, classRank: 2, compositeScore: 90 },
        w4: { overallRank: 3, classRank: 3, compositeScore: 80 },
        w5: { overallRank: 4, classRank: 4, compositeScore: 70 },
        w6: { overallRank: 5, classRank: 5, compositeScore: 60 },
        w7: { overallRank: 6, classRank: 6, compositeScore: 50 },
        w8: { overallRank: 7, classRank: 7, compositeScore: 40 },
        w9: { overallRank: 8, classRank: 8, compositeScore: 30 },
        w10: { overallRank: 10, classRank: 10, compositeScore: 10 },
      } as Record<string, RankingEntry>,
    });
    // percentile = 9/10 = 0.9 > 0.4 → Neutral
    expect(computePlayerThreatLevel(state)).toBe('Neutral');
  });

  it('finds the best (lowest) overallRank among player warriors', () => {
    const state = createMockState({
      roster: [
        { id: 'w1' as any, status: 'Active' } as any,
        { id: 'w2' as any, status: 'Active' } as any,
      ],
      realmRankings: {
        w1: { overallRank: 5, classRank: 5, compositeScore: 60 },
        w2: { overallRank: 2, classRank: 2, compositeScore: 90 },
        w3: { overallRank: 1, classRank: 1, compositeScore: 100 },
        w4: { overallRank: 3, classRank: 3, compositeScore: 80 },
        w5: { overallRank: 4, classRank: 4, compositeScore: 70 },
      } as Record<string, RankingEntry>,
    });
    // Best player rank = 2, total = 5, percentile = 2/5 = 0.4 <= 0.4 → Moderate
    expect(computePlayerThreatLevel(state)).toBe('Moderate');
  });

  it('handles roster with undefined entries gracefully', () => {
    const state = createMockState({
      roster: [undefined as any, { id: 'w1' as any, status: 'Active' } as any],
      realmRankings: {
        w1: { overallRank: 1, classRank: 1, compositeScore: 100 },
        w2: { overallRank: 2, classRank: 2, compositeScore: 90 },
      } as Record<string, RankingEntry>,
    });
    // Best player rank = 1, total = 2, percentile = 1/2 = 0.5 > 0.4 → Neutral
    expect(computePlayerThreatLevel(state)).toBe('Neutral');
  });
});

describe('agentCore — perception-snapshot equivalence', () => {
  it('context built with a snapshot equals context built without one', () => {
    // The shared once-per-tick snapshot must yield the same perception fields
    // as the inline per-rival computations it replaces.
    const rival = createMockRival({ agentMemory: undefined });
    const other = createMockRival({
      owner: { ...createMockRival().owner, id: 'owner_2' as any },
    });
    const state = createMockState({ rivals: [rival, other] });
    const withPerception = createAgentContext(rival, state, buildPerceptionSnapshot(state));
    const withoutPerception = createAgentContext(rival, state);
    expect(withPerception.rival.agentMemory!.opponentDossiers).toEqual(
      withoutPerception.rival.agentMemory!.opponentDossiers
    );
    expect(withPerception.rival.agentMemory!.metaAwareness).toEqual(
      withoutPerception.rival.agentMemory!.metaAwareness
    );
    expect(withPerception.rival.agentMemory!.knownRivals).toEqual(
      withoutPerception.rival.agentMemory!.knownRivals
    );
    expect(withPerception.playerThreatLevel).toBe(withoutPerception.playerThreatLevel);
    expect(withPerception.meta).toEqual(withoutPerception.meta);
  });
});

describe('agentCore — logAgentAction', () => {
  it('creates a new AIEvent and prepends it to actionHistory', () => {
    const rival = createMockRival({ actionHistory: [] });
    const updated = logAgentAction({
      rival: rival,
      type: 'STAFF',
      description: 'Hired trainer',
      riskTier: 'Low',
      week: 5,
    });
    expect(updated.actionHistory).toHaveLength(1);
    expect(updated.actionHistory![0]!.type).toBe('STAFF');
    expect(updated.actionHistory![0]!.description).toBe('Hired trainer');
    expect(updated.actionHistory![0]!.week).toBe(5);
    expect(updated.actionHistory![0]!.riskTier).toBe('Low');
  });

  it('prepends new event to existing actionHistory', () => {
    const existingEvent: AIEvent = {
      id: 'old-event',
      week: 1,
      type: 'STAFF',
      description: 'Old action',
      riskTier: 'Low',
    };
    const rival = createMockRival({ actionHistory: [existingEvent] });
    const updated = logAgentAction({
      rival: rival,
      type: 'FINANCE',
      description: 'New action',
      riskTier: 'Medium',
      week: 3,
    });
    expect(updated.actionHistory).toHaveLength(2);
    expect(updated.actionHistory![0]!.description).toBe('New action');
    expect(updated.actionHistory![1]!.description).toBe('Old action');
  });

  it('prunes actionHistory to 40 entries (daemon limits)', () => {
    const existingEvents: AIEvent[] = Array.from({ length: 45 }, (_, i) => ({
      id: `event-${i}`,
      week: i,
      type: 'STAFF' as const,
      description: `Action ${i}`,
      riskTier: 'Low' as const,
    }));
    const rival = createMockRival({ actionHistory: existingEvents });
    const updated = logAgentAction({
      rival: rival,
      type: 'STAFF',
      description: 'New action',
      riskTier: 'Low',
      week: 99,
    });
    expect(updated.actionHistory).toHaveLength(40);
    expect(updated.actionHistory![0]!.description).toBe('New action');
  });

  it('generates deterministic event IDs from same inputs', () => {
    const rival = createMockRival({ actionHistory: [] });
    const r1 = logAgentAction({
      rival: rival,
      type: 'STAFF',
      description: 'Test',
      riskTier: 'Low',
      week: 5,
    });
    const r2 = logAgentAction({
      rival: rival,
      type: 'STAFF',
      description: 'Test',
      riskTier: 'Low',
      week: 5,
    });
    expect(r1.actionHistory![0]!.id).toBe(r2.actionHistory![0]!.id);
  });

  it('sets currentIntent from a typed cause', () => {
    const rival = createMockRival({ agentMemory: { currentIntent: 'CONSOLIDATION' } as any });
    const updated = logAgentAction({
      rival: rival,
      type: 'STRATEGY',
      description: 'Targeting a rival',
      riskTier: 'High',
      week: 5,
      cause: 'VENDETTA',
    });
    expect(updated.agentMemory!.currentIntent).toBe('VENDETTA');
    expect(updated.actionHistory![0]!.cause).toBe('VENDETTA');
  });

  it('does not infer intent from description substrings', () => {
    const rival = createMockRival({ agentMemory: { currentIntent: 'CONSOLIDATION' } as any });
    const updated = logAgentAction({
      rival: rival,
      type: 'FINANCE',
      description: 'Decided to hoard gold',
      riskTier: 'Low',
      week: 5,
    });
    expect(updated.agentMemory!.currentIntent).toBe('CONSOLIDATION');
  });

  it('preserves current intent when cause is not an intent', () => {
    const rival = createMockRival({ agentMemory: { currentIntent: 'VENDETTA' } as any });
    const updated = logAgentAction({
      rival: rival,
      type: 'STAFF',
      description: 'Hired a trainer',
      riskTier: 'Low',
      week: 5,
      cause: 'MAINTENANCE',
    });
    expect(updated.agentMemory!.currentIntent).toBe('VENDETTA');
  });

  it('defaults to CONSOLIDATION when agentMemory is missing', () => {
    const rival = createMockRival({ agentMemory: undefined });
    const updated = logAgentAction({
      rival: rival,
      type: 'STAFF',
      description: 'Hired a trainer',
      riskTier: 'Low',
      week: 5,
    });
    expect(updated.agentMemory!.currentIntent).toBe('CONSOLIDATION');
  });
});

describe('agentCore — consolidateAgentMemory', () => {
  it('returns rival unchanged when agentMemory is missing', () => {
    const rival = createMockRival({ agentMemory: undefined });
    const result = consolidateAgentMemory(rival, 5);
    expect(result).toBe(rival);
  });

  it('computes burnRate as lastTreasury - currentTreasury', () => {
    const rival = createMockRival({
      treasury: 800,
      agentMemory: {
        lastTreasury: 1000,
        burnRate: 0,
        metaAwareness: {},
        knownRivals: [],
        currentIntent: 'CONSOLIDATION',
        opponentDossiers: {},
      },
    });
    const result = consolidateAgentMemory(rival, 5);
    expect(result.agentMemory!.burnRate).toBe(200);
  });

  it('computes negative burnRate when treasury increased', () => {
    const rival = createMockRival({
      treasury: 1200,
      agentMemory: {
        lastTreasury: 1000,
        burnRate: 0,
        metaAwareness: {},
        knownRivals: [],
        currentIntent: 'CONSOLIDATION',
        opponentDossiers: {},
      },
    });
    const result = consolidateAgentMemory(rival, 5);
    expect(result.agentMemory!.burnRate).toBe(-200);
  });

  it('updates lastTreasury to currentTreasury', () => {
    const rival = createMockRival({
      treasury: 750,
      agentMemory: {
        lastTreasury: 1000,
        burnRate: 0,
        metaAwareness: {},
        knownRivals: [],
        currentIntent: 'CONSOLIDATION',
        opponentDossiers: {},
      },
    });
    const result = consolidateAgentMemory(rival, 5);
    expect(result.agentMemory!.lastTreasury).toBe(750);
  });

  it('leaves seasonRecord untouched (boundary resets live in updateSeasonRecord)', () => {
    const record = { wins: 5, losses: 2, kills: 1, rosterSizeAtSeasonStart: 3 };
    const rival = createMockRival({
      agentMemory: {
        lastTreasury: 1000,
        burnRate: 0,
        metaAwareness: {},
        knownRivals: [],
        currentIntent: 'CONSOLIDATION',
        seasonRecord: record,
        opponentDossiers: {},
      },
    });
    const result = consolidateAgentMemory(rival, 1);
    expect(result.agentMemory!.seasonRecord).toEqual(record);
  });
});
