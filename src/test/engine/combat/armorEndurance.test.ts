/**
 * Canon armor endurance drain — the missing scum counterbalance.
 *
 * Measured defect (duopoly hunt, plan-v22d3-v31-campaign): the encumbrance
 * endurance cost is MULTIPLICATIVE on the activity-scaled base — a shell
 * at OE 2-3 has a tiny base cost, so even the HEAVY tier's 1.6x costs it
 * almost nothing. Result measured in the world: 78% of TPs fight in full
 * plate (mean worn weight 12.1 vs aggressive styles 4.0-4.3) AND out-endure
 * the glass cannons (probe: TP end 49.6 vs SL 41.5). Canon (Assur, "Parry
 * and Carry"): the endurance drain is the real cost of armor — plate is
 * heavy even when you stand still. The canon scum-breaker is endurance
 * collapse, not penetration (canon ST "out-endures the shell").
 *
 * The mechanic: a flat, activity-INDEPENDENT per-exchange drain scaled by
 * worn mass (armor + helm + shield), additive after the multiplicative
 * chain. These specs pin that shape.
 */
import { describe, it, expect } from 'vitest';
import { wornMassEnduranceDrain } from '@/engine/combat/mechanics/combatFatigue';
import { ARMOR_WORN_ENDURANCE_COEFF } from '@/constants/combat';

describe('wornMassEnduranceDrain — canon armor fatigue', () => {
  it('is zero when nothing heavy is worn', () => {
    expect(wornMassEnduranceDrain('none_armor', null, null)).toBe(0);
  });

  it('scales with armor weight — plate costs more than leather', () => {
    const leather = wornMassEnduranceDrain('ALE', null, null); // weight 2
    const plate = wornMassEnduranceDrain('APA', null, null); // weight 14
    expect(plate).toBeGreaterThan(leather);
    expect(leather).toBeCloseTo(2 * ARMOR_WORN_ENDURANCE_COEFF, 5);
    expect(plate).toBeCloseTo(14 * ARMOR_WORN_ENDURANCE_COEFF, 5);
  });

  it('counts helm and shield mass — the full worn load', () => {
    const armorOnly = wornMassEnduranceDrain('ACM', null, null); // weight 10
    const withShield = wornMassEnduranceDrain('ACM', null, 'large_shield');
    expect(withShield).toBeGreaterThan(armorOnly);
  });

  it('is activity-independent — nonzero at rest, the canon property', () => {
    // The whole point: plate exhausts even a stationary defender. The value
    // is a flat per-exchange drain — no OE/AL input exists in the signature.
    expect(wornMassEnduranceDrain('APA', null, 'large_shield')).toBeGreaterThan(0);
  });
});
