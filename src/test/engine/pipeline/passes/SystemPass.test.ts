import { describe, it, expect } from 'vitest';
import { runSystemPass } from '@/engine/pipeline/passes/SystemPass';
import { resolveImpacts } from '@/engine/impacts';
import { createFreshState } from '@/engine/factories/gameStateFactory';
import { FightingStyle, WarriorId, StableId } from '@/types/shared.types';
import { makeRival, makeWarrior, makePoolWarrior } from '@/test/_fixtures/factories';
import type { RivalStableData } from '@/types/state.types';

describe('SystemPass Snapshotting Logic', () => {
  it('creates initial yearly snapshots on Year 1 Week 1 if absent', () => {
    const baseState = createFreshState('seed-1');
    baseState.week = 1;
    baseState.year = 1;
    baseState.season = 'Spring';

    const warriorId = 'test-warrior-1' as WarriorId;
    baseState.roster = [
      {
        id: warriorId,
        name: 'Test Warrior',
        career: { wins: 5, losses: 2, kills: 1 },
        fame: 100,
        yearlySnapshots: undefined,
      } as any,
    ];
    baseState.rivals = [];

    const impact = runSystemPass(baseState);

    expect(impact.rosterUpdates).toBeDefined();
    const warriorUpdate = impact.rosterUpdates?.get(warriorId);
    expect(warriorUpdate?.yearlySnapshots?.[1]).toBeDefined();
    expect(warriorUpdate?.yearlySnapshots?.[1]?.wins).toBe(5);
  });

  it('creates yearly snapshots on the transition tick (Week 52 → Week 1)', () => {
    const baseState = createFreshState('seed-2');
    baseState.week = 52; // End of Year 1 — the transition tick
    baseState.year = 1;
    baseState.season = 'Winter';

    const warriorId = 'test-warrior-2' as WarriorId;
    baseState.roster = [
      {
        id: warriorId,
        name: 'Year 2 Warrior',
        career: { wins: 15, losses: 5, kills: 2 },
        fame: 250,
        yearlySnapshots: {
          1: { wins: 5, losses: 2, kills: 1, fame: 100 },
        },
      } as any,
    ];
    baseState.rivals = [];

    const impact = runSystemPass(baseState);

    expect(impact.rosterUpdates).toBeDefined();
    const warriorUpdate = impact.rosterUpdates?.get(warriorId);

    // Snapshot for Year 2 should be created *during* the transition tick,
    // before any Year 2 bouts are fought.
    expect(warriorUpdate?.yearlySnapshots?.[2]).toBeDefined();
    expect(warriorUpdate?.yearlySnapshots?.[2]?.wins).toBe(15);

    // It should also have preserved the Year 1 snapshot
    expect(warriorUpdate?.yearlySnapshots?.[1]).toBeDefined();
    expect(warriorUpdate?.yearlySnapshots?.[1]?.wins).toBe(5);
  });

  it('keeps hall-of-fame award updates AND snapshots on the same warrior at year transition', () => {
    // Week 52 → 1: award processing, snapshot creation, AND seasonal churn
    // all fire on the same tick — their per-warrior updates must compose,
    // not clobber each other.
    const baseState = createFreshState('seed-clobber');
    baseState.week = 52;
    baseState.year = 1;
    baseState.season = 'Winter';
    baseState.absoluteWeek = 52;

    const warriorId = 'award-winner' as WarriorId;
    baseState.roster = [
      {
        id: warriorId,
        name: 'Award Winner',
        style: FightingStyle.StrikingAttack,
        career: { wins: 12, losses: 2, kills: 1 },
        fame: 100,
        yearlySnapshots: {
          1: { wins: 0, losses: 0, kills: 0, fame: 0 },
        },
        status: 'Active',
        stableId: baseState.player.id,
      } as any,
    ];
    baseState.rivals = [];

    const impact = runSystemPass(baseState);
    const res = resolveImpacts(baseState, [impact]);

    const w = res.roster.find((x) => x.id === warriorId);
    // Award effects must land: WOTY fame bump + warrior.awards record.
    expect(w?.awards?.some((a) => a.type === 'WARRIOR_OF_YEAR')).toBe(true);
    expect(w?.fame).toBeGreaterThan(100);
    // …and the Year 2 baseline snapshot must land on the SAME warrior.
    expect(w?.yearlySnapshots?.[2]?.wins).toBe(12);
  });

  it('keeps award updates AND snapshots on rival warriors through seasonal churn', () => {
    // Same tick, rival side: churn writes whole-stable rivalsUpdates while
    // award processing + snapshots write per-warrior updates — both must
    // survive (regression: whole-roster replaces erased award+snapshot).
    const baseState = createFreshState('seed-clobber-rival');
    baseState.week = 52;
    baseState.year = 1;
    baseState.season = 'Winter';
    baseState.absoluteWeek = 52;
    baseState.roster = [];

    const warriorId = 'rival-star' as WarriorId;
    const rival = makeRival({
      id: 'r1' as StableId,
      treasury: 50_000,
      owner: {
        id: 'r1' as StableId,
        name: 'Owner',
        stableName: 'Rival Stable',
        fame: 50,
        renown: 10,
        titles: 0,
      } as never,
      roster: [
        makeWarrior({
          id: warriorId,
          name: 'Rival Star',
          stableId: 'r1' as StableId,
          career: { wins: 15, losses: 0, kills: 0 },
          fame: 60,
          yearlySnapshots: {
            1: { wins: 0, losses: 0, kills: 0, fame: 0 },
          },
        }),
      ],
    });
    baseState.rivals = [rival];

    const impact = runSystemPass(baseState);
    const res = resolveImpacts(baseState, [impact]);

    const w = res.rivals.flatMap((r) => r.roster).find((x) => x.id === warriorId);
    // Rival warrior won WOTY + CLASS_MVP — fame bump(s) + award records land…
    expect(w?.awards?.some((a) => a.type === 'WARRIOR_OF_YEAR')).toBe(true);
    expect(w?.fame).toBeGreaterThan(60);
    // …while the Year 2 snapshot still lands on the same warrior.
    expect(w?.yearlySnapshots?.[2]?.wins).toBe(15);
  });

  it('does NOT create snapshots on a post-rollover tick (they were already created on the transition tick)', () => {
    const baseState = createFreshState('seed-3');
    baseState.week = 1;
    baseState.year = 2; // Already rolled over to Year 2
    baseState.season = 'Spring';

    const warriorId = 'test-warrior-3' as WarriorId;
    baseState.roster = [
      {
        id: warriorId,
        name: 'Post-Rollover Warrior',
        career: { wins: 20, losses: 5, kills: 3 },
        fame: 300,
        yearlySnapshots: {
          1: { wins: 5, losses: 2, kills: 1, fame: 100 },
          2: { wins: 15, losses: 5, kills: 2, fame: 250 }, // Already snapshotted on transition tick
        },
      } as any,
    ];
    baseState.rivals = [];

    const impact = runSystemPass(baseState);

    // No snapshot should be created here — the Year 2 baseline was already
    // captured during the Week 52 → Week 1 transition tick.
    expect(impact.rosterUpdates).toBeUndefined();
  });
});

describe('SystemPass — seasonal churn wiring', () => {
  // Week 13 → 14 crosses Spring → Summer, so processSeasonalChurn fires.
  const churnState = (rivals: RivalStableData[]) => {
    const state = createFreshState('churn-seed');
    state.week = 13;
    state.year = 1;
    state.season = 'Spring';
    state.absoluteWeek = 13;
    state.rivals = rivals;
    state.recruitPool = [];
    return state;
  };

  it('removes a bankrupt stable via rivalsRemovals instead of discarding the churn result', () => {
    const bankrupt = makeRival({
      id: 'r-dead' as StableId,
      treasury: -10_000,
      roster: [makeWarrior({ id: 'w-displaced' as WarriorId })],
    });
    const healthy = makeRival({ id: 'r-ok' as StableId, treasury: 5_000, roster: [] });

    const impact = runSystemPass(churnState([bankrupt, healthy]));

    expect(impact.rivalsRemovals).toContain('r-dead');
  });

  it('routes the removed stable roster onto the free-agent shelf', () => {
    const bankrupt = makeRival({
      id: 'r-dead' as StableId,
      treasury: -10_000,
      roster: [makeWarrior({ id: 'w-displaced' as WarriorId })],
    });

    const impact = runSystemPass(churnState([bankrupt]));

    expect((impact.freeAgentAdditions ?? []).map((p) => p.id)).toContain('w-displaced');
  });

  it('keeps rival updates off removed stables and on retained ones', () => {
    const bankrupt = makeRival({ id: 'r-dead' as StableId, treasury: -10_000, roster: [] });
    const healthy = makeRival({ id: 'r-ok' as StableId, treasury: 5_000, roster: [] });

    const impact = runSystemPass(churnState([bankrupt, healthy]));

    // Philosophy/churn updates target the post-churn world — the shuttered
    // stable must not receive updates, and the survivor still gets them.
    expect(impact.rivalsUpdates?.has('r-dead' as StableId)).toBe(false);
    expect(impact.rivalsUpdates?.has('r-ok' as StableId)).toBe(true);
  });

  it('still emits the seasonal summary newsletter with collapse news', () => {
    const bankrupt = makeRival({ id: 'r-dead' as StableId, treasury: -10_000, roster: [] });

    const impact = runSystemPass(churnState([bankrupt]));

    const items = impact.newsletterItems ?? [];
    expect(items.some((n) => (n.items ?? []).some((i) => i.includes('COLLAPSE')))).toBe(true);
  });
});

describe('SystemPass — player roster floor', () => {
  function floorState(): ReturnType<typeof createFreshState> {
    const s = createFreshState('seed-floor');
    s.week = 5;
    s.year = 1;
    s.season = 'Spring';
    s.roster = [];
    s.rivals = [];
    return s;
  }

  it('mints a fresh walk-on even when the pool has candidates — never draws from the pool', () => {
    // Regression pin for the same-stage clobber: a pool draw's `recruitPool`
    // write never survives rivalStrategy's replace, so the warrior would be
    // rostered AND remain in the pool (ghost duplicate). Floor recruits now
    // always mint fresh emergency stock instead.
    const state = floorState();
    const prodigy = makePoolWarrior({ id: 'prodigy-1', tier: 'Prodigy' });
    const common = makePoolWarrior({ id: 'common-1', tier: 'Common' });
    state.recruitPool = [prodigy, common];

    const impact = runSystemPass(state);

    const added = impact.rosterAdditions ?? [];
    expect(added).toHaveLength(1);
    expect(added[0]?.stableId).toBe(state.player.id);
    // The signed warrior is fresh stock — not either pool entry.
    expect(added[0]?.id).not.toBe('prodigy-1');
    expect(added[0]?.id).not.toBe('common-1');
    // No pool write leaves this pass — rivalStrategy owns the key in-stage.
    expect('recruitPool' in impact).toBe(false);
  });

  it('mints a walk-on through the recruit recipe when the pool is empty', () => {
    const state = floorState();
    state.recruitPool = [];

    const impact = runSystemPass(state);

    const added = impact.rosterAdditions ?? [];
    expect(added).toHaveLength(1);
    expect(added[0]?.stableId).toBe(state.player.id);
    expect('recruitPool' in impact).toBe(false);
  });
});

describe('V29-D2: tier progression fires at the season boundary', () => {
  function tierRival(over: Record<string, unknown> = {}) {
    return makeRival({
      tier: 'Minor',
      // 5 active warriors × 3 wins / 1 kill → 15 wins, 5 kills, 5 active:
      // clears every 'Established' threshold.
      roster: Array.from({ length: 5 }, () =>
        makeWarrior({ career: { wins: 3, losses: 0, kills: 1 } as never })
      ),
      ...over,
    });
  }

  it('promotes Minor→Established when thresholds met (week 13→14)', () => {
    const baseState = createFreshState('seed-tier-promote');
    baseState.week = 13;
    baseState.season = 'Spring';
    baseState.year = 1;
    const rival = tierRival();
    baseState.rivals = [rival];
    baseState.roster = [];

    const impact = runSystemPass(baseState);

    expect(impact.rivalsUpdates?.get(rival.id)?.tier).toBe('Established');
  });

  it('demotes Established→Minor when the active roster drops below the floor', () => {
    const baseState = createFreshState('seed-tier-demote');
    baseState.week = 13;
    baseState.season = 'Spring';
    baseState.year = 1;
    const rival = tierRival({
      tier: 'Established',
      roster: Array.from({ length: 2 }, () =>
        makeWarrior({ career: { wins: 30, losses: 0, kills: 0 } as never })
      ),
    });
    baseState.rivals = [rival];
    baseState.roster = [];

    const impact = runSystemPass(baseState);

    expect(impact.rivalsUpdates?.get(rival.id)?.tier).toBe('Minor');
  });

  it('emits playerUpdate at the season boundary when the player qualifies', () => {
    const baseState = createFreshState('seed-tier-player');
    baseState.week = 13;
    baseState.season = 'Spring';
    baseState.year = 1;
    baseState.rivals = [];
    // 5 active warriors × 3 wins / 1 kill → clears every 'Established' threshold.
    baseState.roster = Array.from({ length: 5 }, () =>
      makeWarrior({ career: { wins: 3, losses: 0, kills: 1 } as never })
    );

    const impact = runSystemPass(baseState);

    expect(impact.playerUpdate?.tier).toBe('Established');
    const items = impact.newsletterItems ?? [];
    expect(
      items.some((n) => (n.items ?? []).some((i) => i.includes(baseState.player.stableName)))
    ).toBe(true);
  });

  it('does not re-evaluate tiers mid-season (invariant)', () => {
    const baseState = createFreshState('seed-tier-mid');
    baseState.week = 5; // 5→6 stays inside Spring
    baseState.season = 'Spring';
    baseState.year = 1;
    const rival = tierRival();
    baseState.rivals = [rival];
    baseState.roster = [];

    const impact = runSystemPass(baseState);

    expect(impact.rivalsUpdates?.get(rival.id)?.tier).toBeUndefined();
  });
});
