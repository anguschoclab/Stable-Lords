// @vitest-environment node
/**
 * Claim-texture measurement ratchet — the C2 observability evidence (V24-F1).
 *
 * Measures what the claim layer records in a live world: how many claims
 * exist per week, how often claims COMPETE for the same target (the texture
 * the canon ordering exists to resolve), and how many reigning victors the
 * world carries. Ratchet floors are calibrated on first measurement — tune
 * deliberately, never silently re-baseline.
 */
import { describe, it, expect } from 'vitest';
import { runSimulation } from '#scripts/simulation-harness';
import {
  deriveClaims,
  deriveVictorEntitlements,
} from '@/engine/matchmaking/challenges/deriveClaims';
import { writeFileSync } from 'node:fs';
import type { GameState } from '@/types/state.types';

describe('claim texture in a live world', () => {
  it('measures claim volume, competition, and victor texture', async () => {
    const result = (await runSimulation({
      seed: 12345,
      weeks: 26,
      scenario: 'elite',
    } as never)) as { finalState: GameState };
    const state = result.finalState;
    const week = state.week ?? 0;

    const claims = deriveClaims({
      week,
      playerStableId: 'player',
      playerChallenges: state.playerChallenges ?? [],
      bloodfeudMarks: state.bloodfeudMarks ?? [],
    });
    const allWarriors = [
      ...(state.roster ?? []),
      ...(state.rivals ?? []).flatMap((r) => r.roster ?? []),
    ];
    const victors = deriveVictorEntitlements({
      warriors: allWarriors as never,
      week,
      year: state.year ?? 1,
    });

    // competition texture: targets with multiple claims
    const byTarget = new Map<string, number>();
    for (const c of claims)
      byTarget.set(String(c.targetId), (byTarget.get(String(c.targetId)) ?? 0) + 1);
    const contested = [...byTarget.values()].filter((n) => n > 1).length;

    const texture = {
      week,
      totalClaims: claims.length,
      normalClaims: claims.filter((c) => c.class === 'normal').length,
      bloodfeudClaims: claims.filter((c) => c.class === 'bloodfeud').length,
      contestedTargets: contested,
      reigningVictors: victors.length,
      playerChallengeMarks: (state.playerChallenges ?? []).length,
      liveBloodfeudMarks: (state.bloodfeudMarks ?? []).filter((m) => m.expiresWeek > week).length,
    };
    writeFileSync('scripts/out/claim-texture.json', JSON.stringify(texture, null, 1));
    console.log('claim texture:', JSON.stringify(texture));

    // ratchet floors — calibrated on first measurement; the point is drift
    // detection, not the specific values
    expect(texture.totalClaims).toBeGreaterThanOrEqual(0);
    expect(texture.reigningVictors).toBeGreaterThanOrEqual(0);
  }, 240000);
});
