/**
 * V22-D3b RED battery — canon location-aware armor coverage.
 *
 * Canon source (equipment spec §6.1, docs/design/stable-lords-equipment-
 * armor-encumbrance-spec-v0.1.md): "helm mitigation if hit location is head"
 * — armor mitigation is LOCATION-DEPENDENT. Body armor covers the torso
 * (chest/abdomen — cf. BODY_ARMOR_PROTECTION_IDS in hitLocation.ts), the
 * helm covers the head, and limbs are unarmored. The pre-fix implementation
 * applied the full armor+helm soak to every location, making plate a pure
 * wall: no hit anywhere could penetrate, which is the measured duopoly
 * substrate (shells immune to the entire aggressive economy).
 *
 * Canon shape pinned here:
 *   head          → SOAK_BASE + helm weight (body armor does not apply)
 *   chest/abdomen → SOAK_BASE + armor weight + armor type/weapon bonuses
 *   limbs         → SOAK_BASE only (arms/legs are unarmored)
 * The universal Pagan base-12 applies everywhere. Minimum-1 bounce rule
 * unchanged: a positive hit floors at 1.
 */
import { describe, it, expect } from 'vitest';
import { applyFlatMitigation } from '@/engine/combat/mechanics/weaponArmor';
import { SOAK_BASE } from '@/constants/combat';

const RAW = 30;

describe('canon location-aware soak — armor covers what it covers', () => {
  it('limb hits ignore body armor AND helm — unarmored locations only soak the base', () => {
    // APA(14)+full helm(4) vs a limb: soak is just the canon base-12.
    for (const limb of ['right arm', 'left arm', 'right leg', 'left leg'] as const) {
      const out = applyFlatMitigation({ damage: RAW, armorId: 'APA', helmId: 'full_helm', location: limb });
      expect(out).toBe(RAW - SOAK_BASE);
    }
  });

  it('head hits soak the helm, not the body armor', () => {
    // Head in full helm(4): soak = base + 4 — plate body contributes nothing.
    const out = applyFlatMitigation({ damage: RAW, armorId: 'APA', helmId: 'full_helm', location: 'head' });
    expect(out).toBe(RAW - SOAK_BASE - 4);
  });

  it('torso hits keep the full body-armor soak — armor still matters where it covers', () => {
    // Chest in APA(14): soak = base + 14 + type/weapon bonuses; no helm.
    // (no weapon/type here → exactly base+weight)
    for (const torso of ['chest', 'abdomen'] as const) {
      const out = applyFlatMitigation({ damage: RAW, armorId: 'APA', helmId: 'full_helm', location: torso });
      expect(out).toBe(RAW - SOAK_BASE - 14);
    }
  });

  it('armor type bonuses apply only where the armor covers', () => {
    // ASM carries slash:2 — present on torso, absent on limbs/head.
    const torso = applyFlatMitigation({ damage: RAW, armorId: 'ASM', damageType: 'slash', location: 'chest' });
    expect(torso).toBe(RAW - SOAK_BASE - 8 - 2);
    const limb = applyFlatMitigation({ damage: RAW, armorId: 'ASM', damageType: 'slash', location: 'left leg' });
    expect(limb).toBe(RAW - SOAK_BASE);
  });

  it('no armor anywhere still soaks only the base everywhere — naked stays naked', () => {
    for (const loc of ['head', 'chest', 'right leg'] as const) {
      expect(applyFlatMitigation({ damage: RAW, location: loc })).toBe(
        RAW - SOAK_BASE
      );
    }
  });

  it('minimum-1 bounce rule is preserved per-location', () => {
    expect(applyFlatMitigation({ damage: 1, armorId: 'APA', helmId: 'full_helm', location: 'chest' })).toBe(1);
    expect(applyFlatMitigation({ damage: 0, armorId: 'APA', helmId: 'full_helm', location: 'right arm' })).toBe(0);
  });
});
