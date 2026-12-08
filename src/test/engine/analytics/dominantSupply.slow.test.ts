/**
 * Dominant-player supply ratchet — the rival-AI remediation campaign's
 * permanent regression guard (plan-45cf62bdf4039e7d item 1.4).
 *
 * Runs the elite-scenario harness (forced-dominant player roster) for one
 * in-game year and ratchets the structural repairs against their measured
 * post-fix values, with wide margins for legitimate tuning drift:
 *
 *  - Power curve (2.0): world median attribute total must CLIMB with world
 *    age — pre-fix it pinned at ~71 forever because bankruptcy successors
 *    minted at catch-up 0. Measured post-fix: 110 at week 52. Floor 95.
 *  - Opponent diversity (1.1/1.2): measured 13–14 unique opponents and 0%
 *    repeat rate across seeds 777/31337/12345. Floors far above the
 *    pre-campaign pathology (5–7 unique, 13% repeats, 79% intra-stable spam).
 *  - Same-stable exclusion (1.1): zero intra-stable offers, ever.
 *
 * Thresholds are regression floors, not design targets — tune deliberately
 * when the world shape changes, never silently re-baseline.
 */
import { describe, it, expect } from 'vitest';
import { runSimulation } from '../../../../scripts/simulation-harness';
import { createFreshState } from '@/engine/factories/gameStateFactory';
import { populateInitialWorld } from '@/engine/core/worldSeeder';
import { applyCouncilDecisions } from '@/engine/advisor/applyCouncilPlan';
import { computeWarriorStats } from '@/engine/warrior/skillCalc';
import { createOfferFunnelTracker } from '@/engine/analytics/offerFunnel';
import type { GameState, Warrior } from '@/types/state.types';

const ELITE_ATTRS = [
  { ST: 21, CN: 13, SZ: 12, WT: 17, WL: 21, SP: 13, DF: 11 },
  { ST: 17, CN: 15, SZ: 10, WT: 19, WL: 19, SP: 15, DF: 15 },
  { ST: 19, CN: 17, SZ: 14, WT: 15, WL: 21, SP: 11, DF: 13 },
  { ST: 15, CN: 13, SZ: 9, WT: 21, WL: 17, SP: 17, DF: 17 },
];

/** Mirrors scripts/offer-funnel-diag.ts — keep in sync deliberately. */
function injectEliteRoster(state: GameState): GameState {
  const roster = state.roster.map((w: Warrior, i: number) => {
    const attrs = ELITE_ATTRS[i % ELITE_ATTRS.length]!;
    const { baseSkills, derivedStats } = computeWarriorStats(attrs, w.style);
    return {
      ...w,
      attributes: { ...attrs },
      baseSkills,
      derivedStats,
      fame: 120 + i * 30,
      career: { ...w.career, wins: 28 + i * 4, losses: 5, kills: 2 },
    };
  });
  return { ...state, roster, fame: Math.max(state.fame ?? 0, 200) };
}

describe('dominant-player supply — slow-tier ratchet (1.4)', () => {
  it(
    'elite year-1 world: power curve climbs, opponents diverse, zero stablemate spam',
    { timeout: 600_000 },
    async () => {
      const tracker = createOfferFunnelTracker();
      const initialState = injectEliteRoster(
        populateInitialWorld(createFreshState('12345'), 12345)
      );
      await runSimulation({
        weeks: 52,
        seed: 12345,
        logFrequency: 0,
        initialState,
        playerDecisions: applyCouncilDecisions,
        onWeek: (state) => tracker.observe(state),
      });
      const s = tracker.summary();
      const dom = s.bands.Dominant;
      expect(dom.weeks).toBeGreaterThan(0);

      // Power curve — the 2.0 structural repair. Compare the curve's end
      // against its start rather than absolute constants: the climb is the
      // invariant, the magnitudes are tuning.
      // RECALIBRATED 2026-12-01 for the adjudicated world-seed variance
      // (BACKLOG §3): opening stables mint with effective ages spread across
      // the 0-40 catch-up range, so the week-1 world is a rookie-to-veteran
      // gradient — median ~88-91 measured — not the uniform rookie blob
      // (~70) this pin originally encoded. The structural invariant is now:
      // the opening sits BELOW the veteran equilibrium and the curve still
      // climbs as churn recycles the population through world-age mints.
      const curve = s.powerCurve;
      const early = curve.find((p) => p.absoluteWeek <= 4)?.medianTot ?? 0;
      const late = curve[curve.length - 1]?.medianTot ?? 0;
      expect(early).toBeLessThanOrEqual(95); // opening gradient, measured 88-91
      expect(late).toBeGreaterThanOrEqual(95); // measured 110 — floor wide
      expect(late).toBeGreaterThan(early + 10); // the climb itself

      // Supply diversity — measured 13–14 unique / 0% repeats across three
      // seeds; floors sit far above the pre-campaign pathology.
      expect(dom.uniqueOpponents).toBeGreaterThanOrEqual(8);
      expect(dom.repeatRate).toBeLessThanOrEqual(0.15);
      expect(dom.crossOffersCreated).toBeGreaterThanOrEqual(100);

      // Same-stable exclusion — hard zero, no margin.
      expect(dom.intraOffersCreated).toBe(0);
    }
  );
});
