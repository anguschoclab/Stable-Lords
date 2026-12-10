/**
 * Weapon/Armor type interactions — damage type mapping and armor resistance.
 */

import { getItemById } from '@/data/equipment/equipment.utils';
import { SOAK_BASE, ARMOR_TYPE_BONUS, WEAPON_ARMOR_SOAK_BONUS } from '@/constants/combat';

type DamageType = 'slash' | 'bash' | 'pierce' | 'none';

export const WEAPON_DAMAGE_TYPE: Record<string, DamageType> = {
  dagger: 'pierce',
  epee: 'pierce',
  short_spear: 'pierce',
  long_spear: 'pierce',
  hatchet: 'slash',
  short_sword: 'slash',
  scimitar: 'slash',
  longsword: 'slash',
  battle_axe: 'slash',
  broadsword: 'slash',
  greatsword: 'slash',
  great_axe: 'slash',
  fist: 'bash',
  mace: 'bash',
  war_hammer: 'bash',
  morning_star: 'bash',
  war_flail: 'bash',
  maul: 'bash',
  halberd: 'bash',
  quarterstaff: 'bash',
  small_shield: 'none',
  medium_shield: 'none',
  large_shield: 'none',
};

/**
 * Armor soak — Pagan literal canon model (V22-D3 / C15):
 * `soak = armor weight + helm weight + 12 + armor's type bonus (+ weapon-
 * specific matrix bonus)`, subtracted flat from the rolled damage. The
 * type/weapon bonuses are positive-only by canon construction, so typing
 * never reduces soak. Damage ≤ 0 stays 0 (no hit); a landed hit that
 * penetrates nothing bounces at minimum 1.
 */
export function applyFlatMitigation(args: {
  damage: number;
  armorId?: string;
  helmId?: string;
  damageType?: string;
  weaponId?: string;
  location?: string;
}): number {
  const { damage, armorId, helmId, damageType, weaponId, location } = args;
  if (damage <= 0) return 0;
  const armorItem = armorId ? getItemById(armorId) : undefined;
  const helmItem = helmId ? getItemById(helmId) : undefined;
  const dtype = damageType ?? (weaponId ? WEAPON_DAMAGE_TYPE[weaponId] : undefined);
  // Canon location-aware coverage (V22-D3b — equipment spec §6.1: "helm
  // mitigation if hit location is head"): body armor covers chest/abdomen,
  // the helm covers the head, limbs are unarmored. Without this the model
  // is a pure wall — measured duopoly substrate: plate shells immune to the
  // entire aggressive economy because even limb hits soaked the full
  // harness. A missing location keeps the legacy full-coverage composition.
  const armorApplies = location == null || location === 'chest' || location === 'abdomen';
  const helmApplies = location == null || location === 'head';
  const typeBonus =
    (dtype && armorId && armorApplies
      ? ARMOR_TYPE_BONUS[armorId]?.[dtype as 'slash' | 'bash' | 'pierce']
      : 0) ?? 0;
  const weaponBonus =
    (weaponId && armorId && armorApplies ? WEAPON_ARMOR_SOAK_BONUS[weaponId]?.[armorId] : 0) ?? 0;
  const soak =
    SOAK_BASE +
    (armorApplies ? (armorItem?.weight ?? 0) : 0) +
    (helmApplies ? (helmItem?.weight ?? 0) : 0) +
    typeBonus +
    weaponBonus;
  return Math.max(1, damage - soak);
}
