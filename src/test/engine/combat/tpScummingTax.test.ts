/**
 * TP scumming tax — plan item 7, WS-vs-TP structural void fix, lever a'.
 *
 * Diagnosis (plan-9d365900c712131b): TP's canon win condition is outlast →
 * punish, and its fatigue-exploit payoffs (TP_FATIGUE_*) already exist but
 * are DORMANT against patient attackers — WS attacks at temperate OE, so
 * its endurance never drops to the exploit thresholds, the fight ends at
 * minute ~3 (deep OPENING), and TP's late-scaled kit never activates.
 * Canon: "slow down or you will be scummed" — attacking the perfect shell
 * is inherently exhausting even for patient attackers.
 *
 * These specs pin that attacking INTO a Total Parry defender costs the
 * attacker extra endurance (the scumming tax), while defending against TP
 * and attacking non-TP defenders are unaffected.
 */
import { describe, it, expect } from 'vitest';
import { applyEnduranceCosts } from '@/engine/combat/resolution/exchangeHelpers/mechanics/enduranceCosts';
import type { FighterState } from '@/engine/combat/resolution/types';
import { FightingStyle } from '@/types/shared.types';
import type { WeatherType } from '@/types/shared.types';
import type { CombatEvent } from '@/types/combat.types';
import { TP_ATTACKER_ENDURANCE_TAX } from '@/constants/combat';
import { makeFighterState, makeResolutionContext } from '@/test/_fixtures/factories';

function attackerDrainInto(defenderStyle: FightingStyle): number {
  const ctx = makeResolutionContext({
    weather: 'Clear' as WeatherType,
    surfaceMod: { initiativeMod: 0, enduranceMult: 1.0, riposteMod: 0 },
    weaponReqA: { endurancePenalty: 1, attPenalty: 0 },
    weaponReqD: { endurancePenalty: 1, attPenalty: 0 },
  });
  const mk = (style: FightingStyle, label: 'A' | 'D'): FighterState =>
    makeFighterState({
      label,
      style,
      plan: { style, OE: 5, AL: 5 } as never,
      activePlan: { style, OE: 5, AL: 5 } as never,
      endurance: 1000,
      maxEndurance: 1000,
      hp: 100,
    });
  const fA = mk(FightingStyle.WallOfSteel, 'A');
  const fD = mk(defenderStyle, 'D');
  const events: CombatEvent[] = [];
  applyEnduranceCosts({
    events,
    ctx,
    fA,
    fD,
    aGoesFirst: true,
    curAttOE: 5,
    curAttAL: 5,
    curAttWepReq: { endurancePenalty: 1 },
    curDefWepReq: { endurancePenalty: 1 },
    OE_D: 5,
    AL_D: 5,
    OE_A: 5,
    AL_A: 5,
  });
  return 1000 - fA.endurance;
}

describe('TP scumming tax (item 7 — attacking the shell is exhausting)', () => {
  it('attacking a Total Parry defender costs the attacker materially more endurance than attacking a non-TP defender', () => {
    const intoTP = attackerDrainInto(FightingStyle.TotalParry);
    const intoPL = attackerDrainInto(FightingStyle.ParryLunge);
    expect(intoTP).toBeGreaterThan(intoPL);
    // Magnitude is constant-derived, not a vibe: the ratio approximates
    // the tax within integer-rounding slack.
    expect(intoTP / intoPL).toBeGreaterThanOrEqual(TP_ATTACKER_ENDURANCE_TAX - 0.08);
  });

  it('attacking a non-TP defender is untaxed', () => {
    const intoWS = attackerDrainInto(FightingStyle.WallOfSteel);
    const intoPL = attackerDrainInto(FightingStyle.ParryLunge);
    expect(intoWS).toBe(intoPL);
  });
});
