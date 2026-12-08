/**
 * TP-vs-WS matchup identity — plan item 7 hard-lock fix, matrix-layer lever.
 *
 * Diagnosis chain (plan-9d365900c712131b): the WS-TP fixture cell measured
 * 81-92% for WS — a hard-lock inversion of canon ("slow down or you will be
 * scummed" — the canon table warns WS players that even patient play loses
 * to the shell). The void is structural: at attribute parity TP's crippled
 * attack AND riposte both lose to WS's defense in opposed checks, so TP has
 * no damage path regardless of fight length (dose-response: even at 0.35×
 * damage with fights 2× longer and LATE reached in 24% of fights, the cell
 * stayed 80% WS). The matrix cells were 0/0 — the matchup-identity layer
 * said nothing, so raw emergence ruled uncorrected.
 *
 * Matrix dose-response measured TP+2 as the calibrated parity dose
 * (55/49 positional split) vs TP+3 overshooting into reverse hard-lock
 * (35/68). These specs pin (a) the canon direction in the matrix and
 * (b) the cell out of hard-lock territory in integration.
 */
import { describe, it, expect } from 'vitest';
import { getMatchupBonus } from '@/constants/combat/combat/matchup';
import { simulateFight, defaultPlanForWarrior } from '@/engine/simulate';
import { makeComputedWarrior } from '@/test/_fixtures/factories';
import { FightingStyle } from '@/types/shared.types';

const STD = { ST: 15, CN: 15, SZ: 15, WT: 15, WL: 15, SP: 15, DF: 15 };

function wsWinRateVsTp(n = 150): number {
  let wins = 0;
  for (let i = 0; i < n; i++) {
    const wA = makeComputedWarrior(STD, FightingStyle.WallOfSteel, {
      id: 'A' as never,
      name: 'A',
      fame: 0,
      age: 20,
    });
    const wD = makeComputedWarrior(STD, FightingStyle.TotalParry, {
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
      providedRng: 5000 + i,
      deathRateMult: 0,
    });
    if (out.winner === 'A') wins++;
  }
  return wins / n;
}

describe('TP-vs-WS matchup identity (canon: the shell scums the whirl)', () => {
  it('the matrix favors TP over WS — the canon scumming direction', () => {
    expect(getMatchupBonus(FightingStyle.TotalParry, FightingStyle.WallOfSteel)).toBeGreaterThan(
      getMatchupBonus(FightingStyle.WallOfSteel, FightingStyle.TotalParry)
    );
  });

  it('the fixture cell is out of hard-lock territory (WS below 65% as attacker)', () => {
    // Pre-fix measured 81%; calibrated TP+2 dose measures ~55%. The 65%
    // ceiling is a directional floor, not an exact-rate pin — it fails if
    // the edge is removed or the emergence re-inverts.
    expect(wsWinRateVsTp()).toBeLessThan(0.65);
  });
});
