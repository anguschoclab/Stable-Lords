/**
 * Retirement hazard shape — plan item 10, seasonal-accrual migration.
 *
 * Shape history: the original weekly-compounding hazard made the window a
 * cliff (98%/yr attrition at 29). Item 10 first halved then flattened the
 * weekly hazard (0.045 max) and pinned annualized survival floors. The
 * seasonal migration (item 10a) moves the probabilistic roll itself to
 * season boundaries: warriors always complete a season once it starts,
 * careers end between seasons — canon exit texture — and the weekly
 * compounding anxiety disappears entirely.
 *
 * The seasonal hazard preserves the tuned annualized curve exactly:
 *   h_season(a) = 1 − (1 − h_week(a))^13        (13 weeks per season)
 *   h_week(a)   = ((a − MIN) / (MAX − MIN)) × WEEKLY_HAZARD_MAX
 * giving the plan-9d365900c712131b table: 27→0.093, 28→0.178, 29→0.256,
 * 30→0.327, 31→0.392. Annual survival compounds over 4 seasons.
 *
 * These specs pin: the seasonal fractions themselves, the compounding
 * floors, mid-season silence (probabilistic retirement is impossible
 * off-boundary AND consumes no RNG), and the hard cap's indifference to
 * season position.
 */
import { describe, it, expect } from 'vitest';
import { checkForcedRetirement } from '@/engine/aging';
import { WARRIOR_AGING } from '@/constants/aging/aging';

/** Empirical seasonal hazard at an exact age — mean retirement rate over N seeded rolls at a season boundary. */
function seasonalHazard(age: number, trials = 4000): number {
  let hits = 0;
  for (let i = 0; i < trials; i++) {
    let idx = 0;
    const rng = { next: () => ((i * 2654435761 + idx++ * 40503) % 100000) / 100000 };
    const r = checkForcedRetirement(age, false, rng as never, 'probe', { isSeasonBoundary: true });
    if (r.retired) hits++;
  }
  return hits / trials;
}

/** Annualized survival through a full year lived at the given seasonal hazard — 4 rolls per year. */
function annualSurvival(age: number): number {
  const h = seasonalHazard(age);
  return Math.pow(1 - h, 4);
}

describe('retirement hazard shape — seasonal accrual (item 10a)', () => {
  it('the seasonal fractions match the tuned-curve table', () => {
    // The migration's core invariant: the annualized curve is preserved
    // exactly when weekly compounding is replaced by one seasonal roll.
    // h_season(a) = 1 − (1 − h_week(a))^13 at WEEKLY_HAZARD_MAX 0.045.
    expect(seasonalHazard(27)).toBeCloseTo(0.093, 1);
    expect(seasonalHazard(28)).toBeCloseTo(0.178, 1);
    expect(seasonalHazard(29)).toBeCloseTo(0.256, 1);
    expect(seasonalHazard(30)).toBeCloseTo(0.327, 1);
    expect(seasonalHazard(31)).toBeCloseTo(0.392, 1);
  });

  it('age 28: annual survival is meaningful — at least 25% of warriors fight through the year', () => {
    expect(annualSurvival(28)).toBeGreaterThanOrEqual(0.25);
  });

  it('age 30: annual survival stays positive — some warriors fight into their 30s', () => {
    expect(annualSurvival(30)).toBeGreaterThanOrEqual(0.05);
  });

  it('the hazard is still a ramp — age 31 is meaningfully more dangerous than age 27', () => {
    expect(seasonalHazard(31)).toBeGreaterThan(seasonalHazard(27) * 2);
  });

  it('unconditional veteran presence: a meaningful share of window-entrants fight into their 30s', () => {
    // Blind-spot closure (item 10c): P(reach 30) compounds the full years
    // lived at 27, 28, 29 — the seasonal migration preserves the 9.4%
    // flattened-hazard reach by construction.
    const reach30 = annualSurvival(27) * annualSurvival(28) * annualSurvival(29);
    expect(reach30).toBeGreaterThanOrEqual(0.05);
  });

  it('mid-season silence: the probabilistic roll never fires off-boundary, even at maximum hazard', () => {
    // Warriors always complete a season once it starts — a 31-year-old at
    // the top of the ramp with the worst possible luck still cannot be
    // retired probabilistically on a non-boundary week.
    const rng = { next: () => 0.0 };
    const r = checkForcedRetirement(31, false, rng as never, 'probe');
    expect(r.retired).toBe(false);
  });

  it('mid-season silence is free: no RNG is consumed when off-boundary', () => {
    // Determinism discipline: gating must skip the draw entirely, not draw
    // and discard — otherwise every week still consumes aging RNG and the
    // migration changes nothing structural about consumption order.
    let draws = 0;
    const rng = { next: () => (draws++, 0.5) };
    checkForcedRetirement(31, false, rng as never, 'probe');
    expect(draws).toBe(0);
  });

  it('the hard cap is indifferent to season position — retirement is guaranteed at FORCED_RETIREMENT_MAX', () => {
    // The cap is a safety property, not a probability: minted-old edge
    // cases must not fight weeks of bouts past MAX waiting for a boundary.
    const rng = { next: () => 0.999 };
    expect(
      checkForcedRetirement(WARRIOR_AGING.FORCED_RETIREMENT_MAX, false, rng as never, 'probe')
        .retired
    ).toBe(true);
    expect(
      checkForcedRetirement(WARRIOR_AGING.FORCED_RETIREMENT_MAX, false, rng as never, 'probe', {
        isSeasonBoundary: true,
      }).retired
    ).toBe(true);
  });

  it('champion deference ports to the seasonal roll — the crown still keeps veterans fighting', () => {
    const rng = { next: () => 0.0 };
    const r = checkForcedRetirement(31, false, rng as never, 'probe', {
      isChampion: true,
      isSeasonBoundary: true,
    });
    expect(r.retired).toBe(false);
  });
});
