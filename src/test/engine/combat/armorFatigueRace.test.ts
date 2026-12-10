/**
 * Canon fatigue race — plate must lose the endurance war it fights.
 *
 * Measured world defect (V22-D3 campaign, duopoly hunt): in 240 sampled
 * world-population fights ZERO fighters of ANY style hit even the moderate
 * fatigue threshold. The fatigue counter-dynamic — the canon scum-breaker
 * economy (ST "out-endures the shell") — is dead arithmetic: worn-mass
 * drain (~1.1/exchange for full plate) is almost exactly cancelled by the
 * low-activity recovery tick (+1/exchange) that a turtling shell collects
 * every beat. Net drain for a resting plate scum ≈ 0.1/exchange against a
 * ~49-point pool — moderate fatigue would arrive around exchange 500.
 *
 * The canon shape: heavy armor exhausts even a stationary defender (Assur,
 * "Parry and Carry" — the endurance drain is the real cost of armor). These
 * specs pin the net-rate arithmetic at the applyEnduranceCosts hook: a
 * plate-clad turtle must net-LOSE endurance across quiet beats while a
 * leather-clad fighter nets positive (recovery wins).
 */
import { describe, it, expect } from 'vitest';
import { applyEnduranceCosts } from '@/engine/combat/resolution/exchangeHelpers/mechanics/enduranceCosts';
import { FightingStyle } from '@/types/shared.types';
import { makeFighterState, makeResolutionContext } from '@/test/_fixtures/factories';

interface BeatSpec {
  armorId?: string;
  helmId?: string;
  shieldId?: string;
}

/** Run one quiet defending beat (low OE/AL — the turtle posture) and return
 * the net endurance change for the DEFENDER: costs and recovery both. */
function quietDefendingBeat(spec: BeatSpec): { start: number; end: number } {
  const plate = makeFighterState({
    style: FightingStyle.TotalParry,
    endurance: 200,
    maxEndurance: 200,
    armorId: spec.armorId ?? 'none_armor',
    helmId: spec.helmId ?? null,
    shieldId: spec.shieldId ?? null,
  } as any);
  const opp = makeFighterState({
    style: FightingStyle.StrikingAttack,
    endurance: 200,
    maxEndurance: 200,
  } as any);
  // Plate fighter defends: run with the attacker being the opponent.
  const start = plate.endurance;
  const ctx = makeResolutionContext();
  applyEnduranceCosts({
    events: [],
    ctx,
    fA: opp,
    fD: plate,
    aGoesFirst: true, // opp attacks, plate defends
    curAttOE: 6,
    curAttAL: 4,
    curAttWepReq: { endurancePenalty: 1 },
    curDefWepReq: { endurancePenalty: 1 },
    OE_D: 2,
    AL_D: 2,
    OE_A: 6,
    AL_A: 4,
  } as any);
  // applyEnduranceRecovery runs inside the same hook — the net is the truth.
  return { start, end: plate.endurance };
}

describe('canon fatigue race — armor mass vs the breath-catching turtle', () => {
  it('a leather-clad turtle net-recovers or breaks even on a quiet beat', () => {
    // ALE weight 2 + no helm/shield — mobile fighters can catch their breath.
    const { start, end } = quietDefendingBeat({ armorId: 'ALE' });
    expect(end).toBeGreaterThanOrEqual(start - 1);
  });

  it('a plate-clad turtle net-drains on a quiet beat — the canon counterbalance', () => {
    // APA 14 + full helm 4 + large shield ≈ 22 mass. Recovery (+1) must NOT
    // cancel the worn-mass drain — the turtle must lose ground.
    const { start, end } = quietDefendingBeat({
      armorId: 'APA',
      helmId: 'full_helm',
      shieldId: 'large_shield',
    });
    expect(start - end).toBeGreaterThanOrEqual(2);
  });

  it('plate drain beats leather drain across the same posture', () => {
    const plate = quietDefendingBeat({ armorId: 'APA', helmId: 'full_helm', shieldId: 'large_shield' });
    const leather = quietDefendingBeat({ armorId: 'ALE' });
    expect(plate.start - plate.end).toBeGreaterThan(leather.start - leather.end);
  });
});
