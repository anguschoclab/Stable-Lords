/**
 * Skill diminishing returns — the structural duopoly lever.
 *
 * Measured world reality (style-probe on the post-tuning snapshot): TP fields
 * ePAR 26.3 — seven points above the d20 clamp ceiling (19). The parry check
 * saturates at 95% regardless of modifiers, which makes every counter-mechanic
 * mathematically inert: guard-break −5 → 21.3 (still capped), AB bypass −4 →
 * 22.3 (still capped). Meanwhile the fixture ceiling is 17 (WS INI) — the
 * excess exists only in the developed world population, and only defensive
 * styles exploit it because they're the ones that survive to accumulate.
 *
 * Design: piecewise diminishing returns on effective combat skills — full
 * rate to the knee (17, above the fixture ceiling so the certification
 * surface stays byte-identical), strongly diminished beyond. Deep shells
 * compress into the range where the debuff mechanics already in the engine
 * (guard break, parry bypass) can reach them; mid-tier warriors are nearly
 * untouched.
 */
import { describe, it, expect } from 'vitest';
import { applySkillDiminishingReturns } from '@/engine/bout/fighterState';
import { SKILL_DR_KNEE, SKILL_DR_RATE } from '@/constants/combat';

describe('applySkillDiminishingReturns', () => {
  it('is the identity at and below the knee', () => {
    expect(applySkillDiminishingReturns(10)).toBe(10);
    expect(applySkillDiminishingReturns(SKILL_DR_KNEE)).toBe(SKILL_DR_KNEE);
    // Fixture ceiling is 17 — the certification surface must be untouched.
    expect(applySkillDiminishingReturns(17)).toBe(17);
  });

  it('diminishes beyond the knee at the configured rate', () => {
    const at20 = applySkillDiminishingReturns(20);
    expect(at20).toBeCloseTo(SKILL_DR_KNEE + (20 - SKILL_DR_KNEE) * SKILL_DR_RATE, 5);
  });

  it('compresses the measured deep-shell profile below the saturation ceiling', () => {
    // TP ePAR 26.3 measured in the world — after compression it must sit
    // below 19 so the d20 check no longer saturates and debuffs can bite.
    const compressed = applySkillDiminishingReturns(26.3);
    expect(compressed).toBeLessThan(19);
    // ...but the shell stays formidable — compression, not erasure.
    expect(compressed).toBeGreaterThan(15);
  });

  it('is monotonic — more raw skill never means less effective skill', () => {
    let prev = -Infinity;
    for (let raw = 1; raw <= 30; raw += 0.5) {
      const eff = applySkillDiminishingReturns(raw);
      expect(eff).toBeGreaterThanOrEqual(prev);
      prev = eff;
    }
  });
});
