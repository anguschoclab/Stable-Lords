/**
 * 2.0-RED — mint catch-up scaling must key on WORLD AGE (absoluteWeek), not
 * the seasonal calendar week. The seasonal lottery: `catchupStats =
 * min(40, week)` in rivalWarriorFactory is fed `nextWeek`/`state.week`
 * (seasonal, 1–52) by the floor-refill and expansion paths and literal 0 by
 * bankruptcy succession — so a mint in week 50 of year 1 gets +40 stats
 * while one in week 3 of year 6 gets +3, and successors never catch up at
 * all. In a world whose stables turn over every ~7 weeks (measured 88
 * bankruptcies in 25 weeks), this pins the population at rookie power
 * forever — the structural cause of the elite-opponent famine.
 */
import { describe, it, expect } from 'vitest';
import { mintSuccessorStable } from '@/engine/pipeline/passes/rivalStableShard/successorMint';
import { mintFloorRefill } from '@/engine/pipeline/passes/RivalStrategyPass/churn';
import { makeGameState, makeRival } from '@/test/_fixtures/factories';
import { ATTRIBUTE_KEYS } from '@/types/shared.types';
import type { Warrior } from '@/types/warrior.types';
import type { StableId } from '@/types/shared.types';

const tot = (w: Warrior) => ATTRIBUTE_KEYS.reduce((s, k) => s + w.attributes[k], 0);
const rosterTots = (roster: Warrior[]) => roster.map(tot);
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

function stateAt(absoluteWeek: number, rivalCount: number) {
  const rivals = Array.from({ length: rivalCount }, (_, i) =>
    makeRival({ id: `live_${i}` as StableId })
  );
  return makeGameState({
    absoluteWeek,
    week: ((absoluteWeek - 1) % 52) + 1,
    rivals,
  });
}

describe('mint catch-up scaling — keyed on world age (2.0)', () => {
  it('bankruptcy successors mint stronger in an older world', () => {
    const young = mintSuccessorStable(stateAt(1, 5), 0);
    const old = mintSuccessorStable(stateAt(200, 5), 0);
    expect(young).toBeDefined();
    expect(old).toBeDefined();
    const youngMean = mean(rosterTots(young!.roster));
    const oldMean = mean(rosterTots(old!.roster));
    // catchupStats = min(40, worldAge): year-4 mints carry the +40 cap,
    // year-0 mints carry nothing — the means must diverge by design.
    expect(oldMean).toBeGreaterThan(youngMean + 20);
  });

  it('floor-refill mints scale with world age, not seasonal week', () => {
    // Same seasonal week (25), different world ages — catch-up must differ.
    const deficitState = (absoluteWeek: number) => {
      const s = stateAt(absoluteWeek, 3);
      return s;
    };
    const youngState = deficitState(2); // year 1, seasonal week 2
    const oldState = deficitState(2 + 3 * 52); // year 4, same seasonal week 2
    const young = mintFloorRefill(youngState, youngState.rivals, 26);
    const old = mintFloorRefill(oldState, oldState.rivals, 26);
    expect(young.length).toBeGreaterThan(0);
    expect(old.length).toBeGreaterThan(0);
    const youngMean = mean(young.flatMap((r) => rosterTots(r.roster)));
    const oldMean = mean(old.flatMap((r) => rosterTots(r.roster)));
    expect(oldMean).toBeGreaterThan(youngMean + 20);
  });

  it('floor-refill catch-up is invariant across seasonal weeks at the same world age', () => {
    // Two worlds at the SAME absoluteWeek must mint identically strong
    // warriors regardless of which seasonal week the calendar shows — the
    // anti-lottery property. (Identical absoluteWeek + identical seed inputs
    // → byte-identical mints, so compare means only over distinct indices.)
    const a = stateAt(30, 3);
    const minted = mintFloorRefill(a, a.rivals, 1); // seasonal rollover — week 1
    const minted2 = mintFloorRefill(a, a.rivals, 31); // mid-season week 31
    expect(minted.length).toBeGreaterThan(0);
    expect(minted2.length).toBeGreaterThan(0);
    // Catch-up strength must not depend on the seasonal argument at all.
    const mean1 = mean(minted.flatMap((r) => rosterTots(r.roster)));
    const mean2 = mean(minted2.flatMap((r) => rosterTots(r.roster)));
    expect(Math.abs(mean1 - mean2)).toBeLessThan(1);
  });
});
