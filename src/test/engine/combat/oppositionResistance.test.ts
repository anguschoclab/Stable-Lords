/**
 * PR opposition resistance — plan item 7 remainder, trigger-death fix.
 *
 * Diagnosis (plan-9d365900c712131b): PR's parry→riposte chain is suppressed
 * to a 5-12% trigger rate in its hard-lock cells because the opposed check
 * (attacker.ATT × OPPOSE_SKILL_COEFF) is style-blind — deliberate anti-shell
 * work, but it also disarms mid-PAR counter-styles whose entire identity is
 * the trigger. Canon: the ripper's craft IS reading attacks — a master
 * attacker does not neutralize the riposte answer. Three of the six
 * remaining over-80 fixture cells share PR as victim (BA/SL/WS).
 *
 * The mechanic: PR's passive carries `oppResist` — a multiplier shrinking
 * the opposition penalty IT faces when defending. Shell styles (TP/WS/BA
 * targets of the original anti-saturation work) keep full opposition; only
 * the counter-puncher reads attacks through it. These specs pin that the
 * resistance applies to PR's parry checks and is absent for other styles.
 */
import { describe, it, expect } from 'vitest';
import { performDefenseCheck } from '@/engine/combat/resolution/exchangeHelpers/checks/defenseCheck';
import type { FighterState } from '@/engine/combat/resolution/types';

const mods = { defBonus: 0, parBonus: 0, parryBypass: 0, defPenalty: 0 };
const antiSyn = { defMult: 1 };

function parryTargetRate(passive: object, attATT: number, trials = 4000): number {
  // Measure the empirical parry rate: d20 success frequency at fixed seeds.
  let hits = 0;
  for (let i = 0; i < trials; i++) {
    let idx = 0;
    const rng = () => ((i * 2654435761 + idx++ * 40503) % 100000) / 100000;
    const def = {
      skills: { DEF: 10, PAR: 10 },
      legHits: 0,
      armHits: 0,
      committed: false,
    } as FighterState;
    const attacker = { skills: { ATT: attATT } } as FighterState;
    const r = performDefenseCheck({
      rng,
      def,
      curDefOE: 5,
      matchup: 0,
      fat: 0,
      curDefMods: mods as never,
      curPassD: { defBonus: 0, parBonus: 0, ...passive } as never,
      curBiasDef: 0,
      overDef: 0,
      isDodge: false,
      curAntiSynDef: antiSyn as never,
      curOffMods: mods as never,
      ctx: undefined,
      attacker,
    });
    if (r.success) hits++;
  }
  return hits / trials;
}

describe('opposition resistance (PR reads attacks through the opposed check)', () => {
  it('full opposition applies when no resistance is present (baseline)', () => {
    // PAR 10, GLOBAL_PAR_PENALTY −2.5, opposition −12×0.25=−3 → target ≈ 4.5
    // → rate ≈ 20-25%. This pins the pre-mechanic baseline shape.
    const rate = parryTargetRate({}, 12);
    expect(rate).toBeLessThan(0.35);
  });

  it('oppResist 0.5 halves the opposition penalty — the trigger revives', () => {
    const resisted = parryTargetRate({ oppResist: 0.5 }, 12);
    const baseline = parryTargetRate({}, 12);
    // Halving −3 opposition to −1.5 lifts the target by 1.5 → ~7.5pp rate.
    expect(resisted).toBeGreaterThan(baseline + 0.05);
  });

  it('oppResist 1.0 fully ignores opposition — the ceiling of the mechanic', () => {
    const immune = parryTargetRate({ oppResist: 1.0 }, 12);
    const resisted = parryTargetRate({ oppResist: 0.5 }, 12);
    expect(immune).toBeGreaterThan(resisted);
  });

  it('resistance does not affect the dodge branch — it is a parry-craft identity', () => {
    // The ripper reads attacks into the parry line; dodging is a different
    // craft. oppResist must not leak into dodge checks.
    let idx = 0;
    const rng = () => ((idx++ * 40503) % 100000) / 100000;
    const def = {
      skills: { DEF: 10, PAR: 10 },
      legHits: 0,
      armHits: 0,
      committed: false,
    } as FighterState;
    const attacker = { skills: { ATT: 12 } } as FighterState;
    const dodge = (passive: object) => {
      idx = 0;
      return performDefenseCheck({
        rng,
        def,
        curDefOE: 5,
        matchup: 0,
        fat: 0,
        curDefMods: mods as never,
        curPassD: { defBonus: 0, parBonus: 0, ...passive } as never,
        curBiasDef: 0,
        overDef: 0,
        isDodge: true,
        curAntiSynDef: antiSyn as never,
        curOffMods: mods as never,
        ctx: undefined,
        attacker,
      }).success;
    };
    // Same seed sequence: if oppResist leaked into dodge, results could diverge.
    expect(dodge({ oppResist: 1.0 })).toBe(dodge({}));
  });
});
