/**
 * PS-vs-TP matchup identity — plan item 7 remainder, matrix-layer lever.
 *
 * Diagnosis chain (plan-9d365900c712131b): the TP-PS fixture cell measured
 * 83-86% for TP — a hard-lock. Unlike WS-TP, canon direction AGREES with
 * the emergence (design matrix: TP+1 attacking PS, PS−1 attacking TP —
 * scum beats the hybrid parry-striker), so this is a magnitude problem,
 * not an inversion. The anatomy is a defensive-mirror degeneracy: PS's
 * only win path (striking) feeds TP's win path (punishing attacks) — PS
 * attacks 6.6×/fight into the shell (39% parried) while TP lands 2.1
 * riposte hits/fight vs PS's 0.17. PS is structurally checkmated.
 *
 * PS is globally in-band (its payoff being void vs TP is cell-specific),
 * so the matrix is the correct surgical lever — mechanic buffs would
 * overbuff PS worldwide. Dose-response measured: PS+1 keeps TP clearly
 * favored at ~71% (canon direction preserved, hard-lock broken); PS+2
 * overshoots to near-parity ~53%, nearly losing the canon direction.
 * These specs pin (a) the calibrated matrix values and (b) the cell in
 * canon-faithful shape — TP favored but not locking.
 */
import { describe, it, expect } from 'vitest';
import { getMatchupBonus } from '@/constants/combat/combat/matchup';
import { simulateFight, defaultPlanForWarrior } from '@/engine/simulate';
import { loadCombatNarrative } from '@/data/narrative';
import { makeComputedWarrior } from '@/test/_fixtures/factories';
import { FightingStyle } from '@/types/shared.types';

const STD = { ST: 15, CN: 15, SZ: 15, WT: 15, WL: 15, SP: 15, DF: 15 };

function tpWinRateAsAttacker(n = 150): number {
  let wins = 0;
  for (let i = 0; i < n; i++) {
    const wA = makeComputedWarrior(STD, FightingStyle.TotalParry, {
      id: 'A' as never,
      name: 'A',
      fame: 0,
      age: 20,
    });
    const wD = makeComputedWarrior(STD, FightingStyle.ParryStrike, {
      id: 'D' as never,
      name: 'D',
      fame: 0,
      age: 20,
    });
    const out = simulateFight({
      planA: defaultPlanForWarrior(wA),
      planD: defaultPlanForWarrior(wD),
      warriorA: wA,
      warriorD: wD,
      providedRng: 7000 + i,
      deathRateMult: 0,
    });
    if (out.winner === 'A') wins++;
  }
  return wins / n;
}

describe('PS-vs-TP matchup identity (canon: scum beats the parry-striker, moderately)', () => {
  it('the matrix carries the calibrated PS+1/TP−1 correction', () => {
    expect(getMatchupBonus(FightingStyle.ParryStrike, FightingStyle.TotalParry)).toBe(1);
    expect(getMatchupBonus(FightingStyle.TotalParry, FightingStyle.ParryStrike)).toBe(-1);
  });

  it('the fixture cell keeps canon direction — TP still favored as attacker', async () => {
    await loadCombatNarrative();
    expect(tpWinRateAsAttacker()).toBeGreaterThan(0.55);
  });

  it('the fixture cell is out of hard-lock territory — TP below 78% as attacker', async () => {
    // Pre-fix measured 83.5%; the calibrated PS+1 dose measures ~71-74%.
    // The band pins both failure modes: removal of the edge re-locks the
    // cell; overdose flips the canon direction (caught by the floor spec).
    expect(tpWinRateAsAttacker()).toBeLessThan(0.78);
  });
});
