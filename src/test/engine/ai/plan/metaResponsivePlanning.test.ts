/**
 * Item 6b — meta-responsive plan generation. The emergent-meta layer
 * steered recruitment (6a) but planning was still meta-blind: an owner
 * whose warrior fights a style the arena has solved generates the same
 * plan as when the style was ascendant. v1 semantics, deliberately
 * conservative and documented as adjudicable design:
 *
 *   style drift ≤ −3 (the arena is solving this style):
 *     MetaChaser/Opportunist owners temper OE by 1 (caution)
 *     Innovator owners SHARPEN OE by 1 (contrarian — zag when counted out)
 *     Traditionalist owners never respond to fashion
 *   positive drift: no inflation-chasing (asymmetric by design — the meta
 *   signal is a warning channel, not a hype amplifier)
 *
 * A warrior whose own style is neutral/ascendant is never plan-shifted.
 */
import { describe, it, expect } from 'vitest';
import { aiPlanForWarrior } from '@/engine/ai/plan/coreGenerator';
import { createDefaultMeta } from '@/engine/analytics/metaDrift';
import { makeComputedWarrior } from '@/test/_fixtures/factories';
import { FightingStyle } from '@/types/shared.types';
import type { OwnerPersonality } from '@/types/state.types';
import type { MetaAdaptation } from '@/types/state/owner';

const STYLE = FightingStyle.StrikingAttack;

function planWith(adaptation: MetaAdaptation | undefined, drift: number) {
  const w = makeComputedWarrior(
    { ST: 15, CN: 15, SZ: 15, WT: 15, WL: 15, SP: 15, DF: 15 },
    STYLE,
    { fame: 0, age: 20 }
  );
  const meta = createDefaultMeta();
  meta[STYLE] = drift;
  return aiPlanForWarrior({
    w,
    personality: 'Pragmatic' as OwnerPersonality,
    philosophy: 'WIN_TODAY',
    meta,
    metaAdaptation: adaptation,
  } as never);
}

function baseline() {
  const w = makeComputedWarrior(
    { ST: 15, CN: 15, SZ: 15, WT: 15, WL: 15, SP: 15, DF: 15 },
    STYLE,
    { fame: 0, age: 20 }
  );
  return aiPlanForWarrior({
    w,
    personality: 'Pragmatic' as OwnerPersonality,
    philosophy: 'WIN_TODAY',
  } as never);
}

describe('meta-responsive planning (item 6b)', () => {
  it('MetaChaser tempers OE when the arena is solving the style', () => {
    const hostile = planWith('MetaChaser', -4);
    expect(hostile.OE).toBeLessThan(baseline().OE);
  });

  it('Traditionalist never responds to fashion', () => {
    const hostile = planWith('Traditionalist', -4);
    expect(hostile.OE).toBe(baseline().OE);
  });

  it('Innovator sharpens when the style is counted out', () => {
    const hostile = planWith('Innovator', -4);
    expect(hostile.OE).toBeGreaterThan(baseline().OE);
  });

  it('no response inside the noise band (drift −2)', () => {
    expect(planWith('MetaChaser', -2).OE).toBe(baseline().OE);
  });

  it('no inflation-chasing on positive drift', () => {
    expect(planWith('MetaChaser', 5).OE).toBe(baseline().OE);
  });
});
