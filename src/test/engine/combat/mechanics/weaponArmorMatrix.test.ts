/**
 * V24-F2 canon armor interactions — additive form (V22-D3).
 *
 * The multiplicative weapon × armor matrix became additive soak bonuses in
 * the Pagan-literal damage model (soak = weight + 12 + type + weapon). Same
 * canon basis, same directionality — documented in
 * src/constants/combat/combat/damageModel.ts. These specs pin the converted
 * behavior: penalized weapons penetrate less armor, never more.
 */
import { describe, it, expect } from 'vitest';
import { applyFlatMitigation } from '@/engine/combat/mechanics/weaponArmor';
import { WEAPON_ARMOR_SOAK_BONUS, ARMOR_TYPE_BONUS } from '@/constants/combat';

const through = (dmg: number, armor: string, weapon: string) =>
  applyFlatMitigation({ damage: dmg, armorId: armor, weaponId: weapon });

describe('WEAPON_ARMOR_SOAK_BONUS structure', () => {
  it('is keyed by weapon id → canon armor id → positive integer bonus', () => {
    for (const [weaponId, row] of Object.entries(WEAPON_ARMOR_SOAK_BONUS)) {
      expect(typeof weaponId).toBe('string');
      for (const [armorId, bonus] of Object.entries(row)) {
        expect(armorId).toMatch(/^(none_armor|ALE|APL|ARM|ASM|ACM|APM|APA)$/);
        expect(bonus).toBeGreaterThan(0);
      }
    }
  });

  it('type bonuses are positive-only (a weakness is no bonus, never a reduction)', () => {
    for (const row of Object.values(ARMOR_TYPE_BONUS)) {
      for (const bonus of Object.values(row)) {
        expect(bonus).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

describe('explicit canon cells in additive form', () => {
  it('dagger is poor at scale/chain — less damage through than an unpenalized blade', () => {
    // dagger pays +2 weapon-specific soak at ASM/ACM; epee (same pierce type)
    // pays none — the type-controlled comparison isolates the weapon penalty
    expect(through(100, 'ASM', 'dagger')).toBeLessThan(through(100, 'ASM', 'epee'));
    expect(through(100, 'ACM', 'dagger')).toBeLessThan(through(100, 'ACM', 'epee'));
  });

  it('dagger holds parity vs the plate tiers (Assur exception — no extra soak)', () => {
    // No weapon-specific bonus vs APM/APA — only the shared type baseline applies
    expect(WEAPON_ARMOR_SOAK_BONUS['dagger']?.['APM'] ?? 0).toBe(0);
    expect(WEAPON_ARMOR_SOAK_BONUS['dagger']?.['APA'] ?? 0).toBe(0);
  });

  it('light blades bounce off the APA shell (extra soak)', () => {
    for (const weapon of ['epee', 'hatchet', 'short_sword']) {
      expect(through(100, 'APA', weapon)).toBeLessThan(through(100, 'APM', weapon));
    }
  });

  it('the Mordant longspear bounces off plate (canon)', () => {
    expect(WEAPON_ARMOR_SOAK_BONUS['long_spear']?.['APA']).toBeGreaterThan(0);
  });

  it('bash penetrates plate best — shells get smashed', () => {
    // APA type bonuses: slash 2, pierce 2, bash 1 — bash is the weakest defense
    expect(through(100, 'APA', 'mace')).toBeGreaterThan(through(100, 'APA', 'dagger'));
  });
});
