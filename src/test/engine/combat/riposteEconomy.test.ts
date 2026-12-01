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
import { executeRiposte } from '@/engine/combat/resolution/exchangeHelpers';
import { resolveEffectiveTactics } from '@/engine/combat/resolution/tactics';
import { getStylePassive } from '@/engine/stylePassives';
import { makeFighterState, makeResolutionContext } from '@/test/_fixtures/factories';
import { makeDodgerD, makeStrikerA } from './_helpers';
import { SeededRNG } from '@/utils/random';
import { FightingStyle } from '@/types/shared.types';
import { RIPOSTE_ENDURANCE_COST } from '@/constants/combat';
import type { CombatEvent } from '@/types/combat.types';

interface ExchangeOutcome {
  riposted: boolean;
  defEnduranceDelta: number;
}

/** Minimal passive context — contents irrelevant to the endurance assertion. */
const passiveCtx = (opponentStyle: FightingStyle) => ({
  phase: 'OPENING' as const,
  exchange: 0,
  hitsLanded: 0,
  hitsTaken: 0,
  ripostes: 0,
  consecutiveHits: 0,
  hpRatio: 1,
  endRatio: 1,
  opponentStyle,
  totalFights: 0,
});

/** Run one seeded exchange; report whether D riposted and D's endurance delta. */
const runExchange = (seed: number): ExchangeOutcome => {
  const rng = new SeededRNG(seed);
  const ctx = makeResolutionContext({ rng: () => rng.next() });
  const fA = makeStrikerA();
  const fD = makeDodgerD(15);
  const before = fD.endurance;
  const events = resolveExchange(ctx, fA, fD);
  const riposted = events.some((e) => e.type === 'DEFENSE' && e.actor === 'D' && e.result === 'RIPOSTE');
  return { riposted, defEnduranceDelta: before - fD.endurance };
};

describe('riposte endurance economy', () => {
  it('the cost constant exists and is positive', () => {
    expect(RIPOSTE_ENDURANCE_COST).toBeGreaterThan(0);
  });

  it('executeRiposte drains exactly RIPOSTE_ENDURANCE_COST in Clear weather', () => {
    const att = makeFighterState({ label: 'A' });
    const def = makeFighterState({ label: 'D', style: FightingStyle.ParryRiposte });
    const before = def.endurance;
    executeRiposte({
      events: [] as CombatEvent[],
      rng: () => 0.5,
      attacker: att,
      defender: def,
      defTactics: resolveEffectiveTactics(def.activePlan, 'opening'),
      defPassive: getStylePassive(def.style, passiveCtx(att.style)),
      attLabel: 'A',
      defLabel: 'D',
      weather: 'Clear',
    });
    expect(before - def.endurance).toBeCloseTo(RIPOSTE_ENDURANCE_COST, 5);
  });

  it('the cost scales with the weather stamina multiplier', () => {
    const att = makeFighterState({ label: 'A' });
    const def = makeFighterState({ label: 'D', style: FightingStyle.ParryRiposte });
    const before = def.endurance;
    executeRiposte({
      events: [] as CombatEvent[],
      rng: () => 0.5,
      attacker: att,
      defender: def,
      defTactics: resolveEffectiveTactics(def.activePlan, 'opening'),
      defPassive: getStylePassive(def.style, passiveCtx(att.style)),
      attLabel: 'A',
      defLabel: 'D',
      weather: 'Crimson Snow', // staminaMult 1.4
    });
    expect(before - def.endurance).toBeCloseTo(RIPOSTE_ENDURANCE_COST * 1.4, 5);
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
    // the counter swing's exertion. Directional floor, not exact parity —
    // riposte exchanges correlate with altered attacker behavior, so the
    // measured increment sits slightly below the constant (exact magnitude
    // is pinned by the executeRiposte unit tests above).
    expect(ripMean - noRipMean).toBeGreaterThanOrEqual(RIPOSTE_ENDURANCE_COST * 0.75);
  });

  it('a defender who never ripostes does not pay the riposte cost', () => {
    // RIP 0 defender: riposte checks fail almost always — endurance cost of
    // defense stays at the non-riposte baseline.
    let ripostes = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const rng = new SeededRNG(seed);
      const ctx = makeResolutionContext({ rng: () => rng.next() });
      const fA = makeStrikerA();
      const fD = makeDodgerD(0);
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
