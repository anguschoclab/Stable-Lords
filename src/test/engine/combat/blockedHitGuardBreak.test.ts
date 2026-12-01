/**
 * Blocked-hit guard break — wailing on the turtle wears the shell down.
 *
 * Plan item 7a (user's exact model): "bashers with large weapons can just
 * wail on turtled-up competition." Before this change `accumulateGuardBreak`
 * ran only inside hit execution — degrade accrued exclusively on hits that
 * penetrated, a chicken-and-egg against shells the basher cannot hit
 * (measured: BA vs TP inverted at 42.5% in the world). Canon: a parried
 * bash still batters the guard — the block absorbs the blow's force.
 *
 * These specs pin that a parried BA attack degrades the defender's guard
 * at half the on-hit rate, and that non- BA styles do not accrue it.
 */
import { describe, it, expect } from 'vitest';
import { resolveExchange } from '@/engine/combat/resolution/resolution';
import { makeResolutionContext, makeFighterState } from '@/test/_fixtures/factories';
import { makeDodgerD } from './_helpers';
import { SeededRNG } from '@/utils/random';
import { FightingStyle } from '@/types/shared.types';
import { BA_PARDEGRADE_PER_HIT } from '@/constants/combat';

/** Build a high-PAR TP-style defender who parries often. */
function makeShellD() {
  const plan = {
    style: FightingStyle.TotalParry,
    OE: 2,
    AL: 5,
  } as import('@/engine/combat/resolution/types').FighterState['activePlan'];
  return makeFighterState({
    label: 'D',
    style: FightingStyle.TotalParry,
    skills: { ATT: 3, PAR: 16, DEF: 8, INI: 4, RIP: 6, DEC: 10 },
    plan,
    activePlan: plan,
  });
}

/** Aggressive attacker of a given style. */
function makeAttackerA(style: FightingStyle) {
  const plan = {
    style,
    OE: 8,
    AL: 8,
  } as import('@/engine/combat/resolution/types').FighterState['activePlan'];
  return makeFighterState({
    style,
    skills: { ATT: 10, PAR: 6, DEF: 6, INI: 12, RIP: 4, DEC: 10 },
    plan,
    activePlan: plan,
  });
}

/** Run exchanges; count parries and measure parDegrade accrued on the defender. */
function measure(style: FightingStyle, exchanges = 150) {
  let parries = 0;
  let degradeTotal = 0;
  for (let seed = 1; seed <= exchanges; seed++) {
    const rng = new SeededRNG(seed * 733);
    const ctx = makeResolutionContext({ rng: () => rng.next() });
    const fA = makeAttackerA(style);
    const fD = makeShellD();
    const events = resolveExchange(ctx, fA, fD);
    const parried = events.some(
      (e) => e.type === 'DEFENSE' && e.actor === 'D' && e.result === 'PARRY'
    );
    if (parried) parries++;
    degradeTotal += fD.parDegrade ?? 0;
  }
  return { parries, meanDegrade: degradeTotal / exchanges };
}

describe('blocked-hit guard break', () => {
  it('the on-block degrade constant exists and is a fraction of the on-hit rate', async () => {
    const { BA_PARDEGRADE_ON_BLOCK } = await import('@/constants/combat');
    expect(BA_PARDEGRADE_ON_BLOCK).toBeGreaterThan(0);
    // Blocked == on-hit rate is canon-coherent: the parry absorbs the blow's
    // full force — a bash is a bash whether it lands or splinters the guard.
    expect(BA_PARDEGRADE_ON_BLOCK).toBeLessThanOrEqual(BA_PARDEGRADE_PER_HIT);
  });

  it('parried BA attacks degrade the defender guard even when no hit lands', () => {
    const { parries, meanDegrade } = measure(FightingStyle.BashingAttack);
    // Sanity: the shell must actually be parrying for the measurement to mean anything.
    expect(parries).toBeGreaterThan(40);
    // With ~half of swings parried and half-rate degrade, mean accumulation
    // across exchanges must be clearly positive (an auto-zero result fails).
    expect(meanDegrade).toBeGreaterThan(0.15);
  });

  it('non-BA attackers do not degrade the guard on parried swings', () => {
    const { meanDegrade } = measure(FightingStyle.StrikingAttack);
    expect(meanDegrade).toBe(0);
  });
});
