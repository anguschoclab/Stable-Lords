/**
 * Promoter Configuration
 * Tier multipliers, rank requirements, and capacity settings for promoters.
 */

/** Tier-based purse multipliers */
export const TIER_MULTIPLIERS = {
  Local: 1.0,
  Regional: 1.8,
  National: 3.5,
  Legendary: 8.0,
} as const;

/** Tier-based rank requirements (lower = more exclusive) */
export const RANK_REQUIREMENTS = {
  Local: 999,
  Regional: 200,
  National: 80,
  Legendary: 20,
} as const;

/** Personality-based skill gap thresholds for matching */
/**
 * Additive score-window widths in compositeScore points (1.2). compositeScore
 * is additive (fame + winRate×100 + kills×50) — a proportional window excludes
 * nearly the whole world for elite scores while going razor-thin for weak
 * ones. The width is an ADMISSION gate, not a preference: candidate scoring
 * still ranks by proximity, so wide windows only matter when nothing closer
 * exists — exactly the supply-starved tail they exist to rescue. Personality
 * ordering preserved from the legacy proportional constants.
 */
export const PERSONALITY_GAP_WIDTHS = {
  Greedy: 140, // Prefer bigger mismatches (crowd-pleasing blowouts)
  Honorable: 40, // Tight skill parity
  Sadistic: 100, // Default
  Flashy: 100, // Default
  Corporate: 80, // Stable, predictable matches
} as const;
