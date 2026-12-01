// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useGameStore } from '@/state/useGameStore';
import { createFreshState } from '@/engine/factories/gameStateFactory';
import { makeWarrior } from '@/engine/factories/warriorFactory';
import { FightingStyle } from '@/types/shared.types';
import type { Warrior, Attributes, BaseSkills, DerivedStats } from '@/types/game';
import type { GameState } from '@/types/state.types';
import type { PoolWarrior } from '@/engine/recruitment/recruitment';
import { makePoolWarrior as fixturePoolWarrior } from '@/test/_fixtures/factories';
import { REFRESH_COST } from '@/engine/recruitment/recruitment';
import { getScoutCost } from '@/engine/scouting/scouting';
import { BASE_ROSTER_CAP } from '@/constants/economy/roster';
import { SeededRNG, hashStr } from '@/utils/random';
import { toast } from 'sonner';
import '@/test/_setup/setup';

const mockNavigate = vi.fn();

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => mockNavigate,
}));

vi.mock('sonner', () => __SHARED_MOCKS.sonner);

import { useRecruit } from '@/pages/Recruit/hooks/useRecruit';
import { useRecruitFilters } from '@/pages/Recruit/hooks/useRecruitFilters';
import { useRecruitActions } from '@/pages/Recruit/hooks/useRecruitActions';

const baseAttrs: Attributes = { ST: 10, CN: 10, SZ: 10, WT: 10, WL: 10, SP: 10, DF: 10 };
const baseSkills: BaseSkills = { ATT: 10, DEF: 10, INI: 10, PAR: 10, RIP: 10, DEC: 10 };
const derivedStats: DerivedStats = { hp: 100, endurance: 100, damage: 5, encumbrance: 0 };

const makePoolWarrior = (overrides: Partial<PoolWarrior> = {}): PoolWarrior =>
  fixturePoolWarrior({
    id: 'pw1',
    name: 'TestRecruit',
    attributes: { ...baseAttrs },
    baseSkills: { ...baseSkills },
    derivedStats: { ...derivedStats },
    ...overrides,
  } as any);

function makeTestWarrior(id: string, name: string): Warrior {
  return makeWarrior({
    id: id as any,
    name: name,
    style: FightingStyle.StrikingAttack,
    attrs: baseAttrs,
  });
}

function loadState(partial?: Partial<GameState>) {
  const state = createFreshState('test-seed');
  state.treasury = 10000;
  state.roster = [];
  state.recruitPool = [
    makePoolWarrior({
      id: 'pw1',
      name: 'Alpha',
      tier: 'Common',
      cost: 50,
      age: 20,
      style: FightingStyle.StrikingAttack,
    }),
    makePoolWarrior({
      id: 'pw2',
      name: 'Beta',
      tier: 'Promising',
      cost: 100,
      age: 22,
      style: FightingStyle.BashingAttack,
    }),
    makePoolWarrior({
      id: 'pw3',
      name: 'Gamma',
      tier: 'Exceptional',
      cost: 200,
      age: 25,
      style: FightingStyle.StrikingAttack,
    }),
    makePoolWarrior({
      id: 'pw4',
      name: 'Delta',
      tier: 'Prodigy',
      cost: 400,
      age: 18,
      style: FightingStyle.ParryRiposte,
    }),
  ];
  Object.assign(state, partial);
  useGameStore.getState().loadGame('test-slot', state as GameState);
}

// ─── useRecruitFilters ─────────────────────────────────────────────────────

describe('useRecruitFilters', () => {
  it('returns all warriors when all tiers active and style=all', () => {
    const pool = [
      makePoolWarrior({ id: 'a', tier: 'Common' }),
      makePoolWarrior({ id: 'b', tier: 'Prodigy' }),
    ];
    const { result } = renderHook(() => useRecruitFilters(pool));
    expect(result.current.filteredPool).toHaveLength(2);
  });

  it('filters by tier when a tier is toggled off', () => {
    const pool = [
      makePoolWarrior({ id: 'a', tier: 'Common' }),
      makePoolWarrior({ id: 'b', tier: 'Prodigy' }),
    ];
    const { result } = renderHook(() => useRecruitFilters(pool));
    act(() => result.current.toggleTier('Prodigy'));
    expect(result.current.filteredPool).toHaveLength(1);
    expect(result.current.filteredPool[0]!.id).toBe('a');
  });

  it('toggleTier adds a tier back after removal', () => {
    const pool = [
      makePoolWarrior({ id: 'a', tier: 'Common' }),
      makePoolWarrior({ id: 'b', tier: 'Prodigy' }),
    ];
    const { result } = renderHook(() => useRecruitFilters(pool));
    act(() => result.current.toggleTier('Prodigy'));
    expect(result.current.filteredPool).toHaveLength(1);
    act(() => result.current.toggleTier('Prodigy'));
    expect(result.current.filteredPool).toHaveLength(2);
  });

  it('filters by style when activeStyle is set', () => {
    const pool = [
      makePoolWarrior({ id: 'a', style: FightingStyle.StrikingAttack }),
      makePoolWarrior({ id: 'b', style: FightingStyle.BashingAttack }),
    ];
    const { result } = renderHook(() => useRecruitFilters(pool));
    act(() => result.current.setActiveStyle(FightingStyle.BashingAttack));
    expect(result.current.filteredPool).toHaveLength(1);
    expect(result.current.filteredPool[0]!.id).toBe('b');
  });

  it('setActiveStyle updates the style filter', () => {
    const { result } = renderHook(() => useRecruitFilters([]));
    expect(result.current.activeStyle).toBe('all');
    act(() => result.current.setActiveStyle(FightingStyle.StrikingAttack));
    expect(result.current.activeStyle).toBe(FightingStyle.StrikingAttack);
  });

  it('setSortBy updates the sort mode', () => {
    const { result } = renderHook(() => useRecruitFilters([]));
    expect(result.current.sortBy).toBe('random');
    act(() => result.current.setSortBy('cost-asc'));
    expect(result.current.sortBy).toBe('cost-asc');
  });

  it('sorts by cost-asc correctly', () => {
    const pool = [
      makePoolWarrior({ id: 'a', cost: 300 }),
      makePoolWarrior({ id: 'b', cost: 50 }),
      makePoolWarrior({ id: 'c', cost: 150 }),
    ];
    const { result } = renderHook(() => useRecruitFilters(pool));
    act(() => result.current.setSortBy('cost-asc'));
    expect(result.current.filteredPool.map((w: PoolWarrior) => w.id)).toEqual(['b', 'c', 'a']);
  });

  it('sorts by cost-desc correctly', () => {
    const pool = [
      makePoolWarrior({ id: 'a', cost: 300 }),
      makePoolWarrior({ id: 'b', cost: 50 }),
      makePoolWarrior({ id: 'c', cost: 150 }),
    ];
    const { result } = renderHook(() => useRecruitFilters(pool));
    act(() => result.current.setSortBy('cost-desc'));
    expect(result.current.filteredPool.map((w: PoolWarrior) => w.id)).toEqual(['a', 'c', 'b']);
  });

  it('sorts by age-asc correctly', () => {
    const pool = [
      makePoolWarrior({ id: 'a', age: 30 }),
      makePoolWarrior({ id: 'b', age: 18 }),
      makePoolWarrior({ id: 'c', age: 25 }),
    ];
    const { result } = renderHook(() => useRecruitFilters(pool));
    act(() => result.current.setSortBy('age-asc'));
    expect(result.current.filteredPool.map((w: PoolWarrior) => w.id)).toEqual(['b', 'c', 'a']);
  });

  it('defaults to random sort', () => {
    const pool = [
      makePoolWarrior({ id: 'a' }),
      makePoolWarrior({ id: 'b' }),
      makePoolWarrior({ id: 'c' }),
    ];
    const { result } = renderHook(() => useRecruitFilters(pool, 5));
    expect(result.current.sortBy).toBe('random');
    expect(result.current.filteredPool).toHaveLength(3);
  });

  it('produces the same random order for the same seed across renders', () => {
    const pool = [
      makePoolWarrior({ id: 'a' }),
      makePoolWarrior({ id: 'b' }),
      makePoolWarrior({ id: 'c' }),
      makePoolWarrior({ id: 'd' }),
    ];
    const { result, rerender } = renderHook(() => useRecruitFilters(pool, 7));
    const firstOrder = result.current.filteredPool.map((w) => w.id);
    rerender();
    const secondOrder = result.current.filteredPool.map((w) => w.id);
    expect(secondOrder).toEqual(firstOrder);
  });

  it('does not order recruits by hidden potential when random is active', () => {
    const pool = [
      makePoolWarrior({
        id: 'a',
        potential: { ST: 10, CN: 10, SZ: 10, WT: 10, WL: 10, SP: 10, DF: 10 },
      }),
      makePoolWarrior({
        id: 'b',
        potential: { ST: 15, CN: 15, SZ: 15, WT: 15, WL: 15, SP: 15, DF: 15 },
      }),
      makePoolWarrior({
        id: 'c',
        potential: { ST: 20, CN: 20, SZ: 20, WT: 20, WL: 20, SP: 20, DF: 20 },
      }),
      makePoolWarrior({
        id: 'd',
        potential: { ST: 25, CN: 25, SZ: 25, WT: 25, WL: 25, SP: 25, DF: 25 },
      }),
    ];
    const { result } = renderHook(() => useRecruitFilters(pool, 3));
    const ids = result.current.filteredPool.map((w) => w.id);
    // potential-desc order would be ['d', 'c', 'b', 'a']; random should not match
    expect(ids).not.toEqual(['d', 'c', 'b', 'a']);
  });

  it('handles undefined recruitPool defensively', () => {
    const { result } = renderHook(() => useRecruitFilters(undefined));
    expect(result.current.filteredPool).toEqual([]);
  });
});

// ─── useRecruitActions ─────────────────────────────────────────────────────

describe('useRecruitActions', () => {
  let setState: any;
  let deductFunds: any;

  function renderActionsHook(overrides?: { rosterFull?: boolean; navigate?: typeof mockNavigate }) {
    setState = vi.fn();
    deductFunds = vi.fn(() => true);
    const { result } = renderHook(() =>
      useRecruitActions({
        rosterFull: overrides?.rosterFull ?? false,
        setState,
        deductFunds,
        week: 1,
        navigate: overrides?.navigate ?? mockNavigate,
      })
    );
    return result;
  }

  beforeEach(() => {
    loadState();
    mockNavigate.mockClear();
  });

  // ── handleRecruit ──

  it('handleRecruit calls deductFunds with base cost', () => {
    const result = renderActionsHook();
    const w = makePoolWarrior({ cost: 50 });
    act(() => result.current.handleRecruit(w, false));
    expect(deductFunds).toHaveBeenCalledWith(50, expect.any(String), 'recruit');
  });

  it('handleRecruit with bonus calls deductFunds with cost + 50', () => {
    const result = renderActionsHook();
    const w = makePoolWarrior({ cost: 50 });
    act(() => result.current.handleRecruit(w, true));
    expect(deductFunds).toHaveBeenCalledWith(100, expect.any(String), 'recruit');
  });

  it('handleRecruit does nothing when roster is full', () => {
    const result = renderActionsHook({ rosterFull: true });
    const w = makePoolWarrior({ cost: 50 });
    act(() => result.current.handleRecruit(w, false));
    expect(deductFunds).not.toHaveBeenCalled();
    expect(setState).not.toHaveBeenCalled();
  });

  it('handleRecruit does nothing when deductFunds returns false', () => {
    deductFunds = vi.fn(() => false);
    setState = vi.fn();
    const { result } = renderHook(() =>
      useRecruitActions({
        rosterFull: false,
        setState,
        deductFunds,
        week: 1,
        navigate: mockNavigate,
      })
    );
    const w = makePoolWarrior({ cost: 50 });
    act(() => result.current.handleRecruit(w, false));
    expect(setState).not.toHaveBeenCalled();
  });

  it('handleRecruit calls setState to add warrior and remove from pool', () => {
    const result = renderActionsHook();
    const w = makePoolWarrior({ id: 'pw1', name: 'TestRecruit', cost: 50 });
    act(() => result.current.handleRecruit(w, false));
    expect(setState).toHaveBeenCalled();
  });

  it('handleRecruit on a free agent removes it from freeAgents, not just recruitPool', () => {
    const result = renderActionsHook();
    const w = makePoolWarrior({
      id: 'fa-1',
      name: 'Free Vet',
      cost: 120,
      source: 'freeAgent',
      shelfWeeksRemaining: 10,
    });
    act(() => result.current.handleRecruit(w, false));
    expect(setState).toHaveBeenCalled();

    const draft = {
      week: 1,
      roster: [] as Warrior[],
      recruitPool: [] as PoolWarrior[],
      freeAgents: [w],
      player: { stableName: 'Test Stable' },
      newsletter: [] as { id: string; week: number; title: string; items: string[] }[],
    };
    act(() => setState.mock.calls[0]![0](draft as never));

    expect(draft.roster).toHaveLength(1);
    expect(draft.freeAgents).toHaveLength(0);
  });

  it('handleRecruit preserves identity, fame, and career for veteran free agents', () => {
    const result = renderActionsHook();
    const w = makePoolWarrior({
      id: 'w-vet',
      name: 'Old Veteran',
      cost: 50,
      veteran: {
        fame: 120,
        popularity: 60,
        career: { wins: 9, losses: 3, kills: 1 },
        titles: ['arena_champion'],
      },
    });
    act(() => result.current.handleRecruit(w, false));
    expect(setState).toHaveBeenCalled();

    const draft = {
      week: 1,
      roster: [] as Warrior[],
      recruitPool: [w],
      player: { stableName: 'Test Stable' },
      newsletter: [] as { id: string; week: number; title: string; items: string[] }[],
    };
    act(() => setState.mock.calls[0]![0](draft as never));

    const signed = draft.roster[0]!;
    expect(signed.id).toBe('w-vet');
    expect(signed.fame).toBe(120);
    expect(signed.popularity).toBe(60);
    expect(signed.career).toEqual({ wins: 9, losses: 3, kills: 1 });
    expect(signed.titles).toEqual(['arena_champion']);
    expect(draft.recruitPool).toHaveLength(0);
  });

  it('signed recruit preserves traits, lore, origin, favorites, lineage, and luckfactor', () => {
    const result = renderActionsHook();
    const w = makePoolWarrior({
      id: 'pw-x',
      name: 'Full Package',
      cost: 50,
      traits: ['iron_will'],
      lore: 'Raised by wolves.',
      origin: 'The far north',
      favorites: {
        weaponId: 'broadsword',
        rhythm: { oe: 6, al: 4 },
        discovered: { weapon: true, rhythm: false, weaponHints: 2, rhythmHints: 0 },
      },
      lineage: { generation: 3, pedigree: 'Noble Blood' },
      luckfactor: { ATT: 2, DEF: -1, INI: 1, PAR: 0, RIP: 3, DEC: -2 },
    });
    act(() => result.current.handleRecruit(w, false));

    const draft = {
      week: 1,
      roster: [] as Warrior[],
      recruitPool: [w],
      freeAgents: [] as PoolWarrior[],
      player: { id: 'player-1', stableName: 'Test Stable' },
      newsletter: [] as { id: string; week: number; title: string; items: string[] }[],
      rosterBonus: 0,
    };
    act(() => setState.mock.calls[0]![0](draft as never));

    const signed = draft.roster[0]!;
    expect(signed.traits).toEqual(['iron_will']);
    expect(signed.lore).toBe('Raised by wolves.');
    expect(signed.origin).toBe('The far north');
    expect(signed.favorites).toEqual(w.favorites);
    expect(signed.lineage).toEqual(w.lineage);
    expect(signed.luckfactor).toEqual(w.luckfactor);
    expect(signed.stableId).toBe('player-1');
  });

  it('in-draft cap rejection: a full draft roster signs nothing and keeps pools intact', () => {
    const result = renderActionsHook();
    const w = makePoolWarrior({ id: 'pw-cap', cost: 50 });
    act(() => result.current.handleRecruit(w, false));
    expect(setState).toHaveBeenCalled();

    const fullRoster = Array.from({ length: BASE_ROSTER_CAP }, (_, i) =>
      makeTestWarrior(`wx${i}`, `Warrior${i}`)
    );
    const draft = {
      week: 1,
      roster: fullRoster,
      recruitPool: [w],
      freeAgents: [] as PoolWarrior[],
      player: { id: 'player-1', stableName: 'Test Stable' },
      newsletter: [] as { id: string; week: number; title: string; items: string[] }[],
      rosterBonus: 0,
    };
    act(() => setState.mock.calls[0]![0](draft as never));

    expect(draft.roster).toHaveLength(BASE_ROSTER_CAP);
    expect(draft.roster.every((x) => x.id !== 'pw-cap')).toBe(true);
    expect(draft.recruitPool).toEqual([w]);
  });

  it('pre-flight rejects a recruit whose id is registered dead before funds move', () => {
    loadState({ deadWarriorIds: ['pw-dead' as never] });
    const result = renderActionsHook();
    const w = makePoolWarrior({ id: 'pw-dead', cost: 50 });
    act(() => result.current.handleRecruit(w, false));
    expect(toast.error).toHaveBeenCalled();
    expect(deductFunds).not.toHaveBeenCalled();
    expect(setState).not.toHaveBeenCalled();
  });

  it('pre-flight rejects when the live roster is at the cap (ROSTER_FULL)', () => {
    const full = Array.from({ length: BASE_ROSTER_CAP }, (_, i) =>
      makeTestWarrior(`wf${i}`, `Warrior${i}`)
    );
    loadState({ roster: full });
    const result = renderActionsHook();
    const w = makePoolWarrior({ id: 'pw-full', cost: 50 });
    act(() => result.current.handleRecruit(w, false));
    expect(toast.error).toHaveBeenCalled();
    expect(deductFunds).not.toHaveBeenCalled();
    expect(setState).not.toHaveBeenCalled();
  });

  // ── handleScout ──

  it('handleScout calls deductFunds with the purchased tier cost', () => {
    const result = renderActionsHook();
    const w = makePoolWarrior({ id: 'scout1' });
    act(() => result.current.handleScout(w, 'Basic'));
    expect(deductFunds).toHaveBeenCalledWith(getScoutCost('Basic'), expect.any(String), 'other');
  });

  it('handleScout charges the Expert tier price for Expert reports', () => {
    const result = renderActionsHook();
    const w = makePoolWarrior({ id: 'scout1' });
    act(() => result.current.handleScout(w, 'Expert'));
    expect(deductFunds).toHaveBeenCalledWith(getScoutCost('Expert'), expect.any(String), 'other');
    expect(result.current.scoutReports['scout1']?.quality).toBe('Expert');
  });

  it('handleScout adds id to scoutedIds and report to scoutReports', () => {
    const result = renderActionsHook();
    const w = makePoolWarrior({ id: 'scout1' });
    act(() => result.current.handleScout(w, 'Detailed'));
    expect(result.current.scoutedIds.has('scout1')).toBe(true);
    expect(result.current.scoutReports['scout1']).toBeDefined();
  });

  it('handleScout does nothing when deductFunds returns false', () => {
    deductFunds = vi.fn(() => false);
    setState = vi.fn();
    const { result } = renderHook(() =>
      useRecruitActions({
        rosterFull: false,
        setState,
        deductFunds,
        week: 1,
        navigate: mockNavigate,
      })
    );
    const w = makePoolWarrior({ id: 'scout1' });
    act(() => result.current.handleScout(w, 'Basic'));
    expect(result.current.scoutedIds.has('scout1')).toBe(false);
  });

  // ── handleRefresh ──

  it('handleRefresh calls deductFunds with REFRESH_COST', () => {
    const result = renderActionsHook();
    act(() => result.current.handleRefresh());
    expect(deductFunds).toHaveBeenCalledWith(REFRESH_COST, expect.any(String), 'other');
  });

  it('handleRefresh calls setState to replace pool', () => {
    const result = renderActionsHook();
    act(() => result.current.handleRefresh());
    expect(setState).toHaveBeenCalled();
  });

  it('handleRefresh does nothing when deductFunds returns false', () => {
    deductFunds = vi.fn(() => false);
    setState = vi.fn();
    const { result } = renderHook(() =>
      useRecruitActions({
        rosterFull: false,
        setState,
        deductFunds,
        week: 1,
        navigate: mockNavigate,
      })
    );
    act(() => result.current.handleRefresh());
    expect(setState).not.toHaveBeenCalled();
  });

  // ── handleCustomCreate ──

  it('handleCustomCreate calls deductFunds with 200g', () => {
    const result = renderActionsHook();
    act(() =>
      result.current.handleCustomCreate({
        name: 'CustomWarrior',
        style: FightingStyle.StrikingAttack,
        attributes: { ...baseAttrs },
      })
    );
    expect(deductFunds).toHaveBeenCalledWith(200, expect.any(String), 'recruit');
  });

  it('handleCustomCreate does nothing when roster is full', () => {
    const result = renderActionsHook({ rosterFull: true });
    act(() =>
      result.current.handleCustomCreate({
        name: 'CustomWarrior',
        style: FightingStyle.StrikingAttack,
        attributes: { ...baseAttrs },
      })
    );
    expect(deductFunds).not.toHaveBeenCalled();
  });

  it('handleCustomCreate does nothing when deductFunds returns false', () => {
    deductFunds = vi.fn(() => false);
    setState = vi.fn();
    const { result } = renderHook(() =>
      useRecruitActions({
        rosterFull: false,
        setState,
        deductFunds,
        week: 1,
        navigate: mockNavigate,
      })
    );
    act(() =>
      result.current.handleCustomCreate({
        name: 'CustomWarrior',
        style: FightingStyle.StrikingAttack,
        attributes: { ...baseAttrs },
      })
    );
    expect(setState).not.toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('refresh draft preserves academy-claimed and apprentice entries while cycling the rest', () => {
    const result = renderActionsHook();
    act(() => result.current.handleRefresh());
    expect(setState).toHaveBeenCalled();

    const claimed = makePoolWarrior({
      id: 'claimed-1',
      academyStableId: 'r-1' as never,
      academyClaimExpiryWeek: 7,
    });
    const apprentice = makePoolWarrior({ id: 'app-1', source: 'apprentice' });
    const normal = makePoolWarrior({ id: 'normal-1' });
    const draft = {
      week: 5,
      roster: [] as Warrior[],
      recruitPool: [claimed, apprentice, normal],
      freeAgents: [] as PoolWarrior[],
      rivals: [{ roster: [] }] as never,
      retired: [] as Warrior[],
      player: { stableName: 'Test Stable' },
      newsletter: [] as { id: string; week: number; title: string; items: string[] }[],
    };
    act(() => setState.mock.calls[0]![0](draft as never));

    const ids = draft.recruitPool.map((w) => w.id);
    expect(ids).toContain('claimed-1');
    expect(ids).toContain('app-1');
    expect(ids).not.toContain('normal-1');
  });

  it('custom-create draft mints an id that avoids dead identities and stamps the stable', () => {
    const result = renderActionsHook({ navigate: mockNavigate });
    act(() =>
      result.current.handleCustomCreate({
        name: 'Custom Warrior',
        style: FightingStyle.StrikingAttack,
        attributes: { ST: 10, CN: 10, SZ: 10, WT: 10, WL: 10, SP: 10, DF: 10 },
      })
    );
    expect(setState).toHaveBeenCalled();

    // The draft mints from SeededRNG(week + hashStr(name)); seed its first
    // candidate as dead so the loop must re-roll.
    const probe = new SeededRNG(1 + hashStr('Custom Warrior'));
    const firstCandidate = probe.uuid('warrior');
    const draft = {
      week: 1,
      roster: [] as Warrior[],
      deadWarriorIds: [firstCandidate] as never,
      player: { id: 'player-1', stableName: 'Test Stable' },
      rosterBonus: 0,
    };
    act(() => setState.mock.calls[0]![0](draft as never));

    const w = draft.roster[0]!;
    expect(w.id).not.toBe(firstCandidate);
    expect(w.stableId).toBe('player-1');
  });

  it('custom-create draft refuses to push past the active cap in-draft', () => {
    const result = renderActionsHook({ navigate: mockNavigate });
    act(() =>
      result.current.handleCustomCreate({
        name: 'Blocked Warrior',
        style: FightingStyle.StrikingAttack,
        attributes: { ST: 10, CN: 10, SZ: 10, WT: 10, WL: 10, SP: 10, DF: 10 },
      })
    );
    const full = Array.from({ length: BASE_ROSTER_CAP }, (_, i) =>
      makeTestWarrior(`wc${i}`, `Warrior${i}`)
    );
    const draft = {
      week: 1,
      roster: full,
      player: { id: 'player-1', stableName: 'Test Stable' },
      rosterBonus: 0,
    };
    act(() => setState.mock.calls[0]![0](draft as never));

    expect(draft.roster).toHaveLength(BASE_ROSTER_CAP);
  });
});

// ─── useRecruit orchestrator ───────────────────────────────────────────────

describe('useRecruit orchestrator', () => {
  beforeEach(() => {
    loadState();
    mockNavigate.mockClear();
  });

  it('returns all expected keys', () => {
    const { result } = renderHook(() => useRecruit());
    const keys = Object.keys(result.current);
    expect(keys).toContain('roster');
    expect(keys).toContain('treasury');
    expect(keys).toContain('MAX_ROSTER');
    expect(keys).toContain('rosterFull');
    expect(keys).toContain('activeTiers');
    expect(keys).toContain('activeStyle');
    expect(keys).toContain('sortBy');
    expect(keys).toContain('canRefresh');
    expect(keys).toContain('scoutedIds');
    expect(keys).toContain('scoutReports');
    expect(keys).toContain('filteredPool');
    expect(keys).toContain('recruitPool');
    expect(keys).toContain('setActiveStyle');
    expect(keys).toContain('setSortBy');
    expect(keys).toContain('toggleTier');
    expect(keys).toContain('handleRecruit');
    expect(keys).toContain('handleScout');
    expect(keys).toContain('handleRefresh');
    expect(keys).toContain('handleCustomCreate');
  });

  it('merges freeAgents into the recruit pool the player sees', () => {
    loadState({
      freeAgents: [
        makePoolWarrior({
          id: 'fa-9',
          name: 'Displaced Vet',
          tier: 'Exceptional',
          cost: 300,
          source: 'freeAgent',
          shelfWeeksRemaining: 20,
        }),
      ],
    });
    const { result } = renderHook(() => useRecruit());
    const ids = result.current.filteredPool.map((w: PoolWarrior) => w.id);
    expect(ids).toContain('fa-9');
    expect(ids).toContain('pw1'); // orphanage pool still present
  });

  it('MAX_ROSTER equals BASE_ROSTER_CAP + rosterBonus', () => {
    loadState({ rosterBonus: 5 });
    const { result } = renderHook(() => useRecruit());
    expect(result.current.MAX_ROSTER).toBe(BASE_ROSTER_CAP + 5);
  });

  it('rosterFull is true when roster.length >= MAX_ROSTER', () => {
    const roster = Array.from({ length: BASE_ROSTER_CAP }, (_, i) =>
      makeTestWarrior(`w${i}`, `Warrior${i}`)
    );
    loadState({ roster });
    const { result } = renderHook(() => useRecruit());
    expect(result.current.rosterFull).toBe(true);
  });

  it('rosterFull is false when roster.length < MAX_ROSTER', () => {
    loadState({ roster: [] });
    const { result } = renderHook(() => useRecruit());
    expect(result.current.rosterFull).toBe(false);
  });

  it('rosterFull ignores dead warriors lingering on the roster', () => {
    const roster = [
      ...Array.from({ length: BASE_ROSTER_CAP - 1 }, (_, i) =>
        makeTestWarrior(`w${i}`, `Warrior${i}`)
      ),
      { ...makeTestWarrior('w-dead', 'Fallen'), status: 'Dead' as const },
    ];
    loadState({ roster });
    const { result } = renderHook(() => useRecruit());
    expect(result.current.activeRosterSize).toBe(BASE_ROSTER_CAP - 1);
    expect(result.current.rosterFull).toBe(false);
  });

  it('canRefresh is false when treasury < REFRESH_COST', () => {
    loadState({ treasury: 10 });
    const { result } = renderHook(() => useRecruit());
    expect(result.current.canRefresh).toBe(false);
  });

  it('canRefresh is true when treasury >= REFRESH_COST', () => {
    loadState({ treasury: 1000 });
    const { result } = renderHook(() => useRecruit());
    expect(result.current.canRefresh).toBe(true);
  });
});
