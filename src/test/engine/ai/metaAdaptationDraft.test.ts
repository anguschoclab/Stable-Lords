/**
 * Item 6a — personality-typed meta adaptation on the PRIMARY draft path.
 *
 * The dormant layer: `ADAPTATION_STYLE_PICKERS` encodes how each owner
 * archetype reacts to the shifting meta (MetaChaser rides rising styles,
 * Traditionalist ignores fashion, Innovator seeks the counter-meta,
 * Opportunist dabbles) — but it fires only on the pool-empty fallback in
 * generateAIRecruit. The PRIMARY draft path (`scoreCandidate` in
 * recruitmentWorker) applies `drift * 5` uniformly to every owner, so a
 * Traditionalist and a MetaChaser respond identically to fashion — the
 * emergent-meta system has no teeth where it matters.
 *
 * These specs pin adaptation-typed scoring on the primary path, using the
 * end-to-end processRecruitment harness with identical pools and meta.
 */
import { describe, it, expect } from 'vitest';
import { processRecruitment } from '@/engine/ai/workers/recruitmentWorker';
import { SeededRNG } from '@/utils/random';
import { makeRival, makeOwner, makeTestRecruit } from '@/test/_fixtures/factories';
import type { PoolWarrior } from '@/engine/recruitment/recruitment';
import type { RivalStableData } from '@/types/state.types';
import type { StyleMeta } from '@/engine/analytics/metaDrift';
import { FightingStyle } from '@/types/shared.types';

const RISING = FightingStyle.LungingAttack;
const FALLING = FightingStyle.BashingAttack;

/** Meta where RISING trends hard up and FALLING craters. */
const META: StyleMeta = {
  [RISING]: 4,
  [FALLING]: -4,
} as StyleMeta;

const recruit = (id: string, style: FightingStyle): PoolWarrior =>
  makeTestRecruit({
    id: id as never,
    name: `Recruit ${id}`,
    tier: 'Promising' as never,
    cost: 100,
    age: 19,
    style,
    addedWeek: 1,
  });

function draftWith(adaptation: string, meta: StyleMeta | undefined) {
  const rival: RivalStableData = makeRival({
    owner: makeOwner({ personality: 'Pragmatic' as never, metaAdaptation: adaptation as never }),
    roster: [],
    treasury: 5000,
  } as never);
  return processRecruitment({
    rival,
    pool: [recruit('falling', FALLING), recruit('rising', RISING)],
    week: 5,
    rng: new SeededRNG(1),
    isMajorDraftWeek: false,
    meta,
  } as never);
}

describe('meta-adaptation on the primary draft path (item 6a)', () => {
  it('MetaChaser drafts the meta-rising style over an identical falling one', () => {
    const out = draftWith('MetaChaser', META);
    expect(out.updatedRival.roster[0]?.name).toBe('Recruit rising');
  });

  it('Traditionalist is meta-invariant — same pick whether the style is rising or hated', () => {
    const favorable = draftWith('Traditionalist', META);
    const inverted = draftWith('Traditionalist', {
      [RISING]: -4,
      [FALLING]: 4,
    } as StyleMeta);
    expect(favorable.updatedRival.roster[0]?.name).toBe(inverted.updatedRival.roster[0]?.name);
  });

  it('Innovator prefers the counter-meta — drafts the falling style the crowd has abandoned', () => {
    const out = draftWith('Innovator', META);
    expect(out.updatedRival.roster[0]?.name).toBe('Recruit falling');
  });
});
