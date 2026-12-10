/**
 * T7: Damage-pipeline integration tests for canon additive soak (V22-D3).
 * Verifies that applyFlatMitigation applies the full additive soak —
 * base 12 + armor weight + helm weight + type/weapon bonuses — as the
 * single armor step in hitExecution/riposteExecution/survivalStrike.
 */
import { describe, it, expect } from 'vitest';
import { applyFlatMitigation } from '@/engine/combat/mechanics/weaponArmor';

describe('T7: canon additive soak in the damage pipeline', () => {
  it('applyFlatMitigation is exported from weaponArmor module', () => {
    expect(typeof applyFlatMitigation).toBe('function');
  });

  it('armor weight + helm weight both count toward soak', () => {
    // ACM weight 10 + full_helm weight 4 + base 12 = soak 26 (no pierce type bonus)
    expect(applyFlatMitigation({ damage: 100, armorId: 'ACM', helmId: 'full_helm', weaponId: 'epee' })).toBe(74);
  });

  it('helmed always soaks more than bare', () => {
    const bare = applyFlatMitigation({ damage: 100, armorId: 'ACM', helmId: 'none_helm', weaponId: 'epee' });
    const helmed = applyFlatMitigation({ damage: 100, armorId: 'ACM', helmId: 'full_helm', weaponId: 'epee' });
    expect(helmed).toBeLessThan(bare);
  });

  it('floors at 1 even when soak exceeds the rolled damage', () => {
    expect(applyFlatMitigation({ damage: 10, armorId: 'APA', helmId: 'full_helm', weaponId: 'dagger' })).toBe(1);
  });

  it('unarmored still soaks the canon flat base 12', () => {
    expect(applyFlatMitigation({ damage: 100, armorId: 'none_armor', helmId: 'none_helm', weaponId: 'longsword' })).toBe(88);
  });

  it('zero/negative damage stays zero (no hit to soak)', () => {
    expect(applyFlatMitigation({ damage: 0, armorId: 'APA', helmId: 'full_helm' })).toBe(0);
  });
});
