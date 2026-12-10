import { describe, it, expect, vi } from 'vitest';
import {
  protectCovers,
  rollHitLocation,
  applyProtectMod,
  computeHitDamage,
  applyFlatMitigation,
  HIT_LOCATIONS,
} from '@/engine/combat/mechanics/combatDamage';
import * as combatDamage from '@/engine/combat/mechanics/combatDamage';

describe('combatDamage engine', () => {
  describe('protectCovers', () => {
    it('returns empty array for no protection', () => {
      expect(protectCovers()).toEqual([]);
      expect(protectCovers('none_armor')).toEqual([]);
    });

    it('returns chest and abdomen for body armor', () => {
      const bodyArmors = ['APL', 'ACM', 'APM'];
      bodyArmors.forEach((armor) => {
        expect(protectCovers(armor)).toEqual(['chest', 'abdomen']);
      });
    });

    it('returns head for head protection', () => {
      const headArmors = ['leather_cap', 'steel_cap', 'helm', 'full_helm'];
      headArmors.forEach((armor) => {
        expect(protectCovers(armor)).toEqual(['head']);
      });
    });

    it('returns empty array for unknown protection', () => {
      expect(protectCovers('unknown')).toEqual([]);
    });
  });

  describe('rollHitLocation', () => {
    it('returns target if rng < TARGET_HIT_CHANCE', () => {
      const rng = vi.fn().mockReturnValue(0.5); // < 0.6
      const result = rollHitLocation(rng, 'head');
      expect(result).toBe('head');
      expect(rng).toHaveBeenCalledTimes(1);
    });

    it("ignores target 'any'", () => {
      const rng = vi.fn().mockReturnValue(0.1);
      // If it didn't ignore "any", it would return "any" (which is not a HitLocation)
      // but the logic skips the target check if target === "any"
      const result = rollHitLocation(rng, 'any');
      expect(HIT_LOCATIONS).toContain(result);
    });

    it('falls through to random when targeted hit fails (rng >= 0.6)', () => {
      // First call for target check: 0.7 (fail)
      // Second call for exposed location check: 0.4 (fail)
      // Third call for random location index: 0
      const rng = vi.fn().mockReturnValueOnce(0.7).mockReturnValueOnce(0.4).mockReturnValueOnce(0);

      const result = rollHitLocation(rng, 'head');
      expect(result).toBe(HIT_LOCATIONS[0]);
    });

    it('prefers exposed locations when rng < 0.3 after missing target', () => {
      // Target: head
      // Protect: helm (covers head)
      // Exposed: everything except head

      // 1. Target check: 0.7 (fail)
      // 2. Exposed check: 0.2 (success)
      // 3. Exposed index: 0
      const rng = vi.fn().mockReturnValueOnce(0.7).mockReturnValueOnce(0.2).mockReturnValueOnce(0);

      const result = rollHitLocation(rng, 'head', 'helm');
      const covered = protectCovers('helm');
      const exposed = HIT_LOCATIONS.filter((l) => !covered.includes(l));

      expect(result).toBe(exposed[0]);
      expect(covered).toContain('head');
      expect(result).not.toBe('head');
    });

    it('falls back to completely random if no target and rng >= 0.3 for exposed', () => {
      // 1. Exposed check: 0.4 (fail)
      // 2. Random index: 0
      const rng = vi.fn().mockReturnValueOnce(0.4).mockReturnValueOnce(0);

      const result = rollHitLocation(rng);
      expect(result).toBe(HIT_LOCATIONS[0]);
    });
  });

  describe('applyProtectMod', () => {
    it('applies penalty if no protection is provided', () => {
      // 100 * 1.1 = 110
      expect(applyProtectMod(100, 'head')).toBe(110);
      expect(applyProtectMod(100, 'chest', undefined)).toBe(110);
    });

    it("applies penalty if protection is 'none_armor'", () => {
      // 100 * 1.1 = 110
      expect(applyProtectMod(100, 'head', 'none_armor')).toBe(110);
    });

    it('applies reduction if location is covered by protection', () => {
      // leather covers chest and abdomen
      // 100 * 0.75 = 75
      expect(applyProtectMod(100, 'chest', 'APL')).toBe(75);
      expect(applyProtectMod(100, 'abdomen', 'APM')).toBe(75);

      // helm covers head
      expect(applyProtectMod(100, 'head', 'helm')).toBe(75);
    });

    it('applies penalty if location is NOT covered by protection', () => {
      // leather does NOT cover head or arms
      // 100 * 1.1 = 110
      expect(applyProtectMod(100, 'head', 'APL')).toBe(110);
      expect(applyProtectMod(100, 'right arm', 'ACM')).toBe(110);

      // helm does NOT cover chest
      expect(applyProtectMod(100, 'chest', 'helm')).toBe(110);
    });

    it('correctly applies Math.floor to ensure integer damage values', () => {
      // Reduction: 10 * 0.75 = 7.5 -> Math.floor -> 7
      expect(applyProtectMod(10, 'chest', 'APL')).toBe(7);

      // Penalty: 11 * 1.1 = 12.1 -> Math.floor -> 12
      expect(applyProtectMod(11, 'head', 'APL')).toBe(12);

      // Penalty with no armor: 15 * 1.1 = 16.5 -> Math.floor -> 16
      expect(applyProtectMod(15, 'right leg')).toBe(16);
    });

    it('handles zero damage correctly', () => {
      expect(applyProtectMod(0, 'head')).toBe(0);
      expect(applyProtectMod(0, 'chest', 'APL')).toBe(0);
    });

    it('handles negative damage correctly (though rare in engine)', () => {
      // -10 * 1.1 = -11
      expect(applyProtectMod(-10, 'head')).toBe(-11);
      // -10 * 0.75 = -7.5 -> Math.floor -> -8
      expect(applyProtectMod(-10, 'chest', 'APL')).toBe(-8);
    });
  });

  describe('computeHitDamage', () => {
    it('applies head multiplier', () => {
      const rng = vi.fn().mockReturnValue(0.5);
      // st 10 + class5 roll 2+floor(0.5*4)=4 -> base 14, head x1.5 = 21
      const result = computeHitDamage(rng, { st: 10, damageClass: 5, location: 'head' });
      expect(result).toBe(21);
    });

    it('applies chest multiplier', () => {
      const rng = vi.fn().mockReturnValue(0.5);
      // base 14 x1.2 = 16.8 -> 17
      const result = computeHitDamage(rng, { st: 10, damageClass: 5, location: 'chest' });
      expect(result).toBe(17);
    });

    it('applies abdomen multiplier', () => {
      const rng = vi.fn().mockReturnValue(0.5);
      // base 14 x1.1 = 15.4 -> 15
      const result = computeHitDamage(rng, { st: 10, damageClass: 5, location: 'abdomen' });
      expect(result).toBe(15);
    });

    it('applies limb multiplier', () => {
      const rng = vi.fn().mockReturnValue(0.5);
      // base 14 x1.0 = 14
      const result = computeHitDamage(rng, { st: 10, damageClass: 5, location: 'right arm' });
      expect(result).toBe(14);
    });

    it('respects the class dice band range', () => {
      const rngMin = vi.fn().mockReturnValue(0);
      const resMin = computeHitDamage(rngMin, { st: 10, damageClass: 5, location: 'right arm' });
      // st 10 + min 2 = 12, limb x1.0
      expect(resMin).toBe(12);

      const rngMax = vi.fn().mockReturnValue(0.9999);
      const resMax = computeHitDamage(rngMax, { st: 10, damageClass: 5, location: 'right arm' });
      // st 10 + max 5 = 15
      expect(resMax).toBe(15);
    });

    it('minimum damage is 1', () => {
      const rng = vi.fn().mockReturnValue(0);
      const result = computeHitDamage(rng, { st: 0, damageClass: -10, location: 'right arm' });
      expect(result).toBe(1);
    });
  });

  describe('armor soak — additive type interactions (V22-D3 canon model)', () => {
    it('padded leather resists bash damage', () => {
      // mace -> bash; APL weight 4 + base 12 + bash bonus 1 = soak 17 -> 100-17 = 83
      expect(applyFlatMitigation({ damage: 100, armorId: 'APL', weaponId: 'mace' })).toBe(83);
    });

    it('padded leather grants no bonus vs pierce damage', () => {
      // dagger -> pierce; soak 16 -> 84
      expect(applyFlatMitigation({ damage: 100, armorId: 'APL', weaponId: 'dagger' })).toBe(84);
    });

    it('plate armor resists slash damage at least as well as platemail', () => {
      // longsword slash vs APM: 12+12+1+weapon 1 = soak 26 -> 74
      // vs APA: 14+12+2+weapon 1 = soak 29 -> 71
      const plateMailResult = applyFlatMitigation({ damage: 100, armorId: 'APM', weaponId: 'longsword' });
      const plateArmorResult = applyFlatMitigation({ damage: 100, armorId: 'APA', weaponId: 'longsword' });
      expect(plateArmorResult).toBeLessThanOrEqual(plateMailResult);
      expect(plateArmorResult).toBe(71);
    });

    it('plate armor resists bash damage least of all (shells smash)', () => {
      // mace bash vs APA: soak 14+12+1 = 27 -> 73 — more gets through than slash/pierce
      expect(applyFlatMitigation({ damage: 100, armorId: 'APA', weaponId: 'mace' })).toBe(73);
    });

    it('plate armor resists pierce damage', () => {
      // dagger pierce vs APA: soak 14+12+2 = 28 -> 72
      expect(applyFlatMitigation({ damage: 100, armorId: 'APA', weaponId: 'dagger' })).toBe(72);
    });
  });
});

describe('combatDamage re-exports', () => {
  it('exports HIT_LOCATIONS', () => {
    expect(combatDamage.HIT_LOCATIONS).toBeDefined();
  });

  it('exports protectCovers', () => {
    expect(combatDamage.protectCovers).toBeDefined();
  });

  it('exports rollHitLocation', () => {
    expect(combatDamage.rollHitLocation).toBeDefined();
  });

  it('exports computeHitDamage', () => {
    expect(combatDamage.computeHitDamage).toBeDefined();
  });

  it('exports calculateKillWindow', () => {
    expect(combatDamage.calculateKillWindow).toBeDefined();
  });

  it('exports WEAPON_DAMAGE_TYPE', () => {
    expect(combatDamage.WEAPON_DAMAGE_TYPE).toBeDefined();
  });

  it('exports applyFlatMitigation', () => {
    expect(combatDamage.applyFlatMitigation).toBeDefined();
  });

  it('exports applyProtectMod', () => {
    expect(combatDamage.applyProtectMod).toBeDefined();
  });

  it('exports applyShieldZoneMod', () => {
    expect(combatDamage.applyShieldZoneMod).toBeDefined();
  });
});
