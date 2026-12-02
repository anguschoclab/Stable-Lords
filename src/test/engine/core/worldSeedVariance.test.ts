/**
 * Initial-world power variance — a living ancient world must open with a
 * power DISTRIBUTION, not a rookie uniform blob. Adjudicated 2026-12-01
 * (plan-45cf62bdf4039e7d): every starting stable minted at catch-up week 0,
 * so game-start worlds contain zero developed veterans — the deeper cause
 * of the year-1 opponent famine measured on seeds 777/31337 (-106/-112
 * fame delta vs the year-2 steady-state -25).
 *
 * The fix: initial stables mint with effective ages spread uniformly across
 * the 0-40 catch-up range, so the opening world already contains the
 * rookies-to-veterans gradient the churn steady-state later maintains.
 */
import { describe, it, expect } from 'vitest';
import { createFreshState } from '@/engine/factories/gameStateFactory';
import { populateInitialWorld } from '@/engine/core/worldSeeder';
import { ATTRIBUTE_KEYS } from '@/types/shared.types';
import type { Warrior } from '@/types/warrior.types';

const tot = (w: Warrior) => ATTRIBUTE_KEYS.reduce((s, k) => s + w.attributes[k], 0);

describe('populateInitialWorld — opening power variance (adjudicated)', () => {
  const state = populateInitialWorld(createFreshState('12345'), 12345);
  const stableMeans = (state.rivals ?? []).map(
    (r) => r.roster.reduce((s, w) => s + tot(w), 0) / Math.max(1, r.roster.length)
  );

  it('stable power spreads across a wide rookie-to-veteran gradient', () => {
    const min = Math.min(...stableMeans);
    const max = Math.max(...stableMeans);
    // Uniform 0-40 catch-up spread across ~90 stables: the weakest stables
    // sit near rookie baseline (~70-80 with template bias), the strongest
    // near the +40 cap (~110+). Pre-fix every stable clusters within a few
    // points of rookie baseline — spread must be wide, not token.
    expect(max - min).toBeGreaterThanOrEqual(20);
  });

  it('the world median sits meaningfully above rookie baseline', () => {
    const sorted = [...stableMeans].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)]!;
    // Mean catch-up 20 over a 70-ish base → median around 90. Pre-fix the
    // median is the rookie baseline itself (~71-75 with bias variance).
    expect(median).toBeGreaterThanOrEqual(82);
  });

  it('the gradient populates both ends — some true rookies, some real veterans', () => {
    const rookies = stableMeans.filter((m) => m < 80).length;
    const veterans = stableMeans.filter((m) => m > 100).length;
    // Uniform spread: roughly a quarter of stables in each tail. Loose
    // floors — the shape matters, not exact quartiles.
    expect(rookies).toBeGreaterThanOrEqual(8);
    expect(veterans).toBeGreaterThanOrEqual(8);
  });
});
