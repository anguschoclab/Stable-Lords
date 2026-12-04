// @vitest-environment node
/**
 * Continuous dominance-vendetta scaling (Phase 4.0b).
 *
 * Legacy shape: a flat 25% vendetta chance for Aggressive/Showman/Tactician
 * rivals, gated on the Dominant band — a cliff where a player at score 0.59
 * attracted zero dominance-driven feuds and 0.60 the full pressure.
 *
 * Migrated shape: pressure ramps linearly through the Moderate band —
 *   chance = 0.25 * clamp01((score - 0.2) / 0.4)
 * zero at or below 0.2 (no rng draw consumed, matching legacy neutrality),
 * exactly 0.25 at the Dominant threshold (legacy continuity), capped there
 * (conservative v1 — ultra-dominance does not yet escalate further).
 */
import { describe, it, expect } from 'vitest';
import { vendettaApplies } from '@/engine/ai/intentEngine/predicates';
import { scriptRng } from '@/test/_fixtures/rngStub';
import { makeAiTestRival, makeAiTestState } from '@/test/_fixtures/aiTestState';
import type { IntentContext } from '@/engine/ai/intentEngine/context';

function ctxWith(score: number, personality: string): IntentContext {
  const rival = makeAiTestRival();
  const state = makeAiTestState();
  return {
    rival,
    state,
    personality,
    activeRoster: [],
    injuryCount: 0,
    lungeCount: 0,
    isHazardousWeather: false,
    meta: {},
    metaIsHostile: false,
    seasonWinRate: null,
    // The migrated field — vitest strips types, so this rides the context
    // even before the interface declares it; a legacy implementation that
    // never reads it fails the ramp pins behaviorally.
    playerThreatScore: score,
  } as IntentContext;
}

describe('vendetta dominance scaling — continuous pressure', () => {
  it('ramps pressure inside the Moderate band (score 0.3 → chance 0.0625)', () => {
    // Legacy: Moderate band read zero dominance pressure — rng 0.05 could
    // never trigger. Continuous: 0.25 * (0.1/0.4) = 0.0625 > 0.05 → fires.
    const ctx = ctxWith(0.3, 'Aggressive');
    expect(vendettaApplies(ctx, scriptRng(0.05))).toBe(true);
  });

  it('keeps exact continuity at the Dominant threshold (score 0.6 → 0.25)', () => {
    const ctx = ctxWith(0.6, 'Aggressive');
    expect(vendettaApplies(ctx, scriptRng(0.2))).toBe(true);
    expect(vendettaApplies(ctxWith(0.6, 'Aggressive'), scriptRng(0.3))).toBe(false);
  });

  it('caps at 0.25 for ultra-dominance (score 1.0 does not escalate)', () => {
    // rng 0.3 beats the capped 0.25 — an uncapped linear ramp (0.417) would fire.
    expect(vendettaApplies(ctxWith(1.0, 'Aggressive'), scriptRng(0.3))).toBe(false);
    expect(vendettaApplies(ctxWith(1.0, 'Aggressive'), scriptRng(0.2))).toBe(true);
  });

  it('floors at zero below 0.2 — and consumes no rng draw there', () => {
    // Determinism-texture pin: below the floor the vendetta-prone roll must
    // not happen at all, matching legacy neutrality. A naive always-roll
    // implementation shifts every downstream draw in the shard.
    let draws = 0;
    const counting = { ...scriptRng(0.01), next: () => (draws++, 0.01) };
    expect(vendettaApplies(ctxWith(0.1, 'Aggressive'), counting as never)).toBe(false);
    expect(draws).toBe(0);
  });

  it('keeps the personality gate — non-prone owners never dominance-vendetta', () => {
    for (const personality of ['Methodical', 'Pragmatic', 'Greedy']) {
      expect(vendettaApplies(ctxWith(1.0, personality), scriptRng(0.01))).toBe(false);
    }
  });

  it('a mid-Moderate score does not fire on a high roll', () => {
    // score 0.3 → chance 0.0625; rng 0.10 is above it — the ramp is pressure,
    // not a guarantee.
    expect(vendettaApplies(ctxWith(0.3, 'Aggressive'), scriptRng(0.1))).toBe(false);
  });
});
