/**
 * Item 5 serialization gate — the pass-3 mandate: before the player plan
 * editor may write the six agency fields, they must provably survive the
 * serialization round-trip. A UI writing unmigratable state is the failure
 * this spec exists to prevent; once green it is a permanent ratchet.
 *
 * Covers all six parity fields in one plan: aggressionBias, openingMove,
 * protect, desperatePlan, phaseShiftOn, decoyAxes.
 */
import { describe, it, expect } from 'vitest';
import { FightPlanSchema } from '@/schemas/warriorSchemas';

describe('FightPlan agency-field serialization parity (item 5)', () => {
  const fullPlan = {
    style: 'STRIKING ATTACK',
    OE: 6,
    AL: 5,
    aggressionBias: 0.7,
    openingMove: 'Aggressive',
    protect: 'Head',
    desperatePlan: { OE: 9, AL: 2, killDesire: 8, protect: 'Body' },
    phaseShiftOn: [{ at: 'late', when: 'MOMENTUM_BEHIND', OE: 9, AL: 3, aggressionBias: 0.9 }],
    decoyAxes: { untilPhase: 'mid', OE: 2, AL: 8, killDesire: 1 },
  };

  it('round-trips all six agency fields through FightPlanSchema', () => {
    const parsed = FightPlanSchema.parse(fullPlan);
    expect(parsed.aggressionBias).toBe(0.7);
    expect(parsed.openingMove).toBe('Aggressive');
    expect(parsed.protect).toBe('Head');
    expect(parsed.desperatePlan?.OE).toBe(9);
    expect(parsed.desperatePlan?.protect).toBe('Body');
    expect(parsed.phaseShiftOn?.[0]?.when).toBe('MOMENTUM_BEHIND');
    expect(parsed.phaseShiftOn?.[0]?.aggressionBias).toBe(0.9);
    expect(parsed.decoyAxes?.untilPhase).toBe('mid');
    expect(parsed.decoyAxes?.OE).toBe(2);
  });

  it('survives a JSON serialize/deserialize cycle (the actual save path)', () => {
    const parsed = FightPlanSchema.parse(fullPlan);
    const json = JSON.parse(JSON.stringify(parsed));
    const reparsed = FightPlanSchema.parse(json);
    expect(reparsed.aggressionBias).toBe(0.7);
    expect(reparsed.openingMove).toBe('Aggressive');
    expect(reparsed.protect).toBe('Head');
    expect(reparsed.desperatePlan?.OE).toBe(9);
    expect(reparsed.phaseShiftOn).toHaveLength(1);
    expect(reparsed.decoyAxes?.untilPhase).toBe('mid');
  });
});
