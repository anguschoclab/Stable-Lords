// @vitest-environment node
/**
 * Perception snapshot — pins every shared field against the independent
 * per-call computation it replaces. If a snapshot field ever disagrees with
 * the inline recomputation, a rival reading the snapshot perceives a
 * different world than one recomputing it — a silent AI divergence.
 */
import { describe, it, expect } from 'vitest';
import { buildPerceptionSnapshot } from '@/engine/ai/memory/perceptionSnapshot';
import { computeMetaDrift } from '@/engine/analytics/metaDrift';
import { getFightsForWeek } from '@/engine/core/historyUtils';
import { isActive } from '@/engine/warrior/warriorStatus';
import { buildContenderIndex } from '@/engine/championship/arenaChampionship';
import { makeGameState, makeRival, makeWarrior } from '@/test/_fixtures/factories';
import type { FightSummary } from '@/types/state.types';
import type { StableId, WarriorId } from '@/types/shared.types';

const fight = (a: string, d: string, week: number): FightSummary =>
  ({
    id: `f_${a}_${d}`,
    week,
    absoluteWeek: week,
    warriorIdA: a as WarriorId,
    warriorIdD: d as WarriorId,
    winner: 'A',
    by: 'KO',
  }) as FightSummary;

function populatedState() {
  const wA = makeWarrior({ id: 'wA' as WarriorId });
  const wB = makeWarrior({ id: 'wB' as WarriorId });
  const wP = makeWarrior({ id: 'wP' as WarriorId });
  const rivalA = makeRival({ id: 'rA' as StableId, roster: [wA], fame: 300 });
  const rivalB = makeRival({ id: 'rB' as StableId, roster: [wB], fame: 100 });
  return makeGameState({
    absoluteWeek: 7,
    week: 7,
    rivals: [rivalA, rivalB],
    roster: [wP],
    arenaHistory: [fight('wA', 'wP', 7), fight('wB', 'wX', 6)],
    arenaChampions: {
      arena_1: { champion: { warriorId: 'wA' as WarriorId }, status: 'active' },
      arena_2: { champion: { warriorId: 'wB' as WarriorId }, status: 'dormant' },
    } as never,
    realmRankings: {
      wP: { overallRank: 2, classRank: 1, compositeScore: 90 },
      wA: { overallRank: 1, classRank: 1, compositeScore: 95 },
    } as never,
  });
}

describe('buildPerceptionSnapshot — field parity', () => {
  it('meta is the cached drift when present, else computed from history', () => {
    const state = populatedState();
    expect(buildPerceptionSnapshot(state).meta).toEqual(computeMetaDrift(state.arenaHistory ?? []));
    const cached = { STRIKING_ATTACK: 9 } as never;
    const withCache = { ...state, cachedMetaDrift: cached };
    expect(buildPerceptionSnapshot(withCache).meta).toBe(cached);
  });

  it('weekFights equals getFightsForWeek on the state history', () => {
    const state = populatedState();
    const snap = buildPerceptionSnapshot(state);
    expect(snap.weekFights).toEqual(getFightsForWeek(state.arenaHistory ?? [], state.absoluteWeek));
  });

  it('activeRosterSize counts isActive warriors per stable + player', () => {
    const state = populatedState();
    const snap = buildPerceptionSnapshot(state);
    for (const r of state.rivals ?? []) {
      expect(snap.activeRosterSize.get(r.id)).toBe(
        r.roster.reduce((c, w) => (isActive(w) ? c + 1 : c), 0)
      );
    }
    expect(snap.activeRosterSize.get(state.player.id)).toBe(
      (state.roster ?? []).reduce((c, w) => (isActive(w) ? c + 1 : c), 0)
    );
  });

  it('rankingsByWarrior mirrors state.realmRankings entries', () => {
    const state = populatedState();
    const snap = buildPerceptionSnapshot(state);
    for (const [id, entry] of Object.entries(state.realmRankings ?? {})) {
      expect(snap.rankingsByWarrior.get(id as WarriorId)).toEqual(entry);
    }
    expect(snap.rankingsByWarrior.size).toBe(Object.keys(state.realmRankings ?? {}).length);
  });

  it('championByArena / arenasHeldByChampion index arenaChampions regardless of status', () => {
    const state = populatedState();
    const snap = buildPerceptionSnapshot(state);
    expect(snap.championByArena.get('arena_1')).toBe('wA');
    expect(snap.championByArena.get('arena_2')).toBe('wB');
    expect(snap.arenasHeldByChampion.get('wA' as WarriorId)).toEqual(['arena_1']);
    expect(snap.arenasHeldByChampion.get('wB' as WarriorId)).toEqual(['arena_2']);
  });

  it('contenderIndexByArena matches buildContenderIndex output', () => {
    const state = populatedState();
    expect(buildPerceptionSnapshot(state).contenderIndexByArena).toEqual(
      buildContenderIndex(state)
    );
  });

  it('player summary + absoluteWeek mirror state fields', () => {
    const state = populatedState();
    const snap = buildPerceptionSnapshot(state);
    expect(snap.player.stableId).toBe(state.player.id);
    expect(snap.player.activeRosterSize).toBe(snap.activeRosterSize.get(state.player.id));
    expect(snap.absoluteWeek).toBe(state.absoluteWeek);
  });

  it('is deterministic — identical state produces an identical snapshot', () => {
    const state = populatedState();
    expect(buildPerceptionSnapshot(state)).toEqual(buildPerceptionSnapshot(state));
  });
});

describe('buildPerceptionSnapshot — B5 shared fields (equivalence pins)', () => {
  it('playerThreatLevel equals computePlayerThreatLevel(state)', async () => {
    const { computePlayerThreatLevel } = await import('@/engine/ai/agentCore');
    const state = populatedState();
    expect(buildPerceptionSnapshot(state).playerThreatLevel).toBe(computePlayerThreatLevel(state));
  });

  it('threatByStableId holds the estimateThreat value for every rival id + player id', async () => {
    const { estimateThreat } = await import('@/engine/ai/memory/intelDossier');
    const state = populatedState();
    const snap = buildPerceptionSnapshot(state);
    const week = state.absoluteWeek ?? state.week;
    for (const r of state.rivals ?? []) {
      expect(snap.threatByStableId.get(r.id)).toBe(
        estimateThreat(r.id, r.fame ?? r.owner.fame ?? 0, week)
      );
    }
    expect(snap.threatByStableId.get(state.player.id)).toBe(
      estimateThreat(state.player.id, state.fame ?? 0, week)
    );
  });

  it('weekFightStableOf resolves every weekFights participant incl. misses to undefined', async () => {
    const { resolveWarriorOwner } = await import('@/engine/core/warriorOwnership');
    const state = populatedState();
    const snap = buildPerceptionSnapshot(state);
    for (const f of snap.weekFights) {
      for (const wid of [f.warriorIdA, f.warriorIdD]) {
        expect(snap.weekFightStableOf.has(wid), `missing key ${wid}`).toBe(true);
        expect(snap.weekFightStableOf.get(wid)).toBe(resolveWarriorOwner(state, wid)?.stableId);
      }
    }
  });

  it('knownRivalOwnerIds lists every rival owner.id in declaration order', () => {
    const state = populatedState();
    expect(buildPerceptionSnapshot(state).knownRivalOwnerIds).toEqual(
      (state.rivals ?? []).map((r) => r.owner.id)
    );
  });

  it('laggedMetaByLag.get(1|2) equals filter+computeMetaDrift at the cutoff', () => {
    const state = populatedState();
    const snap = buildPerceptionSnapshot(state);
    for (const lag of [1, 2]) {
      const cutoff = (state.absoluteWeek ?? state.week) - lag;
      const expected = computeMetaDrift(
        (state.arenaHistory ?? []).filter((f) => (f.absoluteWeek ?? f.week) <= cutoff)
      );
      expect(snap.laggedMetaByLag.get(lag), `lag ${lag}`).toEqual(expected);
    }
  });

  it('signedUpcomingTitleIds holds warriors of signed upcoming title bouts only', () => {
    const state = populatedState();
    state.boutOffers = {
      t1: {
        id: 't1',
        titleArenaId: 'arena_1',
        status: 'Signed',
        warriorIds: ['wA', 'wP'],
        boutWeek: 9,
        createdAbsoluteWeek: 7,
      },
      t2: {
        id: 't2',
        titleArenaId: 'arena_1',
        status: 'Proposed',
        warriorIds: ['wB', 'wP'],
        boutWeek: 9,
        createdAbsoluteWeek: 7,
      },
      t3: {
        id: 't3',
        titleArenaId: 'arena_2',
        status: 'Signed',
        warriorIds: ['wB', 'wQ'],
        boutWeek: 6,
        createdAbsoluteWeek: 4,
      },
    } as never;
    const ids = buildPerceptionSnapshot(state).signedUpcomingTitleIds;
    // t1: signed title bout upcoming → both warriors. t2: Proposed → out.
    // t3: signed but past (boutWeek 6 < now 7 → createdAbsoluteWeek 4) → out.
    expect([...ids].sort()).toEqual(['wA', 'wP']);
  });
});

describe('computePlayerThreatScore — continuous threat (Phase 4, RED 2026-12-01)', () => {
  // The percentile ternary is a step function: a player at 15.1% percentile is
  // invisible to the pressure system, at 14.9% the world hunts them at full
  // force. The continuous conversion (validated finding #8) composes THREE
  // signals — the plan names fame share + recent win rate; rank standing is
  // retained as the third component because the derived-band compatibility
  // view must reproduce existing consumer texture, and rank is the only
  // direct measure of roster standing. Weights v1 calibration: rank 0.5,
  // fame share 0.3, form 0.2 — measurement-gated, documented in the plan.
  //
  // These specs pin shape + calibration BEFORE implementation exists.
  const playerFight = (stableId: string, week: number, playerWon: boolean): FightSummary =>
    ({
      id: `f_${stableId}_${week}_${playerWon}`,
      week,
      absoluteWeek: week,
      warriorIdA: 'pw1' as WarriorId,
      warriorIdD: 'rw1' as WarriorId,
      stableIdA: stableId as StableId,
      stableIdD: 'rX' as StableId,
      winner: playerWon ? 'A' : 'D',
      by: 'KO',
    }) as FightSummary;

  function threatState(over: {
    playerFame?: number;
    rivalFames?: number[];
    bestRank?: number;
    totalRanked?: number;
    playerFights?: { week: number; won: boolean }[];
    absoluteWeek?: number;
  }) {
    const totalRanked = over.totalRanked ?? 100;
    const realmRankings: Record<string, { overallRank: number }> = {};
    // The player's best warrior sits at bestRank; filler warriors pad the field.
    const pw = makeWarrior({ id: 'pw1' as WarriorId });
    realmRankings['pw1'] = { overallRank: over.bestRank ?? 50 };
    for (let i = 0; i < totalRanked - 1; i++) {
      realmRankings[`filler${i}`] = { overallRank: i + 1 };
    }
    // Keep the player's rank authoritative even when fillers collide.
    if (over.bestRank !== undefined) realmRankings['pw1'] = { overallRank: over.bestRank };
    const rivals = (over.rivalFames ?? [100, 100, 100]).map((f, i) =>
      makeRival({ id: `rF${i}` as StableId, fame: f })
    );
    const absoluteWeek = over.absoluteWeek ?? 20;
    const playerId = 'player-1';
    const arenaHistory = (over.playerFights ?? []).map((f) =>
      playerFight(playerId, absoluteWeek - f.week, f.won)
    );
    const state = makeGameState({
      roster: [pw],
      rivals,
      realmRankings: realmRankings as never,
      arenaHistory,
      absoluteWeek,
      week: absoluteWeek,
    });
    return {
      ...state,
      fame: over.playerFame ?? 100,
      player: { ...state.player, id: playerId } as never,
    };
  }

  it('is bounded in [0, 1] for extreme inputs', async () => {
    const { computePlayerThreatScore } = await import('@/engine/ai/memory/perceptionSnapshot');
    const mega = threatState({
      playerFame: 5000,
      bestRank: 1,
      playerFights: [
        { week: 0, won: true },
        { week: 1, won: true },
      ],
    });
    const weak = threatState({
      playerFame: 0,
      bestRank: 99,
      totalRanked: 100,
      playerFights: [{ week: 0, won: false }],
    });
    expect(computePlayerThreatScore(mega as never)).toBeLessThanOrEqual(1);
    expect(computePlayerThreatScore(mega as never)).toBeGreaterThanOrEqual(0);
    expect(computePlayerThreatScore(weak as never)).toBeLessThanOrEqual(1);
    expect(computePlayerThreatScore(weak as never)).toBeGreaterThanOrEqual(0);
  });

  it('rank standing is monotone: better best-rank → higher score', async () => {
    const { computePlayerThreatScore } = await import('@/engine/ai/memory/perceptionSnapshot');
    const top = threatState({ bestRank: 2, totalRanked: 100 });
    const mid = threatState({ bestRank: 50, totalRanked: 100 });
    const low = threatState({ bestRank: 95, totalRanked: 100 });
    expect(computePlayerThreatScore(top as never)).toBeGreaterThan(
      computePlayerThreatScore(mid as never)
    );
    expect(computePlayerThreatScore(mid as never)).toBeGreaterThan(
      computePlayerThreatScore(low as never)
    );
  });

  it('fame share is monotone: richer player (world fixed) → higher score', async () => {
    const { computePlayerThreatScore } = await import('@/engine/ai/memory/perceptionSnapshot');
    const rich = threatState({ playerFame: 400 });
    const poor = threatState({ playerFame: 50 });
    expect(computePlayerThreatScore(rich as never)).toBeGreaterThan(
      computePlayerThreatScore(poor as never)
    );
  });

  it('recent form is monotone: more wins in the window → higher score', async () => {
    const { computePlayerThreatScore } = await import('@/engine/ai/memory/perceptionSnapshot');
    const hot = threatState({
      playerFights: [
        { week: 0, won: true },
        { week: 1, won: true },
        { week: 2, won: true },
      ],
    });
    const cold = threatState({
      playerFights: [
        { week: 0, won: false },
        { week: 1, won: false },
        { week: 2, won: false },
      ],
    });
    expect(computePlayerThreatScore(hot as never)).toBeGreaterThan(
      computePlayerThreatScore(cold as never)
    );
  });

  it('no recent fights reads neutral — worse than all-wins, better than all-losses', async () => {
    const { computePlayerThreatScore } = await import('@/engine/ai/memory/perceptionSnapshot');
    const silent = threatState({ playerFights: [] });
    const hot = threatState({ playerFights: [{ week: 0, won: true }] });
    const cold = threatState({ playerFights: [{ week: 0, won: false }] });
    expect(computePlayerThreatScore(silent as never)).toBeLessThan(
      computePlayerThreatScore(hot as never)
    );
    expect(computePlayerThreatScore(silent as never)).toBeGreaterThan(
      computePlayerThreatScore(cold as never)
    );
  });

  it('fights outside the 4-week window do not count', async () => {
    const { computePlayerThreatScore } = await import('@/engine/ai/memory/perceptionSnapshot');
    // All wins 6+ weeks back — form reads as if no recent fights at all.
    const ancient = threatState({
      playerFights: [
        { week: 6, won: true },
        { week: 8, won: true },
      ],
    });
    const silent = threatState({ playerFights: [] });
    expect(computePlayerThreatScore(ancient as never)).toBeCloseTo(
      computePlayerThreatScore(silent as never),
      5
    );
  });

  it('band projection: dominant/moderate/neutral thresholds form a monotone ladder', async () => {
    const { threatLevelFromScore } = await import('@/engine/ai/memory/perceptionSnapshot');
    expect(threatLevelFromScore(1)).toBe('Dominant');
    expect(threatLevelFromScore(0)).toBe('Neutral');
    // Ladder consistency: some mid score reads Moderate, and the Dominant
    // threshold sits strictly above the Moderate one.
    const dominantFloor = [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3].find(
      (v) => threatLevelFromScore(v) === 'Dominant'
    );
    const moderateCeiling = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7]
      .reverse()
      .find((v) => threatLevelFromScore(v) === 'Moderate');
    expect(dominantFloor).toBeDefined();
    expect(moderateCeiling).toBeDefined();
    expect(dominantFloor!).toBeGreaterThan(moderateCeiling!);
  });

  it('the snapshot carries the continuous score consistent with the projected level', async () => {
    const { threatLevelFromScore } = await import('@/engine/ai/memory/perceptionSnapshot');
    const state = populatedState();
    const snap = buildPerceptionSnapshot(state);
    expect(typeof snap.playerThreatScore).toBe('number');
    expect(snap.playerThreatLevel).toBe(threatLevelFromScore(snap.playerThreatScore!));
  });
});
