/**
 * Aging and Retirement Constants
 * Centralized constants for warrior and trainer aging, retirement, and lifecycle
 */

// ─── Warrior Aging ──────────────────────────────────────────────────────────

/**
 * Warrior aging parameters
 */
export const WARRIOR_AGING = {
  BASE_AGE: 18,
  PENALTY_START: 25,
  PENALTY_INTERVAL: 3,
  FORCED_RETIREMENT_MIN: 26,
  FORCED_RETIREMENT_MAX: 32,
  /** Weekly hazard at the top of the retirement ramp (age MAX−1), before
   *  the guaranteed hard cap. Scales linearly from zero at MIN. Halved
   *  0.15 → 0.075 (plan item 10), then flattened 0.075 → 0.045 (item 10c
   *  adjudication): at 0.075 the window was degenerate — 48% of entrants
   *  exited during their age-27 year and P(reach 30) was 1.9%, so canon
   *  veterans in their 30s did not exist. At 0.045: P(reach 30) ≈ 9%,
   *  P(reach 31) ≈ 2% — veterans exist but stay rare. Turnover cost is
   *  minimal because arena death, not retirement, is the majority exit. */
  WEEKLY_HAZARD_MAX: 0.045,
} as const;

// ─── Trainer Aging ─────────────────────────────────────────────────────────

/**
 * Trainer aging parameters
 */
export const TRAINER_AGING = {
  BASE_AGE: 45,
  RETIREMENT_START: 65,
  DEATH_THRESHOLD: 80,
  WEEKS_PER_YEAR: 52,
} as const;

// ─── Retirement Chances ─────────────────────────────────────────────────────

/**
 * Retirement probability parameters
 */
export const RETIREMENT_CHANCES = {
  BASE: 0.05,
  AGE_INCREMENT: 0.02,
  FAME_DISCOUNT_MAX: 0.1,
  LEGACY_DISCOUNT: 0.05,
  MIN_CHANCE: 0.01,
  WARRIOR_AGE_INCREMENT: 0.05,
} as const;
