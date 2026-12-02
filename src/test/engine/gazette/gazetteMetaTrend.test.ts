/**
 * Item 6c — surfacing the emergent meta in the weekly gazette.
 *
 * The meta-drift system steers AI recruitment and planning, but the player
 * never sees it — the emergent layer is invisible, so its consequences read
 * as arbitrary RNG. The gazette is the established channel for world-state
 * commentary; when a style is meaningfully rising or declining the paper
 * should say so, in the same language the crowd would use.
 *
 * Thresholds: drift is clamped ±10; ±2 is the first band the AI adaptation
 * coefficients react to meaningfully, so commentary starts there. Flat or
 * absent meta emits nothing — the gazette should not cry meta every week.
 */
import { describe, it, expect } from 'vitest';
import { generateWeeklyGazette } from '@/engine/gazette/gazetteFactory';
import { createDefaultMeta } from '@/engine/analytics/metaDrift';
import { FightingStyle } from '@/types/shared.types';

const baseArgs = {
  fights: [],
  mood: 'Festive' as const,
  week: 12,
  graveyard: [],
};

describe('gazette meta-trend surfacing (item 6c)', () => {
  it('names a strongly rising style in the body', () => {
    const meta = createDefaultMeta();
    meta[FightingStyle.LungingAttack] = 5;
    const story = generateWeeklyGazette({ ...baseArgs, meta } as never);
    expect(story.body).toMatch(/lunger/i);
  });

  it('names a strongly declining style in the body', () => {
    const meta = createDefaultMeta();
    meta[FightingStyle.TotalParry] = -4;
    const story = generateWeeklyGazette({ ...baseArgs, meta } as never);
    expect(story.body).toMatch(/total-parry/i);
  });

  it('stays silent when the meta is flat', () => {
    const flat = generateWeeklyGazette({ ...baseArgs, meta: createDefaultMeta() } as never);
    const none = generateWeeklyGazette({ ...baseArgs } as never);
    // Flat meta must not add meta commentary — identical or near-identical body
    // modulo rng-stable generation (same seed path, so bodies should match).
    expect(flat.body).toBe(none.body);
  });

  it('does not comment on drift below the ±2 band', () => {
    const meta = createDefaultMeta();
    meta[FightingStyle.LungingAttack] = 1;
    const story = generateWeeklyGazette({ ...baseArgs, meta } as never);
    expect(story.body).not.toMatch(/lunger/i);
  });
});
