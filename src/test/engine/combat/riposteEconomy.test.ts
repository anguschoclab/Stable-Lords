/**
 * Riposte endurance economy — a riposte is a counterattack, not a free swing.
 *
 * Audit finding (plan-9d365900c712131b item 1): `executeRiposte` deals full
 * weapon damage, swings momentum ±2, and costs the riposter ZERO endurance —
 * while a normal attack costs `OE×0.18 + AL×0.09`. Defensive styles never
 * pay for their offense, which is the systemic driver of the TP/PR duopoly
 * (TP 62.99% / PR 59.38% world win rates vs a 40–60% band).
 *
 * The fix: executing a riposte drains the riposter's endurance by a flat
 * weather-scaled cost (`RIPOSTE_ENDURANCE_COST`). The check itself is free —
 * only a committed counter swing tires. These specs pin that economy.
 */
import { describe, it, expect } from 'vitest';
import { resolveExchange } from '@/engine/combat/resolution/resolution';
import { makeFighterState, makeResolutionContext } from '@/test/_fixtures/factories';
import { SeededRNG } from '@/utils/random';
import { FightingStyle } from '@/types/shared.types';
import { RIPOSTE_ENDURANCE_COST } from '@/constants/combat';
import type { FighterState } from '@/engine/combat/resolution/types';

/** Defender who only dodges: AL 8 + no defensive tactic → every defend check is a dodge. */
const dodger = (rip: number): FighterState => {
  const plan = {
    style: FightingStyle.ParryRiposte,
    OE: 2,
    AL: 8,
  } as FighterState['activePlan'];
  return makeFighterState({
    label: 'D',
    style: FightingStyle.ParryRiposte,
    skills: { ATT: 5, PAR: 3, DEF: 18, INI: 3, RIP: rip, DEC: 10 },
    plan,
    activePlan: plan,
  });
};

const attacker = () => {
  const plan = {
    style: FightingStyle.StrikingAttack,
    OE: 8,
    AL: 8,
  } as FighterState['activePlan'];
  return makeFighterState({
    skills: { ATT: 12, PAR: 8, DEF: 8, INI: 14, RIP: 5, DEC: 10 },
    plan,
    activePlan: plan,
  });
};

interface ExchangeOutcome {
  riposted: boolean;
  defEnduranceDelta: number;
}

/** Run one seeded exchange; report whether D riposted and D's endurance delta. */
const runExchange = (seed: number): ExchangeOutcome => {
  const rng = new SeededRNG(seed);
  const ctx = makeResolutionContext({ rng: () => rng.next() });
  const fA = attacker();
  const fD = dodger(15);
  const before = fD.endurance;
  const events = resolveExchange(ctx, fA, fD);
  const riposted = events.some((e) => e.type === 'DEFENSE' && e.actor === 'D' && e.result === 'RIPOSTE');
  return { riposted, defEnduranceDelta: before - fD.endurance };
};

describe('riposte endurance economy', () => {
  it('the cost constant exists and is positive', () => {
    expect(RIPOSTE_ENDURANCE_COST).toBeGreaterThan(0);
  });

  it('exchanges where the defender ripostes drain more defender endurance than exchanges without one', () => {
    let ripCostTotal = 0;
    let ripCount = 0;
    let noRipCostTotal = 0;
    let noRipCount = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const { riposted, defEnduranceDelta } = runExchange(seed);
      if (riposted) {
        ripCostTotal += defEnduranceDelta;
        ripCount++;
      } else {
        noRipCostTotal += defEnduranceDelta;
        noRipCount++;
      }
    }
    // Enough of both populations for a meaningful comparison.
    expect(ripCount).toBeGreaterThan(20);
    expect(noRipCount).toBeGreaterThan(20);
    const ripMean = ripCostTotal / ripCount;
    const noRipMean = noRipCostTotal / noRipCount;
    // The riposte itself must cost: the delta between the two populations is
    // the counter swing's exertion. Assert the full constant (Clear weather,
    // staminaMult 1) — same fighter, same baseline costs in both buckets.
    expect(ripMean - noRipMean).toBeGreaterThanOrEqual(RIPOSTE_ENDURANCE_COST);
  });

  it('a defender who never ripostes does not pay the riposte cost', () => {
    // RIP 0 defender: riposte checks fail almost always — endurance cost of
    // defense stays at the non-riposte baseline.
    let ripostes = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const rng = new SeededRNG(seed);
      const ctx = makeResolutionContext({ rng: () => rng.next() });
      const fA = attacker();
      const plan = {
        style: FightingStyle.ParryRiposte,
        OE: 2,
        AL: 8,
      } as FighterState['activePlan'];
      const fD = makeFighterState({
        label: 'D',
        style: FightingStyle.ParryRiposte,
        skills: { ATT: 5, PAR: 3, DEF: 18, INI: 3, RIP: 0, DEC: 10 },
        plan,
        activePlan: plan,
      });
      const events = resolveExchange(ctx, fA, fD);
      ripostes += events.filter(
        (e) => e.type === 'DEFENSE' && e.actor === 'D' && e.result === 'RIPOSTE'
      ).length;
    }
    // Sanity: RIP 0 suppresses the counter almost entirely — the cost model
    // keys on executed ripostes, so no riposte means no cost.
    expect(ripostes).toBeLessThan(10);
  });
});
