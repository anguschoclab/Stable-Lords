import { describe, it, expect, vi } from 'vitest';
import { computeHitDamage, calculateKillWindow } from '@/engine/combat/mechanics/damageCalc';
import { KILL_WINDOW, KILL_WINDOW_ENDURANCE } from '@/constants/combat';

describe('damageCalc mechanics', () => {
  describe('computeHitDamage', () => {
    it('rolls minimum damage with 0 rng (min class/weapon dice)', () => {
      const rng = vi.fn().mockReturnValue(0.0);
      // st 10 + class5 band {2,5} min 2 + weapon 0 = 12; chest x1.2 -> round(14.4) = 14
      expect(computeHitDamage(rng, { st: 10, damageClass: 5, location: 'chest' })).toBe(14);
    });

    it('rolls maximum damage with ~1 rng (max class/weapon dice)', () => {
      const rng = vi.fn().mockReturnValue(0.999999);
      // st 10 + class5 max 5 = 15; chest x1.2 -> 18
      expect(computeHitDamage(rng, { st: 10, damageClass: 5, location: 'chest' })).toBe(18);
    });

    it('clamps damage to minimum 1 (canon bounce)', () => {
      const rng = vi.fn().mockReturnValue(0.0);
      expect(computeHitDamage(rng, { st: 0, damageClass: 1, location: 'chest' })).toBe(1);
    });

    it('falls back to 1.0 locMult if location missing in LOCATION_DAMAGE_MULT', () => {
      const rng = vi.fn().mockReturnValue(0.0);
      // base 12 at x1.0
      expect(computeHitDamage(rng, { st: 10, damageClass: 5, location: 'unknown' as any })).toBe(12);
    });

    it('applies the head multiplier (x1.5)', () => {
      const minRng = vi.fn().mockReturnValue(0.0);
      // base 12 x1.5 = 18
      expect(computeHitDamage(minRng, { st: 10, damageClass: 5, location: 'head' })).toBe(18);
    });

    it('uses 1.0 multiplier for limb locations', () => {
      const rng = vi.fn().mockReturnValue(0.0);
      expect(computeHitDamage(rng, { st: 10, damageClass: 5, location: 'left arm' })).toBe(12);
      expect(computeHitDamage(rng, { st: 10, damageClass: 5, location: 'right leg' })).toBe(12);
    });

    it('scales the base additively with ST (canon)', () => {
      const rng = vi.fn().mockReturnValue(0.0);
      const weak = computeHitDamage(rng, { st: 5, damageClass: 5, location: 'chest' });
      const strong = computeHitDamage(rng, { st: 20, damageClass: 5, location: 'chest' });
      // (5+2)x1.2=8.4->8 vs (20+2)x1.2=26.4->26
      expect(weak).toBe(8);
      expect(strong).toBe(26);
    });

    it('adds weapon dice on top (armed beats unarmed at max roll)', () => {
      const maxRng = vi.fn().mockReturnValue(0.999999);
      const unarmed = computeHitDamage(maxRng, { st: 10, damageClass: 5, location: 'chest' });
      const armed = computeHitDamage(maxRng, {
        st: 10,
        damageClass: 5,
        weaponId: 'greatsword',
        location: 'chest',
      });
      // greatsword band {2,6} max 6 -> +6 x1.2 = +7.2 -> +7
      expect(armed).toBeGreaterThan(unarmed);
    });
  });

  describe('calculateKillWindow', () => {
    it('returns 0 if momentum < 0', () => {
      expect(
        calculateKillWindow({
          hpRatio: 1.0,
          enduranceRatio: 1.0,
          location: 'chest',
          killDesire: 5,
          phaseLevel: 1,
          attOE: 5,
          attAL: 5,
          matchupBonus: 0,
          decSkill: 10,
          momentum: -1,
          specialtyBonus: 0,
          crowdKillBonus: 0,
        })
      ).toBe(0);
    });

    it('returns 0 if threshold evaluates to < 0', () => {
      expect(
        calculateKillWindow({
          hpRatio: 1.0,
          enduranceRatio: 1.0,
          location: 'left arm',
          killDesire: 0,
          phaseLevel: 0,
          attOE: 5,
          attAL: 5,
          matchupBonus: 0,
          decSkill: 10,
          momentum: 0,
          specialtyBonus: 0,
          crowdKillBonus: 0,
        })
      ).toBe(0);
    });

    it('adds hpRatio modifiers', () => {
      expect(
        calculateKillWindow({
          hpRatio: 0.2,
          enduranceRatio: 1.0,
          location: 'chest',
          killDesire: 5,
          phaseLevel: 0,
          attOE: 5,
          attAL: 5,
          matchupBonus: 0,
          decSkill: 10,
          momentum: 0,
          specialtyBonus: 0,
          crowdKillBonus: 0,
        })
      ).toBeGreaterThan(
        calculateKillWindow({
          hpRatio: 0.4,
          enduranceRatio: 1.0,
          location: 'chest',
          killDesire: 5,
          phaseLevel: 0,
          attOE: 5,
          attAL: 5,
          matchupBonus: 0,
          decSkill: 10,
          momentum: 0,
          specialtyBonus: 0,
          crowdKillBonus: 0,
        })
      );

      expect(
        calculateKillWindow({
          hpRatio: 0.4,
          enduranceRatio: 1.0,
          location: 'chest',
          killDesire: 5,
          phaseLevel: 0,
          attOE: 5,
          attAL: 5,
          matchupBonus: 0,
          decSkill: 10,
          momentum: 0,
          specialtyBonus: 0,
          crowdKillBonus: 0,
        })
      ).toBeGreaterThan(
        calculateKillWindow({
          hpRatio: 0.6,
          enduranceRatio: 1.0,
          location: 'chest',
          killDesire: 5,
          phaseLevel: 0,
          attOE: 5,
          attAL: 5,
          matchupBonus: 0,
          decSkill: 10,
          momentum: 0,
          specialtyBonus: 0,
          crowdKillBonus: 0,
        })
      );
    });

    it('adds enduranceRatio modifiers', () => {
      expect(
        calculateKillWindow({
          hpRatio: 1.0,
          enduranceRatio: 0.1,
          location: 'chest',
          killDesire: 5,
          phaseLevel: 0,
          attOE: 5,
          attAL: 5,
          matchupBonus: 0,
          decSkill: 10,
          momentum: 0,
          specialtyBonus: 0,
          crowdKillBonus: 0,
        })
      ).toBeGreaterThan(
        calculateKillWindow({
          hpRatio: 1.0,
          enduranceRatio: KILL_WINDOW_ENDURANCE - 0.01,
          location: 'chest',
          killDesire: 5,
          phaseLevel: 0,
          attOE: 5,
          attAL: 5,
          matchupBonus: 0,
          decSkill: 10,
          momentum: 0,
          specialtyBonus: 0,
          crowdKillBonus: 0,
        })
      );

      expect(
        calculateKillWindow({
          hpRatio: 1.0,
          enduranceRatio: KILL_WINDOW_ENDURANCE - 0.01,
          location: 'chest',
          killDesire: 5,
          phaseLevel: 0,
          attOE: 5,
          attAL: 5,
          matchupBonus: 0,
          decSkill: 10,
          momentum: 0,
          specialtyBonus: 0,
          crowdKillBonus: 0,
        })
      ).toBeGreaterThan(
        calculateKillWindow({
          hpRatio: 1.0,
          enduranceRatio: 0.5,
          location: 'chest',
          killDesire: 5,
          phaseLevel: 0,
          attOE: 5,
          attAL: 5,
          matchupBonus: 0,
          decSkill: 10,
          momentum: 0,
          specialtyBonus: 0,
          crowdKillBonus: 0,
        })
      );
    });

    it('incorporates various bonuses (killDesire, momentum, specialtyBonus)', () => {
      expect(
        calculateKillWindow({
          hpRatio: 1.0,
          enduranceRatio: 1.0,
          location: 'left arm',
          killDesire: 5,
          phaseLevel: 0,
          attOE: 5,
          attAL: 5,
          matchupBonus: 0,
          decSkill: 10,
          momentum: 2,
          specialtyBonus: 0,
          crowdKillBonus: 0,
        })
      ).toBeCloseTo(0.004, 5);

      expect(
        calculateKillWindow({
          hpRatio: 1.0,
          enduranceRatio: 1.0,
          location: 'left arm',
          killDesire: 5,
          phaseLevel: 0,
          attOE: 5,
          attAL: 5,
          matchupBonus: 0,
          decSkill: 10,
          momentum: 3,
          specialtyBonus: 0,
          crowdKillBonus: 0,
        })
      ).toBeCloseTo(0.0075, 5);
    });

    it('incorporates attOE, attAL, matchupBonus, decSkill, phaseLevel', () => {
      expect(
        calculateKillWindow({
          hpRatio: 1.0,
          enduranceRatio: 1.0,
          location: 'left arm',
          killDesire: 5,
          phaseLevel: 0,
          attOE: 10,
          attAL: 5,
          matchupBonus: 0,
          decSkill: 10,
          momentum: 0,
          specialtyBonus: 0,
          crowdKillBonus: 0,
        })
      ).toBeCloseTo(0.00125, 5);

      expect(
        calculateKillWindow({
          hpRatio: 1.0,
          enduranceRatio: 1.0,
          location: 'left arm',
          killDesire: 5,
          phaseLevel: 0,
          attOE: 5,
          attAL: 5,
          matchupBonus: 5,
          decSkill: 10,
          momentum: 0,
          specialtyBonus: 0,
          crowdKillBonus: 0,
        })
      ).toBeCloseTo(0.005, 5);
    });

    it('falls back to 1.0 locMult if location missing in LOCATION_KILL_MULT', () => {
      expect(
        calculateKillWindow({
          hpRatio: 1.0,
          enduranceRatio: 1.0,
          location: 'unknown' as any,
          killDesire: 5,
          phaseLevel: 0,
          attOE: 5,
          attAL: 5,
          matchupBonus: 0,
          decSkill: 10,
          momentum: 0,
          specialtyBonus: 0,
          crowdKillBonus: 0,
        })
      ).toBe(0.024);
    });

    it('leaves a clean head shot below the cap so situational modifiers register', () => {
      // 0.024 * 6.0 = 0.144 — under the 0.18 cap
      const win = calculateKillWindow({
        hpRatio: 1.0,
        enduranceRatio: 1.0,
        location: 'head',
        killDesire: 5,
        phaseLevel: 0,
        attOE: 5,
        attAL: 5,
        matchupBonus: 0,
        decSkill: 10,
        momentum: 0,
        specialtyBonus: 0,
        crowdKillBonus: 0,
      });
      expect(win).toBeCloseTo(0.144, 5);
      expect(win).toBeLessThan(KILL_WINDOW.CAP);
    });

    it('raises the head-shot threshold for an exhausted, critically hurt defender', () => {
      const fresh = calculateKillWindow({
        hpRatio: 1.0,
        enduranceRatio: 1.0,
        location: 'head',
        killDesire: 5,
        phaseLevel: 0,
        attOE: 5,
        attAL: 5,
        matchupBonus: 0,
        decSkill: 10,
        momentum: 0,
        specialtyBonus: 0,
        crowdKillBonus: 0,
      });
      const spent = calculateKillWindow({
        hpRatio: 0.2,
        enduranceRatio: 0.1,
        location: 'head',
        killDesire: 5,
        phaseLevel: 0,
        attOE: 5,
        attAL: 5,
        matchupBonus: 0,
        decSkill: 10,
        momentum: 0,
        specialtyBonus: 0,
        crowdKillBonus: 0,
      });
      expect(spent).toBeGreaterThan(fresh);
    });

    it('raises the head-shot threshold with kill desire', () => {
      const low = calculateKillWindow({
        hpRatio: 1.0,
        enduranceRatio: 1.0,
        location: 'head',
        killDesire: 1,
        phaseLevel: 0,
        attOE: 5,
        attAL: 5,
        matchupBonus: 0,
        decSkill: 10,
        momentum: 0,
        specialtyBonus: 0,
        crowdKillBonus: 0,
      });
      const high = calculateKillWindow({
        hpRatio: 1.0,
        enduranceRatio: 1.0,
        location: 'head',
        killDesire: 10,
        phaseLevel: 0,
        attOE: 5,
        attAL: 5,
        matchupBonus: 0,
        decSkill: 10,
        momentum: 0,
        specialtyBonus: 0,
        crowdKillBonus: 0,
      });
      expect(high).toBeGreaterThan(low);
    });

    it('applies modifiers and boundary thresholds correctly', () => {
      const win = calculateKillWindow({
        hpRatio: 0.2,
        enduranceRatio: 0.1,
        location: 'head',
        killDesire: 10,
        phaseLevel: 2,
        attOE: 10,
        attAL: 10,
        matchupBonus: 2,
        decSkill: 15,
        momentum: 3,
      });
      expect(win).toBe(KILL_WINDOW.CAP);
    });

    it('calculates properly for lower boundary cases without hitting max clamp', () => {
      const win = calculateKillWindow({
        hpRatio: 0.8,
        enduranceRatio: 0.8,
        location: 'left arm',
        killDesire: 5,
        phaseLevel: 1,
        attOE: 5,
        attAL: 5,
        matchupBonus: 0,
        decSkill: 10,
        momentum: 0,
      });
      expect(win).toBeCloseTo(0.0015, 4);
    });

    it('applies specialty and crowd kill bonuses', () => {
      const win = calculateKillWindow({
        hpRatio: 0.8,
        enduranceRatio: 0.8,
        location: 'left arm',
        killDesire: 5,
        phaseLevel: 1,
        attOE: 5,
        attAL: 5,
        matchupBonus: 0,
        decSkill: 10,
        momentum: 0,
        specialtyBonus: 0.01,
        crowdKillBonus: 0.01,
      });
      expect(win).toBeCloseTo(0.0215, 4);
    });

    it('handles negative thresholds by clamping to 0', () => {
      const win = calculateKillWindow({
        hpRatio: 0.8,
        enduranceRatio: 0.8,
        location: 'left arm',
        killDesire: 1,
        phaseLevel: 0,
        attOE: 1,
        attAL: 1,
        matchupBonus: 0,
        decSkill: 10,
        momentum: 0,
      });
      expect(win).toBe(0);
    });
  });

  // ─── Phase 4: Edge cases & boundary tests ────────────────────────────────────

  describe('computeHitDamage edge cases', () => {
    it('rolls class 1 (Little) at the narrow band', () => {
      const rng = vi.fn().mockReturnValue(0.0);
      // st 10 + class1 band {0,1} min 0 = 10; chest x1.2 = 12
      expect(computeHitDamage(rng, { st: 10, damageClass: 1, location: 'chest' })).toBe(12);
    });

    it('computes damage correctly for abdomen location (mult = 1.1)', () => {
      const rng = vi.fn().mockReturnValue(0.0);
      // base 12 x1.1 = 13.2 -> 13
      expect(computeHitDamage(rng, { st: 10, damageClass: 5, location: 'abdomen' })).toBe(13);
    });

    it('computes damage correctly for all 7 HitLocation values', () => {
      const rng = vi.fn().mockReturnValue(0.0);
      // base = st 10 + class5 min 2 = 12, scaled by locMult
      expect(computeHitDamage(rng, { st: 10, damageClass: 5, location: 'head' })).toBe(18); // 1.5
      expect(computeHitDamage(rng, { st: 10, damageClass: 5, location: 'chest' })).toBe(14); // 1.2
      expect(computeHitDamage(rng, { st: 10, damageClass: 5, location: 'abdomen' })).toBe(13); // 1.1
      expect(computeHitDamage(rng, { st: 10, damageClass: 5, location: 'right arm' })).toBe(12); // 1.0
      expect(computeHitDamage(rng, { st: 10, damageClass: 5, location: 'left arm' })).toBe(12); // 1.0
      expect(computeHitDamage(rng, { st: 10, damageClass: 5, location: 'right leg' })).toBe(12); // 1.0
      expect(computeHitDamage(rng, { st: 10, damageClass: 5, location: 'left leg' })).toBe(12); // 1.0
    });

    it('converts over-cap class excess (canon max 9) to flat damage', () => {
      const rng = vi.fn().mockReturnValue(0.0);
      // class 50 -> band 9 min 4, flat excess 50-9=41: (10+4+41)x1.2 = 66
      expect(computeHitDamage(rng, { st: 10, damageClass: 50, location: 'chest' })).toBe(66);
    });

    it('carries fractional class as flat damage', () => {
      const rng = vi.fn().mockReturnValue(0.0);
      // class 4.5 -> band 4 min 1, flat 0.5: (10+1+0.5)x1.2 = 13.8 -> 14
      expect(computeHitDamage(rng, { st: 10, damageClass: 4.5, location: 'chest' })).toBe(14);
    });

    it('widens spread as damage class rises (canon ± variance)', () => {
      const spread = (damageClass: number) =>
        computeHitDamage(vi.fn().mockReturnValue(0.999999), { st: 12, damageClass, location: 'chest' }) -
        computeHitDamage(vi.fn().mockReturnValue(0.0), { st: 12, damageClass, location: 'chest' });
      expect(spread(8)).toBeGreaterThan(spread(1));
    });
  });

  describe('calculateKillWindow edge cases', () => {
    it('does not add momentum tier bonus when momentum = 0', () => {
      const base = calculateKillWindow({
        hpRatio: 1.0,
        enduranceRatio: 1.0,
        location: 'chest',
        killDesire: 5,
        phaseLevel: 0,
        attOE: 5,
        attAL: 5,
        matchupBonus: 0,
        decSkill: 10,
        momentum: 0,
        specialtyBonus: 0,
        crowdKillBonus: 0,
      });
      // momentum = 0: no tier bonus, threshold = 0.012 * 3.5 = 0.0012
      expect(base).toBeCloseTo(0.084, 5);
    });

    it('does not add momentum tier bonus when momentum = 1 (below tier 2)', () => {
      const win = calculateKillWindow({
        hpRatio: 1.0,
        enduranceRatio: 1.0,
        location: 'chest',
        killDesire: 5,
        phaseLevel: 0,
        attOE: 5,
        attAL: 5,
        matchupBonus: 0,
        decSkill: 10,
        momentum: 1,
        specialtyBonus: 0,
        crowdKillBonus: 0,
      });
      // momentum = 1: no tier bonus (tier 2 starts at momentum >= 2)
      expect(win).toBeCloseTo(0.084, 5);
    });

    it('adds tier 2 bonus when momentum = 2', () => {
      const win = calculateKillWindow({
        hpRatio: 1.0,
        enduranceRatio: 1.0,
        location: 'chest',
        killDesire: 5,
        phaseLevel: 0,
        attOE: 5,
        attAL: 5,
        matchupBonus: 0,
        decSkill: 10,
        momentum: 2,
        specialtyBonus: 0,
        crowdKillBonus: 0,
      });
      // momentum = 2: +0.004 → 0.0012 + 0.004 = 0.0052
      expect(win).toBeCloseTo(0.088, 5);
    });

    it('adds tier 3 bonus when momentum = 3', () => {
      const win = calculateKillWindow({
        hpRatio: 1.0,
        enduranceRatio: 1.0,
        location: 'chest',
        killDesire: 5,
        phaseLevel: 0,
        attOE: 5,
        attAL: 5,
        matchupBonus: 0,
        decSkill: 10,
        momentum: 3,
        specialtyBonus: 0,
        crowdKillBonus: 0,
      });
      // momentum = 3: +0.0075 → (0.012*3.5) + 0.0075 = 0.0495
      expect(win).toBeCloseTo(0.0915, 5);
    });

    it('tests hpRatio at exact 0.3 boundary (not < 0.3, falls to < 0.5 tier)', () => {
      const win = calculateKillWindow({
        hpRatio: 0.3,
        enduranceRatio: 1.0,
        location: 'chest',
        killDesire: 5,
        phaseLevel: 0,
        attOE: 5,
        attAL: 5,
        matchupBonus: 0,
        decSkill: 10,
        momentum: 0,
        specialtyBonus: 0,
        crowdKillBonus: 0,
      });
      // hpRatio = 0.3: not < 0.3, but < 0.5 → +0.001
      // threshold = (0.012 + 0.001) * 3.5 = 0.0013
      expect(win).toBeCloseTo(0.0875, 5);
    });

    it('tests hpRatio at exact 0.5 boundary (not < 0.5, no hp bonus)', () => {
      const win = calculateKillWindow({
        hpRatio: 0.5,
        enduranceRatio: 1.0,
        location: 'chest',
        killDesire: 5,
        phaseLevel: 0,
        attOE: 5,
        attAL: 5,
        matchupBonus: 0,
        decSkill: 10,
        momentum: 0,
        specialtyBonus: 0,
        crowdKillBonus: 0,
      });
      // hpRatio = 0.5: not < 0.3, not < 0.5 → no hp bonus
      // threshold = 0.012 * 3.5 = 0.0012
      expect(win).toBeCloseTo(0.084, 5);
    });

    it('tests enduranceRatio at exact 0.2 boundary (not < 0.2, falls to < KILL_WINDOW_ENDURANCE tier)', () => {
      const win = calculateKillWindow({
        hpRatio: 1.0,
        enduranceRatio: 0.2,
        location: 'chest',
        killDesire: 5,
        phaseLevel: 0,
        attOE: 5,
        attAL: 5,
        matchupBonus: 0,
        decSkill: 10,
        momentum: 0,
        specialtyBonus: 0,
        crowdKillBonus: 0,
      });
      // enduranceRatio = 0.2: not < 0.2, but < 0.4 (KILL_WINDOW_ENDURANCE) → +0.006
      // threshold = (0.012 + 0.006) * 3.5 = 0.0018
      expect(win).toBeCloseTo(0.105, 5);
    });

    it('tests enduranceRatio at exact KILL_WINDOW_ENDURANCE (0.4) boundary', () => {
      const win = calculateKillWindow({
        hpRatio: 1.0,
        enduranceRatio: 0.4,
        location: 'chest',
        killDesire: 5,
        phaseLevel: 0,
        attOE: 5,
        attAL: 5,
        matchupBonus: 0,
        decSkill: 10,
        momentum: 0,
        specialtyBonus: 0,
        crowdKillBonus: 0,
      });
      // enduranceRatio = 0.4: not < 0.2, not < 0.4, but < 0.6 → +0.001
      // threshold = (0.012 + 0.001) * 3.5 = 0.0013
      expect(win).toBeCloseTo(0.0875, 5);
    });

    it('tests enduranceRatio at exact 0.6 boundary (not < 0.6, no endurance bonus)', () => {
      const win = calculateKillWindow({
        hpRatio: 1.0,
        enduranceRatio: 0.6,
        location: 'chest',
        killDesire: 5,
        phaseLevel: 0,
        attOE: 5,
        attAL: 5,
        matchupBonus: 0,
        decSkill: 10,
        momentum: 0,
        specialtyBonus: 0,
        crowdKillBonus: 0,
      });
      // enduranceRatio = 0.6: no endurance bonus
      // threshold = 0.012 * 3.5 = 0.0012
      expect(win).toBeCloseTo(0.084, 5);
    });

    it('applies chest kill multiplier (3.5)', () => {
      const win = calculateKillWindow({
        hpRatio: 1.0,
        enduranceRatio: 1.0,
        location: 'chest',
        killDesire: 5,
        phaseLevel: 0,
        attOE: 5,
        attAL: 5,
        matchupBonus: 0,
        decSkill: 10,
        momentum: 0,
        specialtyBonus: 0,
        crowdKillBonus: 0,
      });
      // threshold = 0.012 * 3.5 = 0.042 (below the 0.12 cap)
      expect(win).toBeCloseTo(0.084, 5);
    });

    it('applies abdomen kill multiplier (3.5)', () => {
      const win = calculateKillWindow({
        hpRatio: 1.0,
        enduranceRatio: 1.0,
        location: 'abdomen',
        killDesire: 5,
        phaseLevel: 0,
        attOE: 5,
        attAL: 5,
        matchupBonus: 0,
        decSkill: 10,
        momentum: 0,
        specialtyBonus: 0,
        crowdKillBonus: 0,
      });
      // threshold = 0.012 * 3.5 = 0.042 (below the 0.12 cap)
      expect(win).toBeCloseTo(0.084, 5);
    });

    it('applies crowdKillBonus in isolation', () => {
      const base = calculateKillWindow({
        hpRatio: 1.0,
        enduranceRatio: 1.0,
        location: 'chest',
        killDesire: 5,
        phaseLevel: 0,
        attOE: 5,
        attAL: 5,
        matchupBonus: 0,
        decSkill: 10,
        momentum: 0,
        specialtyBonus: 0,
        crowdKillBonus: 0,
      });
      const withCrowd = calculateKillWindow({
        hpRatio: 1.0,
        enduranceRatio: 1.0,
        location: 'chest',
        killDesire: 5,
        phaseLevel: 0,
        attOE: 5,
        attAL: 5,
        matchupBonus: 0,
        decSkill: 10,
        momentum: 0,
        specialtyBonus: 0,
        crowdKillBonus: 0.005,
      });
      expect(withCrowd - base).toBeCloseTo(0.0049999999999999975, 5);
    });
  });
});

describe('Damage Calculation', () => {
  describe('computeHitDamage', () => {
    it('calculates damage from ST + class dice + location', () => {
      const rng = vi.fn().mockReturnValue(0.5);
      // st 10 + class5 band {2,5} roll 2+floor(0.5*4)=4 -> base 14, chest x1.2 = 16.8 -> 17
      expect(computeHitDamage(rng, { st: 10, damageClass: 5, location: 'chest' })).toBe(17);
    });

    it('rolls the top of the class band at max rng', () => {
      const rng = vi.fn().mockReturnValue(0.999999);
      // st 5 + class5 max 5 = 10, head x1.5 = 15
      expect(computeHitDamage(rng, { st: 5, damageClass: 5, location: 'head' })).toBe(15);
    });

    it('applies min dice and the 1.0 limb multiplier', () => {
      const rng = vi.fn().mockReturnValue(0.0);
      // st 5 + class5 min 2 = 7, arm x1.0 = 7
      expect(computeHitDamage(rng, { st: 5, damageClass: 5, location: 'right arm' })).toBe(7);
    });

    it('floors at 1 damage (canon bounce)', () => {
      const rng = vi.fn().mockReturnValue(0.0);
      expect(computeHitDamage(rng, { st: 0, damageClass: -10, location: 'chest' })).toBe(1);
    });
  });

  describe('calculateKillWindow', () => {
    it('returns 0 if momentum is negative', () => {
      expect(
        calculateKillWindow({
          hpRatio: 1,
          enduranceRatio: 1,
          location: 'chest',
          killDesire: 5,
          phaseLevel: 1,
          attOE: 5,
          attAL: 5,
          matchupBonus: 0,
          decSkill: 10,
          momentum: -1,
        })
      ).toBe(0);
    });

    it('calculates threshold correctly with various modifiers', () => {
      // Base: 0.012
      // hpRatio: 0.2 < 0.3 -> +0.008
      // endRatio: 0.5 < 0.6 -> +0.001
      // locMult (head): 6.0
      // current threshold: (0.012 + 0.008 + 0.001) * 6.0 = 0.021 * 6.0 = 0.126
      // attOE + attAL = 15 - 10 = 5 * 0.00025 = 0.00125
      // matchupBonus = 2 * 0.001 = 0.002
      // killDesire = 8 - 5 = 3 * 0.003 = 0.009
      // decSkill = 15 - 10 = 5 * 0.0003 = 0.0015
      // phaseLevel = 2 * 0.0015 = 0.003
      // momentum = 2 -> +0.004
      // specialtyBonus = 0.005
      // crowdKillBonus = 0.001
      // Expected pre-clamp: 0.126 + 0.00125 + 0.002 + 0.009 + 0.0015 + 0.003 + 0.004 + 0.005 + 0.001 = 0.15275
      // Clamped to the cap
      expect(
        calculateKillWindow({
          hpRatio: 0.2,
          enduranceRatio: 0.5,
          location: 'head',
          killDesire: 8,
          phaseLevel: 2,
          attOE: 8,
          attAL: 7,
          matchupBonus: 2,
          decSkill: 15,
          momentum: 2,
          specialtyBonus: 0.005,
          crowdKillBonus: 0.001,
        })
      ).toBe(KILL_WINDOW.CAP);
    });

    it('handles mid hpRatio and low endurance ratio correctly', () => {
      // Base: 0.012
      // hpRatio: 0.4 < 0.5 -> +0.001
      // endRatio: 0.1 < 0.2 -> +0.012
      // locMult (chest): 3.5
      // current threshold: (0.012 + 0.001 + 0.012) * 3.5 = 0.025 * 3.5 = 0.0875
      // The rest are default -> 0 additions; below the cap.
      expect(
        calculateKillWindow({
          hpRatio: 0.4,
          enduranceRatio: 0.1,
          location: 'chest',
          killDesire: 5,
          phaseLevel: 0,
          attOE: 5,
          attAL: 5,
          matchupBonus: 0,
          decSkill: 10,
          momentum: 0,
          specialtyBonus: 0,
          crowdKillBonus: 0,
        })
      ).toBeCloseTo(0.1295, 5);
    });

    it('handles KILL_WINDOW_ENDURANCE correctly', () => {
      // Base: 0.012
      // hpRatio: 1.0 -> 0
      // endRatio: 0.25 (assuming < KILL_WINDOW_ENDURANCE) -> +0.006
      // locMult (chest): 3.5
      // threshold: (0.024 + 0.006) * 3.5 = 0.105 (below the cap)
      expect(
        calculateKillWindow({
          hpRatio: 1.0,
          enduranceRatio: 0.25,
          location: 'chest',
          killDesire: 5,
          phaseLevel: 0,
          attOE: 5,
          attAL: 5,
          matchupBonus: 0,
          decSkill: 10,
          momentum: 0,
          specialtyBonus: 0,
          crowdKillBonus: 0,
        })
      ).toBeCloseTo(0.105, 5);
    });

    it('handles momentum >= 3 correctly', () => {
      // Base: 0.012
      // locMult (right arm): 0.1
      // threshold: 0.012 * 3.5 = 0.0012
      // momentum: 3 -> +0.0075
      // total = 0.0087
      expect(
        calculateKillWindow({
          hpRatio: 1.0,
          enduranceRatio: 1.0,
          location: 'chest',
          killDesire: 5,
          phaseLevel: 0,
          attOE: 5,
          attAL: 5,
          matchupBonus: 0,
          decSkill: 10,
          momentum: 3,
          specialtyBonus: 0,
          crowdKillBonus: 0,
        })
      ).toBeCloseTo(0.0915, 4);
    });

    it('clamps minimum threshold to 0', () => {
      // negative bonuses to push below 0
      expect(
        calculateKillWindow({
          hpRatio: 1.0,
          enduranceRatio: 1.0,
          location: 'chest',
          killDesire: 0,
          phaseLevel: 0,
          attOE: 0,
          attAL: 0,
          matchupBonus: -75,
          decSkill: 0,
          momentum: 0,
          specialtyBonus: 0,
          crowdKillBonus: 0,
        })
      ).toBe(0);
    });
  });
});
