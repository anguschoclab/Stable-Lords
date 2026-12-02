/**
 * AI roster caps — single source of truth for rival stable sizes.
 * The deliberate personality asymmetry (Aggressive fields larger stables) is
 * preserved, but every consumer now reads the same config.
 */
import type { OwnerPersonality } from '@/types/state.types';
import { AI_GENERATED_RECRUIT_COST } from './world';

/** Soft cap on active roster size — recruitment stops at this. */
export function aiRosterMax(personality?: OwnerPersonality): number {
  return personality === 'Aggressive' ? 10 : 8;
}

/** Floor below which the stable flags `needsRecruit`. */
export function aiRosterMin(personality?: OwnerPersonality): number {
  return personality === 'Aggressive' ? 8 : personality === 'Showman' ? 7 : 6;
}

/** Signing fee for a generated (non-pool) recruit — lives in
 *  `src/constants/world.ts` with the rest of the world-population knobs. */
export { AI_GENERATED_RECRUIT_COST };

// ─── AI economy sinks ───────────────────────────────────────────────────────
// Rival stables previously earned purses with almost nothing to spend them on
// (trait development was free, training capped at 3 slots above treasury 500,
// gear gated at 800–1000). These knobs give wealth something real to buy so
// rival treasuries equilibrate instead of growing linearly forever.

/** Gold paid per trait-development attempt (coaching hours, win or lose). */
export const AI_TRAIT_DEV_COST = 75;

/** Treasury floor — trait development never spends the stable below this. */
export const AI_TRAIT_DEV_RESERVE = 300;

/** Above this treasury the stable runs a premium development program. */
export const AI_TRAIT_DEV_WEALTH_TREASURY = 10_000;

/** Development-appetite multiplier for wealthy stables. */
export const AI_TRAIT_DEV_WEALTH_APPETITE_MULT = 1.5;

/** Treasury below which rivals pay no prestige/facilities upkeep. */
export const AI_PRESTIGE_FREE_TREASURY = 10_000;

/** Weekly prestige upkeep rate on treasury above the free threshold. */
export const AI_PRESTIGE_RATE = 0.04;

/** Hard cap: prestige upkeep never exceeds this fraction of treasury per week. */
export const AI_PRESTIGE_CAP_RATE = 0.05;

/** Max scout reports a rival keeps in `agentMemory.scoutReports` — oldest evict first. */
export const AI_SCOUT_REPORT_CAP = 12;

// ─── Stable-level avoids (canon "avoid team numbers") ──────────────────────
/** A rival stops proposing into a stable it is dominated by: no wins and at
 *  least this many losses on the dossier's recordVs. */
export const AI_STABLE_AVOID_MIN_LOSSES = 3;
/** Personalities that honor a dominated dossier — Aggressive/Showman
 *  stables fight anyone; VENDETTA intent bypasses entirely. */
export const AI_STABLE_AVOID_PERSONALITIES: ReadonlySet<string> = new Set([
  'Pragmatic',
  'Methodical',
  'Tactician',
]);
/** Owner-grudge intensity at which a studious stable avoids the avenger —
 *  canon: avoid teams likely to challenge you (a blood feud is coming). */
export const AI_GRUDGE_AVOID_MIN_INTENSITY = 3;

// ─── Learning-seek targeting (canon: challenge experienced warriors to learn) ─
/** A proposer with fewer than this many career bouts is "young" enough to
 *  deliberately seek experienced opponents for the learning XP. */
export const AI_LEARN_SEEK_MAX_BOUTS = 10;
/** Pairwise score bonus per {@link AI_LEARN_SEEK_GAP_DIVISOR} career bouts the
 *  candidate has over the proposer (scales: bigger gap → bigger pull). */
export const AI_LEARN_SEEK_GAP_DIVISOR = 2;
/** Cap on the learning-seek score bonus. */
export const AI_LEARN_SEEK_CAP = 20;
/** Personalities that book "learning" fights deliberately. */
export const AI_LEARN_SEEK_PERSONALITIES: ReadonlySet<string> = new Set([
  'Methodical',
  'Tactician',
]);
/** Teach-matchup bonus: added to the learning-seek score when the
 *  candidate's style is a strong teacher of the proposer's suspected
 *  favorite learn (canon: fight the textbook you need). */
export const AI_LEARN_TEACH_BONUS = 6;
/** Minimum STYLE_LEARN_WEIGHTS weight that counts as "teaches" a skill. */
export const AI_LEARN_TEACH_WEIGHT_MIN = 5;

// ─── WT training (canon godling doctrine: wit gates arena learning) ──────
/** Below this WT a young warrior is a slow learner — the AI trains wit. */
export const AI_WT_LEARN_FLOOR = 13;
/** Career-bout window where raising WT still pays its learning dividend —
 *  veterans past the window keep their existing focus. */
export const AI_WT_TRAIN_MAX_BOUTS = 15;

// ─── Personality draft weights ────────────────────────────────────────────
// Extended scorer inputs for the unified draft (megaplan): each personality
// buys what it values — Showman pays for Prodigies, Pragmatic hunts value,
// Methodical prefers young prospects, Aggressive prefers ready-now bodies,
// Tactician fills the game plan.

/** Scoring weights a personality applies when drafting recruits. */
interface PersonalityDraftWeights {
  /** Score bonus per recruit tier. */
  tierBonus: Record<string, number>;
  /** Price appetite: score -= cost * priceSensitivity / 100 (higher = thriftier). */
  priceSensitivity: number;
  /** Bonus for free-agent veterans with proven careers. */
  veteranBonus: number;
  /** Bonus when the recruit fights a personality/founder-favored style. */
  styleMatchBonus: number;
  /** Per-warrior penalty for styles already on the roster (roster balance). */
  duplicatePenalty: number;
  /** Bonus per year of youth under 21 (prospect appetite). */
  youthBonusPerYear: number;
  /** Bonus per point of attribute total above 70 (ready-now appetite). */
  readyBonusPerPoint: number;
}

/** Draft scoring weights keyed by owner personality. */
export const PERSONALITY_DRAFT_WEIGHTS: Record<OwnerPersonality, PersonalityDraftWeights> = {
  Aggressive: {
    tierBonus: { Prodigy: 80, Exceptional: 50, Promising: 25, Common: 10 },
    priceSensitivity: 15,
    veteranBonus: 40,
    styleMatchBonus: 30,
    duplicatePenalty: 15,
    youthBonusPerYear: 0,
    readyBonusPerPoint: 2,
  },
  Methodical: {
    tierBonus: { Prodigy: 100, Exceptional: 60, Promising: 35, Common: 5 },
    priceSensitivity: 30,
    veteranBonus: 0,
    styleMatchBonus: 30,
    duplicatePenalty: 15,
    youthBonusPerYear: 8,
    readyBonusPerPoint: 0,
  },
  Showman: {
    tierBonus: { Prodigy: 140, Exceptional: 60, Promising: 15, Common: 0 },
    priceSensitivity: 10,
    veteranBonus: 30,
    styleMatchBonus: 35,
    duplicatePenalty: 15,
    youthBonusPerYear: 0,
    readyBonusPerPoint: 1,
  },
  Pragmatic: {
    tierBonus: { Prodigy: 60, Exceptional: 45, Promising: 30, Common: 15 },
    priceSensitivity: 50,
    veteranBonus: 20,
    styleMatchBonus: 25,
    duplicatePenalty: 20,
    youthBonusPerYear: 0,
    readyBonusPerPoint: 1,
  },
  Tactician: {
    tierBonus: { Prodigy: 100, Exceptional: 55, Promising: 30, Common: 5 },
    priceSensitivity: 35,
    veteranBonus: 15,
    styleMatchBonus: 40,
    duplicatePenalty: 18,
    youthBonusPerYear: 4,
    readyBonusPerPoint: 1,
  },
};

/** Fallback weights when the owner's personality is unset. */
export const DEFAULT_DRAFT_WEIGHTS: PersonalityDraftWeights = PERSONALITY_DRAFT_WEIGHTS.Pragmatic;

/**
 * Meta-adaptation coefficients — how strongly each owner archetype's draft
 * scorer responds to style meta-drift on the PRIMARY draft path
 * (recruitmentWorker scoreCandidate). Mirrors the ADAPTATION_STYLE_PICKERS
 * philosophy table that governs the pool-empty fallback generator:
 *   MetaChaser     — rides rising styles hard
 *   Opportunist    — mild chase (the historical uniform behavior)
 *   Traditionalist — ignores fashion entirely; favored styles decide
 *   Innovator      — negative: seeks the counter-meta the crowd abandons
 * Keyed by MetaAdaptation so a missing/unknown value falls to Opportunist.
 */
export const ADAPTATION_META_DRIFT_COEFF: Record<string, number> = {
  MetaChaser: 10,
  Opportunist: 5,
  Traditionalist: 0,
  Innovator: -5,
};

/** Fraction of normal price sensitivity applied while a stable is at
 *  roster-vacancy pressure (needsRecruit or below its roster floor): the
 *  haggling instinct is quartered, not erased — solvency stays checkBudget's
 *  job, so a desperate stable takes the best body it can afford rather than
 *  the thrift pick. */
export const AI_DRAFT_URGENT_PRICE_SCALE = 0.25;
