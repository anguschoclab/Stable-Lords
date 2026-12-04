/**
 * Organic warrior-intel ratchet — the 3.3-VERIFY production proof (item 3b/3c).
 *
 * The wiring specs (warriorIntelWiring.test.ts) pin that the seams CAN carry
 * the warrior id; this slow-tier probe proves the write path fires ORGANICALLY
 * in a live simulation: rival stables watch public arena fights and accumulate
 * per-warrior intel entries without any test harness injection.
 *
 * Why this tier: unit specs inject dossiers by hand. A dead production fold
 * (e.g. updateDossiers never receiving weekFights, resolution missing every
 * participant) would pass every fast spec while the feature silently never
 * existed in real games — the exact failure class 3.3-VERIFY exists for.
 *
 * Floors are regression guards calibrated on the first measured run
 * (86/91 rivals, 4394 entries) — tune deliberately, never silently re-baseline.
 */
import { describe, it, expect } from 'vitest';
import { runSimulation } from '#scripts/simulation-harness';
import { WARRIOR_INTEL_CAP } from '@/engine/ai/memory/intelDossier';
import type { GameState } from '@/types/state.types';

interface IntelTexture {
  rivals: number;
  rivalsWithIntel: number;
  dossierCount: number;
  totalEntries: number;
  tierTexture: Record<string, number>;
  stDominant: number;
  maxEntriesInOneDossier: number;
}

function measureWorld(state: GameState): IntelTexture {
  let rivalsWithIntel = 0;
  let totalEntries = 0;
  let dossierCount = 0;
  let stDominant = 0;
  let maxEntriesInOneDossier = 0;
  const tierTexture: Record<string, number> = {};
  for (const rival of state.rivals ?? []) {
    const dossiers = rival.agentMemory?.opponentDossiers ?? {};
    let mine = 0;
    for (const d of Object.values(dossiers)) {
      dossierCount++;
      const entries = Object.entries(d.warriorIntel ?? {});
      if (entries.length > 0) {
        mine += entries.length;
        if (entries.length > maxEntriesInOneDossier) maxEntriesInOneDossier = entries.length;
        for (const [, e] of entries) {
          tierTexture[e.encumbranceTier] = (tierTexture[e.encumbranceTier] ?? 0) + 1;
          if (e.topAttrs[0] === 'ST') stDominant++;
        }
      }
    }
    if (mine > 0) rivalsWithIntel++;
    totalEntries += mine;
  }
  return {
    rivals: state.rivals?.length ?? 0,
    rivalsWithIntel,
    dossierCount,
    totalEntries,
    tierTexture,
    stDominant,
    maxEntriesInOneDossier,
  };
}

describe('organic warrior intel — slow-tier production proof (3.3-VERIFY)', () => {
  it(
    'a live 26-week world accumulates per-warrior intel across the rival population',
    { timeout: 600_000 },
    async () => {
      const result = (await runSimulation({
        weeks: 26,
        seed: 31337,
        logFrequency: 0,
      } as never)) as { finalState: GameState };
      const state = result.finalState;
      const m = measureWorld(state);
      console.log('[intel-texture]', JSON.stringify(m));
      // Calibration artifact — vitest's threads pool swallows console output
      // in piped mode; the file guarantees the measurement is inspectable.
      const { writeFileSync, mkdirSync } = await import('node:fs');
      mkdirSync('scripts/out', { recursive: true });
      writeFileSync('scripts/out/intel-texture.json', JSON.stringify(m, null, 2));

      // Write path alive — floors derived from the first calibrated
      // measurement (seed 31337, 26 weeks, 2026-12-01): 86/91 rivals with
      // intel, 4394 entries, HEAVY+OVER 976 (22%), ST-dominant 1131 (26%).
      // Floors sit far below measured but a dead write path scores zero.
      expect(m.dossierCount).toBeGreaterThan(0);
      expect(m.rivalsWithIntel).toBeGreaterThanOrEqual(Math.floor(m.rivals * 0.5));
      expect(m.totalEntries).toBeGreaterThanOrEqual(500);
      // Counter-firing surface exists: enough heavily-armored and ST-dominant
      // warriors are intel'd that the 3c counters meaningfully shape live plans.
      const heavySurface = (m.tierTexture['HEAVY'] ?? 0) + (m.tierTexture['OVER'] ?? 0);
      expect(heavySurface).toBeGreaterThanOrEqual(100);
      expect(m.stDominant).toBeGreaterThanOrEqual(200);
      // Memory bound holds in production — stalest-first eviction never
      // lets a dossier exceed the cap, no matter how many warriors are seen.
      expect(m.maxEntriesInOneDossier).toBeLessThanOrEqual(WARRIOR_INTEL_CAP);
    }
  );
});
