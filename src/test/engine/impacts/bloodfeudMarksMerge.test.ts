// @vitest-environment node
/**
 * Regression pin: bloodfeudMarks must survive mergeImpacts.
 *
 * Defect found 2026-12-04 via the V24 claim-texture probe: 500 kills in a
 * 40-week organic world, zero live bloodfeud marks at any week boundary.
 * Root cause: mergeImpacts silently drops any impact field absent from
 * MERGE_CONFIG (`if (!config) continue`), and bloodfeudMarks was never
 * registered — every kill's feud entitlement died in the merge before
 * reaching application. The bloodfeud bid emitter and the V24-F1 bloodfeud
 * claim class both read state.bloodfeudMarks, so the whole mechanic was
 * inert in production.
 */
import { describe, it, expect } from 'vitest';
import { mergeImpacts } from '@/engine/impacts';
import type { BloodfeudMark } from '@/types/state.types';

const mark = (killer: string, owed: string): BloodfeudMark => ({
  killerWarriorId: killer as never,
  killerStableId: 'killer-stable',
  owedStableId: owed,
  expiresWeek: 14,
});

describe('mergeImpacts — bloodfeudMarks survival', () => {
  it('a single impacts bloodfeudMarks survive the merge', () => {
    const merged = mergeImpacts([{ bloodfeudMarks: [mark('k1', 'stable-a')] }]);
    expect(merged.bloodfeudMarks).toHaveLength(1);
    expect(merged.bloodfeudMarks?.[0]?.killerWarriorId).toBe('k1');
  });

  it('marks from multiple impacts concatenate (dedupe is the apply-side contract)', () => {
    const merged = mergeImpacts([
      { bloodfeudMarks: [mark('k1', 'stable-a')] },
      { bloodfeudMarks: [mark('k2', 'stable-b'), mark('k3', 'stable-c')] },
    ]);
    expect(merged.bloodfeudMarks).toHaveLength(3);
  });

  it('killEvents regression control — the sibling field that always survived', () => {
    const merged = mergeImpacts([
      { killEvents: [{ id: 'k', victimId: 'v' as never, killerId: 'x' as never, week: 1 }] },
    ]);
    expect(merged.killEvents).toHaveLength(1);
  });
});
