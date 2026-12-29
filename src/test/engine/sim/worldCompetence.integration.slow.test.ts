import { describe, it, expect, vi, beforeEach } from 'vitest';
import { runSimulation } from '#scripts/simulation-harness';
import { resetSeededSimHarness } from '@/test/_helpers/seededSimHarness';

vi.mock('@/engine/storage/opfsArchive', () => ({ ...__SHARED_MOCKS.opfsArchive }));

// Split from the multi-seed worldLiveness battery so the two long-running
// probes can occupy parallel vitest workers instead of serializing several
// full-century simulations in one file.
describe('slow invariants — intent/objective coherence', () => {
  beforeEach(resetSeededSimHarness, 120000);

  it('seasonal objectives steer weekly intents', async () => {
    // Objective → servicing-intent vocabulary, mirrored from
    // objectiveServicingIntent. Crisis intents (SURVIVAL/RECOVERY/VENDETTA)
    // legitimately outrank the plan-of-record, so coherence is ratcheted as
    // a floor, not a ceiling.
    const SERVICING: Record<string, ReadonlySet<string>> = {
      CROWN: new Set(['CROWN_CAMPAIGN']),
      TREASURY: new Set(['WEALTH_ACCUMULATION']),
      REBUILD: new Set(['EXPANSION', 'CONSOLIDATION']),
      TOURNAMENT: new Set(['TOURNAMENT_CAMPAIGN']),
    };
    let objWeeks = 0;
    let coherentWeeks = 0;
    // There is deliberately no Master-vs-Novice treasury assertion here. A
    // 16-seed sweep put that median ratio anywhere from 0.3 to 4.7, and it
    // barely moved with AI_COMPETENCE switched off (median 1.09 vs 1.01), so it
    // did not measure competence. Stable tier sets both starting gold and the
    // odds of a Master owner. What competence does change is asserted directly
    // in src/test/engine/ai/competenceBehaviour.test.ts.
    await runSimulation({
      weeks: 104,
      seed: 11,
      logFrequency: 4,
      ignoreBankruptcy: true,
      onWeek: (state) => {
        for (const r of state.rivals ?? []) {
          const obj = r.agentMemory?.seasonObjective;
          const intent = r.agentMemory?.currentIntent;
          if (!obj || !intent) continue;
          objWeeks++;
          if (SERVICING[obj.kind]?.has(intent)) coherentWeeks++;
        }
      },
    });

    // Intent ↔ objective coherence: while a seasonObjective lives,
    // its servicing intent should fire a meaningful share of weeks. Crisis
    // and opportunistic intents legitimately override — measured 0.185,
    // ratcheted at 0.12.
    expect(objWeeks).toBeGreaterThan(1000);
    const coherence = coherentWeeks / objWeeks;
    expect(coherence).toBeGreaterThan(0.12);
  }, 1200000);
});
