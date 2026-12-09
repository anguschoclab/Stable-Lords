import { describe, it, expect } from 'vitest';
import { WEAPON_DAMAGE_TYPE, applyFlatMitigation } from '@/engine/combat/mechanics/weaponArmor';

// We need to spy on the real function or provide a complete mock since we can't easily mock just getItemById
// without breaking the internal WEAPON_DAMAGE_TYPE and ARMOR_TYPE_MULT mappings which are initialized in the module.

describe('weaponArmor', () => {
  describe('applyFlatMitigation — canon additive soak', () => {
    it('applies only the base soak when armor/helm are undefined', () => {
      // soak = 12 flat even unarmored (Pagan canon)
      expect(applyFlatMitigation(100, undefined, undefined)).toBe(88);
    });

    it('adds armor weight to the soak', () => {
      // APL weight 4: soak 16, no type bonus for slash vs APL
      expect(applyFlatMitigation(100, 'APL', undefined, undefined, 'longsword')).toBe(84);
    });

    it('unknown weapon gets no type bonus but still soaks weight + base', () => {
      expect(applyFlatMitigation(100, 'APL', undefined, undefined, 'unknown_weapon')).toBe(84);
    });

    it('shield (damage type none) gets no type bonus', () => {
      expect(applyFlatMitigation(100, 'APL', undefined, undefined, 'small_shield')).toBe(84);
    });

    it('ringmail grants its bash bonus, nothing vs slash', () => {
      // ARM weight 6 + bash bonus 2 = soak 20 vs bash; 18 vs slash
      expect(applyFlatMitigation(100, 'ARM', undefined, undefined, 'mace')).toBe(80);
      expect(applyFlatMitigation(100, 'ARM', undefined, undefined, 'scimitar')).toBe(82);
    });

    it('unarmored soaks only the flat base 12', () => {
      expect(applyFlatMitigation(100, 'none_armor', 'none_helm', undefined, 'dagger')).toBe(88);
    });

    it('dagger pays the canon mid-armor penalty vs chain (weapon-specific soak)', () => {
      // ACM weight 10 + 12 + weapon-specific dagger bonus 2 = soak 24 (no pierce type bonus)
      expect(applyFlatMitigation(100, 'ACM', undefined, undefined, 'dagger')).toBe(76);
    });

    it('longsword vs chain is unmodified beyond weight (no matrix cell)', () => {
      // ACM weight 10 + 12 = soak 22
      expect(applyFlatMitigation(100, 'ACM', undefined, undefined, 'longsword')).toBe(78);
    });
  });

  describe('WEAPON_DAMAGE_TYPE', () => {
    it('defines expected weapon damage types', () => {
      expect(WEAPON_DAMAGE_TYPE['dagger']).toBe('pierce');
      expect(WEAPON_DAMAGE_TYPE['longsword']).toBe('slash');
      expect(WEAPON_DAMAGE_TYPE['mace']).toBe('bash');
      expect(WEAPON_DAMAGE_TYPE['small_shield']).toBe('none');
    });

    it('all shields return none damage type', () => {
      expect(WEAPON_DAMAGE_TYPE['small_shield']).toBe('none');
      expect(WEAPON_DAMAGE_TYPE['medium_shield']).toBe('none');
      expect(WEAPON_DAMAGE_TYPE['large_shield']).toBe('none');
    });

    it('all weapon entries have valid damage types (slash, bash, pierce, or none)', () => {
      const validTypes = new Set(['slash', 'bash', 'pierce', 'none']);
      for (const [id, dtype] of Object.entries(WEAPON_DAMAGE_TYPE)) {
        expect(validTypes.has(dtype), `invalid damage type for ${id}: ${dtype}`).toBe(true);
      }
    });
  });

  describe('canon additive soak across armor tiers', () => {
    it('ringmail — crushing absorb, thin blades find no bonus', () => {
      // ARM weight 6 + base 12 = soak 18 vs blades; bash bonus 2 -> soak 20 vs mace
      expect(applyFlatMitigation(100, 'ARM', undefined, undefined, 'longsword')).toBe(82);
      expect(applyFlatMitigation(100, 'ARM', undefined, undefined, 'dagger')).toBe(82);
      expect(applyFlatMitigation(100, 'ARM', undefined, undefined, 'mace')).toBe(80);
    });

    it('scalemail — slash deflected, dagger pays the mid-armor penalty', () => {
      // ASM weight 8: slash bonus 2 -> soak 22 vs longsword
      expect(applyFlatMitigation(100, 'ASM', undefined, undefined, 'longsword')).toBe(78);
      // dagger: weight+base 20 + weapon-specific 2 = soak 22
      expect(applyFlatMitigation(100, 'ASM', undefined, undefined, 'dagger')).toBe(78);
      // bash: no bonus -> soak 20 (Assur's bash sweet spot — most gets through)
      expect(applyFlatMitigation(100, 'ASM', undefined, undefined, 'mace')).toBe(80);
    });

    it('platemail — broad moderate resist across types', () => {
      // APM weight 12 + base 12 + type 1 (+weapon 1 for longsword) 
      expect(applyFlatMitigation(100, 'APM', undefined, undefined, 'longsword')).toBe(74);
      expect(applyFlatMitigation(100, 'APM', undefined, undefined, 'mace')).toBe(75);
      expect(applyFlatMitigation(100, 'APM', undefined, undefined, 'dagger')).toBe(75);
    });

    it('plate armor — strongest resist, bash weakest', () => {
      // APA weight 14 + base 12: slash+2/weapon+1 soak 29, pierce+2 soak 28, bash+1 soak 27
      expect(applyFlatMitigation(100, 'APA', undefined, undefined, 'longsword')).toBe(71);
      expect(applyFlatMitigation(100, 'APA', undefined, undefined, 'mace')).toBe(73);
      expect(applyFlatMitigation(100, 'APA', undefined, undefined, 'dagger')).toBe(72);
    });

    it('unknown armor falls back to base soak only', () => {
      expect(applyFlatMitigation(100, 'unknown_armor', undefined, undefined, 'dagger')).toBe(88);
    });

    it('returns 0 for damage = 0 regardless of armor', () => {
      expect(applyFlatMitigation(0, 'dagger', 'APL')).toBe(0);
      expect(applyFlatMitigation(0, 'APL', undefined, undefined, 'dagger')).toBe(0);
    });

    it('chainmail — heavier ringmail profile: bash absorbed', () => {
      // ACM weight 10 + bash bonus 2 = soak 24 vs mace
      expect(applyFlatMitigation(100, 'ACM', undefined, undefined, 'mace')).toBe(76);
    });
  });

  describe('applyFlatMitigation', () => {
    it('armor weight adds to the base soak', () => {
      // APL weight 4 + base 12 = soak 16 -> 20-16 = 4
      expect(applyFlatMitigation(20, 'APL', 'none_helm')).toBe(4);
    });

    it('helm weight adds to the soak', () => {
      // base 12 + steel_cap weight 2 = soak 14 -> 20-14 = 6
      expect(applyFlatMitigation(20, 'none_armor', 'steel_cap')).toBe(6);
    });

    it('armor + helm weights stack additively', () => {
      // ACM 10 + full_helm 4 + base 12 = soak 26 -> floored at 1
      expect(applyFlatMitigation(20, 'ACM', 'full_helm')).toBe(1);
    });

    it('floors damage at 1 (never reduces to 0)', () => {
      expect(applyFlatMitigation(5, 'APA', 'full_helm')).toBe(1);
    });

    it('damage of 0 stays 0 (no negative floor for zero input)', () => {
      expect(applyFlatMitigation(0, 'APA', 'full_helm')).toBe(0);
    });

    it('undefined armorId soaks only base + helm', () => {
      expect(applyFlatMitigation(20, undefined, 'steel_cap')).toBe(6);
    });

    it('undefined helmId soaks only base + armor', () => {
      expect(applyFlatMitigation(20, 'APL', undefined)).toBe(4);
    });

    it('both undefined ids soak only the canon base 12', () => {
      expect(applyFlatMitigation(20, undefined, undefined)).toBe(8);
    });

    it('unknown armor/helm ids contribute no weight', () => {
      expect(applyFlatMitigation(20, 'unknown_armor', 'unknown_helm')).toBe(8);
    });

    it('none_armor and none_helm contribute no weight', () => {
      expect(applyFlatMitigation(20, 'none_armor', 'none_helm')).toBe(8);
    });
  });
});

describe('Weapon & Armor Mechanics', () => {
  describe('applyFlatMitigation edge semantics', () => {
    it('soaks base even when ids are missing', () => {
      expect(applyFlatMitigation(20, undefined, 'unknown_helm')).toBe(8);
      expect(applyFlatMitigation(20, undefined, undefined)).toBe(8);
    });

    it('shield type none gets no type bonus', () => {
      expect(applyFlatMitigation(30, 'APL', undefined, undefined, 'small_shield')).toBe(14);
    });

    it('unknown weapon gets no type bonus', () => {
      expect(applyFlatMitigation(30, 'APL', undefined, undefined, 'unknown_weapon')).toBe(14);
    });
  });
});
