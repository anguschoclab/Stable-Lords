import { describe, it, expect } from 'vitest';
import { WEAPON_DAMAGE_TYPE, applyFlatMitigation } from '@/engine/combat/mechanics/weaponArmor';

// We need to spy on the real function or provide a complete mock since we can't easily mock just getItemById
// without breaking the internal WEAPON_DAMAGE_TYPE and ARMOR_TYPE_MULT mappings which are initialized in the module.

describe('weaponArmor', () => {
  describe('applyFlatMitigation — canon additive soak', () => {
    it('applies only the base soak when armor/helm are undefined', () => {
      // soak = 12 flat even unarmored (Pagan canon)
      expect(applyFlatMitigation({ damage: 100 })).toBe(88);
    });

    it('adds armor weight to the soak', () => {
      // APL weight 4: soak 16, no type bonus for slash vs APL
      expect(applyFlatMitigation({ damage: 100, armorId: 'APL', weaponId: 'longsword' })).toBe(84);
    });

    it('unknown weapon gets no type bonus but still soaks weight + base', () => {
      expect(applyFlatMitigation({ damage: 100, armorId: 'APL', weaponId: 'unknown_weapon' })).toBe(84);
    });

    it('shield (damage type none) gets no type bonus', () => {
      expect(applyFlatMitigation({ damage: 100, armorId: 'APL', weaponId: 'small_shield' })).toBe(84);
    });

    it('ringmail grants its bash bonus, nothing vs slash', () => {
      // ARM weight 6 + bash bonus 2 = soak 20 vs bash; 18 vs slash
      expect(applyFlatMitigation({ damage: 100, armorId: 'ARM', weaponId: 'mace' })).toBe(80);
      expect(applyFlatMitigation({ damage: 100, armorId: 'ARM', weaponId: 'scimitar' })).toBe(82);
    });

    it('unarmored soaks only the flat base 12', () => {
      expect(applyFlatMitigation({ damage: 100, armorId: 'none_armor', helmId: 'none_helm', weaponId: 'dagger' })).toBe(88);
    });

    it('dagger pays the canon mid-armor penalty vs chain (weapon-specific soak)', () => {
      // ACM weight 10 + 12 + weapon-specific dagger bonus 2 = soak 24 (no pierce type bonus)
      expect(applyFlatMitigation({ damage: 100, armorId: 'ACM', weaponId: 'dagger' })).toBe(76);
    });

    it('longsword vs chain is unmodified beyond weight (no matrix cell)', () => {
      // ACM weight 10 + 12 = soak 22
      expect(applyFlatMitigation({ damage: 100, armorId: 'ACM', weaponId: 'longsword' })).toBe(78);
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
      expect(applyFlatMitigation({ damage: 100, armorId: 'ARM', weaponId: 'longsword' })).toBe(82);
      expect(applyFlatMitigation({ damage: 100, armorId: 'ARM', weaponId: 'dagger' })).toBe(82);
      expect(applyFlatMitigation({ damage: 100, armorId: 'ARM', weaponId: 'mace' })).toBe(80);
    });

    it('scalemail — slash deflected, dagger pays the mid-armor penalty', () => {
      // ASM weight 8: slash bonus 2 -> soak 22 vs longsword
      expect(applyFlatMitigation({ damage: 100, armorId: 'ASM', weaponId: 'longsword' })).toBe(78);
      // dagger: weight+base 20 + weapon-specific 2 = soak 22
      expect(applyFlatMitigation({ damage: 100, armorId: 'ASM', weaponId: 'dagger' })).toBe(78);
      // bash: no bonus -> soak 20 (Assur's bash sweet spot — most gets through)
      expect(applyFlatMitigation({ damage: 100, armorId: 'ASM', weaponId: 'mace' })).toBe(80);
    });

    it('platemail — broad moderate resist across types', () => {
      // APM weight 12 + base 12 + type 1 (+weapon 1 for longsword) 
      expect(applyFlatMitigation({ damage: 100, armorId: 'APM', weaponId: 'longsword' })).toBe(74);
      expect(applyFlatMitigation({ damage: 100, armorId: 'APM', weaponId: 'mace' })).toBe(75);
      expect(applyFlatMitigation({ damage: 100, armorId: 'APM', weaponId: 'dagger' })).toBe(75);
    });

    it('plate armor — strongest resist, bash weakest', () => {
      // APA weight 14 + base 12: slash+2/weapon+1 soak 29, pierce+2 soak 28, bash+1 soak 27
      expect(applyFlatMitigation({ damage: 100, armorId: 'APA', weaponId: 'longsword' })).toBe(71);
      expect(applyFlatMitigation({ damage: 100, armorId: 'APA', weaponId: 'mace' })).toBe(73);
      expect(applyFlatMitigation({ damage: 100, armorId: 'APA', weaponId: 'dagger' })).toBe(72);
    });

    it('unknown armor falls back to base soak only', () => {
      expect(applyFlatMitigation({ damage: 100, armorId: 'unknown_armor', weaponId: 'dagger' })).toBe(88);
    });

    it('returns 0 for damage = 0 regardless of armor', () => {
      expect(applyFlatMitigation({ damage: 0, armorId: 'dagger', helmId: 'APL' })).toBe(0);
      expect(applyFlatMitigation({ damage: 0, armorId: 'APL', weaponId: 'dagger' })).toBe(0);
    });

    it('chainmail — heavier ringmail profile: bash absorbed', () => {
      // ACM weight 10 + bash bonus 2 = soak 24 vs mace
      expect(applyFlatMitigation({ damage: 100, armorId: 'ACM', weaponId: 'mace' })).toBe(76);
    });
  });

  describe('applyFlatMitigation', () => {
    it('armor weight adds to the base soak', () => {
      // APL weight 4 + base 12 = soak 16 -> 20-16 = 4
      expect(applyFlatMitigation({ damage: 20, armorId: 'APL', helmId: 'none_helm' })).toBe(4);
    });

    it('helm weight adds to the soak', () => {
      // base 12 + steel_cap weight 2 = soak 14 -> 20-14 = 6
      expect(applyFlatMitigation({ damage: 20, armorId: 'none_armor', helmId: 'steel_cap' })).toBe(6);
    });

    it('armor + helm weights stack additively', () => {
      // ACM 10 + full_helm 4 + base 12 = soak 26 -> floored at 1
      expect(applyFlatMitigation({ damage: 20, armorId: 'ACM', helmId: 'full_helm' })).toBe(1);
    });

    it('floors damage at 1 (never reduces to 0)', () => {
      expect(applyFlatMitigation({ damage: 5, armorId: 'APA', helmId: 'full_helm' })).toBe(1);
    });

    it('damage of 0 stays 0 (no negative floor for zero input)', () => {
      expect(applyFlatMitigation({ damage: 0, armorId: 'APA', helmId: 'full_helm' })).toBe(0);
    });

    it('undefined armorId soaks only base + helm', () => {
      expect(applyFlatMitigation({ damage: 20, helmId: 'steel_cap' })).toBe(6);
    });

    it('undefined helmId soaks only base + armor', () => {
      expect(applyFlatMitigation({ damage: 20, armorId: 'APL' })).toBe(4);
    });

    it('both undefined ids soak only the canon base 12', () => {
      expect(applyFlatMitigation({ damage: 20 })).toBe(8);
    });

    it('unknown armor/helm ids contribute no weight', () => {
      expect(applyFlatMitigation({ damage: 20, armorId: 'unknown_armor', helmId: 'unknown_helm' })).toBe(8);
    });

    it('none_armor and none_helm contribute no weight', () => {
      expect(applyFlatMitigation({ damage: 20, armorId: 'none_armor', helmId: 'none_helm' })).toBe(8);
    });
  });
});

describe('Weapon & Armor Mechanics', () => {
  describe('applyFlatMitigation edge semantics', () => {
    it('soaks base even when ids are missing', () => {
      expect(applyFlatMitigation({ damage: 20, helmId: 'unknown_helm' })).toBe(8);
      expect(applyFlatMitigation({ damage: 20 })).toBe(8);
    });

    it('shield type none gets no type bonus', () => {
      expect(applyFlatMitigation({ damage: 30, armorId: 'APL', weaponId: 'small_shield' })).toBe(14);
    });

    it('unknown weapon gets no type bonus', () => {
      expect(applyFlatMitigation({ damage: 30, armorId: 'APL', weaponId: 'unknown_weapon' })).toBe(14);
    });
  });
});
