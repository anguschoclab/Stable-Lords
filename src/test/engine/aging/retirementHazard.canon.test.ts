/**
 * Retirement hazard shape — plan item 10, pass-3 mandate: pin the SHAPE of
 * the hazard function, not just mean outcomes.
 *
 * The defect: the weekly compounding hazard. `checkForcedRetirement` rolls
 * EVERY WEEK at ((age − 26) / 6) × 0.15 — weekly 7.5% at age 29 compounds
 * to ~98%/yr. The retirement window is a cliff edge: warriors who reach 27
 * are gone within a year or two with near certainty, so retirement ages
 * cluster instead of spreading, and the career-length distribution is
 * bimodal (die young or fall off the cliff at 27).
 *
 * Canon shape: veteran warriors fight into their late 20s and early 30s
 * with meaningful probability — the window should be a ramp a warrior can
 * descend over years, with a real spread of exit ages. These specs pin
 * annualized survival through the window, derived from the weekly hazard
 * by exact compounding: annual survival = ∏(1 − h_week).
 */
import { describe, it, expect } from 'vitest';
import { checkForcedRetirement } from '@/engine/aging';
import { WARRIOR_AGING } from '@/constants/aging/aging';

/** Empirical weekly hazard at an exact age — mean retirement rate over N seeded rolls. */
function weeklyHazard(age: number, trials = 4000): number {
  let hits = 0;
  for (let i = 0; i < trials; i++) {
    let idx = 0;
    const rng = { next: () => ((i * 2654435761 + idx++ * 40503) % 100000) / 100000 };
    const r = checkForcedRetirement(age, false, rng as never, 'probe', false);
    if (r.retired) hits++;
  }
  return hits / trials;
}

/** Annualized survival probability through a full year lived at the given hazard. */
function annualSurvival(age: number): number {
  const h = weeklyHazard(age);
  return Math.pow(1 - h, 52);
}

describe('retirement hazard shape (item 10)', () => {
  it('age 28: annual survival is meaningful — at least 25% of warriors fight through the year', () => {
    // Canon: a 28-year-old veteran is not yet at the cliff edge. Current
    // shape: weekly 5% compounds to ~7% annual survival — the defect.
    expect(annualSurvival(28)).toBeGreaterThanOrEqual(0.25);
  });

  it('age 30: annual survival stays positive — some warriors fight into their 30s', () => {
    expect(annualSurvival(30)).toBeGreaterThanOrEqual(0.05);
  });

  it('the hazard is still a ramp — age 31 is meaningfully more dangerous than age 27', () => {
    const h27 = weeklyHazard(27);
    const h31 = weeklyHazard(31);
    expect(h31).toBeGreaterThan(h27 * 2);
  });

  it('the hard cap is unchanged — retirement is guaranteed at FORCED_RETIREMENT_MAX', () => {
    const rng = { next: () => 0.999 };
    const r = checkForcedRetirement(WARRIOR_AGING.FORCED_RETIREMENT_MAX, false, rng as never, 'probe', false);
    expect(r.retired).toBe(true);
  });

  it('unconditional veteran presence: a meaningful share of window-entrants fight into their 30s', () => {
    // Item 10c blind-spot closure. The conditional floors above can pass
    // while the window is degenerate: at WEEKLY_HAZARD_MAX 0.075 only 1.9%
    // of warriors entering at 27 ever reach 30 — canon veterans in their
    // 30s effectively do not exist. Compound the exact weekly hazards:
    // P(reach 30) = annualSurvival(27) × annualSurvival(28) × annualSurvival(29).
    const reach30 = annualSurvival(27) * annualSurvival(28) * annualSurvival(29);
    expect(reach30).toBeGreaterThanOrEqual(0.05);
  });
});
