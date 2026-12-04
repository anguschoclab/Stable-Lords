/**
 * Centralized Economy Constants for Stable Lords
 * Ensures parity between Player and AI economic calculations
 */
import { clamp } from '@/utils/math';

// ─── Base Economy ─────────────────────────────────────────────────────────
/**
 * Starting treasury for new stables
 */
export const STARTING_TREASURY = 500;

/**
 * Fight purse (base payment for a bout)
 */
export const FIGHT_PURSE = 90;

/**
 * Win bonus (additional payment for winning)
 */
export const WIN_BONUS = 35;

/**
 * Fame dividend (fame-to-gold conversion rate)
 */
export const FAME_DIVIDEND = 0.5;

/**
 * Warrior upkeep base cost
 */
export const WARRIOR_UPKEEP_BASE = 60;

/**
 * Fame premium multiplier for upkeep (gold per fame point)
 */
export const FAME_UPKEEP_MULTIPLIER = 1.5;

/**
 * Training cost per session
 */
export const TRAINING_COST = 20;

/**
 * Scout cost per action
 */
export const SCOUT_COST = 25;

// ─── Bankruptcy ───────────────────────────────────────────────────────────
/**
 * Bankruptcy threshold (treasury below this triggers bankruptcy)
 */
export const BANKRUPTCY_THRESHOLD = -500;

/**
 * Weeks a freshly minted stable (incl. bankruptcy successors) is shielded
 * from the weekly bankruptcy check. New stables bleed treasury while their
 * roster ramps into bookings — without a grace window the world churns
 * through a treadmill of instant-failure successor stables.
 */
export const BANKRUPTCY_GRACE_WEEKS = 13;

export const MIN_BANKRUPTCY_ROSTER = 2;

export const DEBT_FLOOR = -800;

export const EMERGENCY_LOAN = 300;

export const IDLE_STIPEND = 25;

/**
 * League subsidy — the league underwrites part of an AI stable's
 * purse-vs-upkeep gap so young stables ramp instead of instantly folding.
 * The caller scales it by world pressure (full at/below the rival floor,
 * fading to zero at the soft cap) — see `stipendScale` on the economy input.
 */
export const LEAGUE_SUBSIDY_RATE = 0.65;
/** League-subsidy wealth phasing (Phase 5.0 adjudication): full subsidy at
 * or below the floor treasury, linear fade to zero at the ceiling. The
 * subsidy is a young-stable trampoline, not a permanent entitlement —
 * measured 86/90 rivals drawing including 8-10k treasuries pre-change. */
export const LEAGUE_SUBSIDY_TREASURY_FLOOR = 1000;
export const LEAGUE_SUBSIDY_TREASURY_CEILING = 5000;

// ─── AI Treasury Thresholds ───────────────────────────────────────────────
/**
 * AI economic behavior thresholds
 */
export const AI_TREASURY_THRESHOLDS = {
  POVERTY: 100,
  LOW: 200,
  MODERATE: 300,
  HEALTHY: 500,
  WEALTHY: 800,
  RICH: 1000,
  VERY_RICH: 1200,
  ELITE: 1500,
} as const;

// ─── Weather Economics ─────────────────────────────────────────────────────
/**
 * Weather-related economic modifiers
 */
export const WEATHER_ECONOMICS = {
  MANA_SURGE_GIFT: 250,
  PATRONAGE_THRESHOLD: 40,
  PATRONAGE_DIVISOR: 10,
  PATRONAGE_MULTIPLIER: 25,
  SWELTERING_PREMIUM: 5,
  BLIZZARD_PREMIUM: 10,
} as const;

// ─── Matchmaking Scores ───────────────────────────────────────────────────
/**
 * Matchmaking scoring constants
 */
export const MATCHMAKING_SCORE_CONSTANTS = {
  BASE_SCORE: 100,
  RIVALRY_HIGH_BONUS: 200,
  RIVALRY_LOW_BONUS: 50,
  VENDETTA_BONUS: 300,
  STYLE_MATCH_BONUS: 20,
  CHALLENGE_BONUS: 500,
  AVOID_PENALTY: -500,
  RECOVERY_PENALTY: -200,
} as const;

// ─── Trainer Economics ───────────────────────────────────────────────────
/**
 * Trainer weekly salary by tier
 */
export const TRAINER_WEEKLY_SALARY: Record<string, number> = {
  Novice: 10,
  Seasoned: 25,
  Master: 75,
};

/**
 * Fallback salary when trainer tier is not found in TRAINER_WEEKLY_SALARY
 */
export const TRAINER_SALARY_FALLBACK = 35;

// ─── Income Scaling ────────────────────────────────────────────────────────
/**
 * Fame at/above which the purse multiplier stops growing.
 * Keeps legend payouts bounded. Raised 60 -> 100 (plan item 3): the 60 cap
 * meant veterans earned nothing more per fight while upkeep kept scaling —
 * the mid-game squeeze. Marginal purse per fame now stays positive through
 * the veteran band.
 */
export const FAME_PURSE_CAP = 100;

/**
 * Divisor that converts capped fame into the purse multiplier.
 * fameMult = 1 + min(fame, FAME_PURSE_CAP) / FAME_PURSE_DIVISOR.
 * With cap=60 and divisor=60, fame 0→1.0x and fame 60→2.0x.
 */
export const FAME_PURSE_DIVISOR = 60;

/**
 * Arena-tier purse/win multipliers. Tier 1 = common (no bonus),
 * tier 2 = prestigious, tier 3 = special event.
 */
export const ARENA_TIER_PURSE_MULT: Record<1 | 2 | 3, number> = {
  1: 1.0,
  2: 1.5,
  3: 2.25,
};

/**
 * Inputs for a single fight's payout.
 */
export interface FightEconomicsInput {
  /** Fame of the player's warrior in this bout. */
  fame: number;
  /** Tier of the arena the bout was fought in (defaults handled by caller). */
  arenaTier: 1 | 2 | 3;
  /** Whether the player's warrior won. */
  won: boolean;
}

/**
 * Pure scaler: maps a single fight's (fame, tier, result) to its payout.
 * Base case (fame 0, tier 1) returns exactly FIGHT_PURSE / WIN_BONUS so the
 * early game is unchanged.
 */
export function computeFightEconomics(input: FightEconomicsInput): {
  purse: number;
  winBonus: number;
} {
  const cappedFame = clamp(input.fame, 0, FAME_PURSE_CAP);
  const fameMult = 1 + cappedFame / FAME_PURSE_DIVISOR;
  const tierMult = ARENA_TIER_PURSE_MULT[input.arenaTier] ?? 1.0;
  const purse = Math.round(FIGHT_PURSE * fameMult * tierMult);
  const winBonus = input.won ? Math.round(WIN_BONUS * fameMult * tierMult) : 0;
  return { purse, winBonus };
}
