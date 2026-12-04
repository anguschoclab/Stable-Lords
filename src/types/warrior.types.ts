import {
  FightingStyle,
  STYLE_DISPLAY_NAMES,
  STYLE_ABBREV,
  type Attributes,
  ATTRIBUTE_KEYS,
  ATTRIBUTE_LABELS,
  ATTRIBUTE_MIN,
  ATTRIBUTE_MAX,
  ATTRIBUTE_TOTAL,
  type BaseSkills,
  type DerivedStats,
  type FightPlan,
  type DeathEvent,
  type WarriorId,
  type StableId,
  type InjuryId,
} from './shared.types';
import { WARRIOR_STATUSES, INJURY_SEVERITIES, INJURY_LOCATIONS } from './enumSources';
import type { AnnualAward } from './state.types';
import type { AvatarGender } from '@/types/avatar.types';
import type { EquipmentLoadout } from '@/data/equipment';

// ─── UI Prop Types ──────────────────────────────────────────────────────────

/**
 * Defines the shape of tag badge props.
 */
export interface TagBadgeProps {
  tag: string;
  type: 'flair' | 'title' | 'injury';
  className?: string;
}

/**
 * Defines the shape of stat badge props.
 */
export interface StatBadgeProps {
  styleName: FightingStyle;
  career?: CareerRecord;
  variant?: 'outline' | 'default' | 'secondary' | 'destructive';
  showFullName?: boolean;
  className?: string;
}

/**
 * Defines the shape of warrior name tag props.
 */
export interface WarriorNameTagProps {
  id?: string;
  name: string;
  /** Earned epithet rendered alongside the name (e.g. "the Red"). */
  epithet?: string;
  isChampion?: boolean;
  injuryCount?: number;
  useCrown?: boolean;
  isDead?: boolean;
}

// ─── Warrior ────────────────────────────────────────────────────────────────

/**
 * Defines the shape of career record.
 */
export interface CareerRecord {
  wins: number;
  losses: number;
  kills: number;
  fame?: number; // 📸 Snapshot fame at year start
  medals?: {
    gold: number;
    silver: number;
    bronze: number;
  };
  /** Tournament-track record (V27): class-bracket entries/results and class
   *  titles — the dossier's "personal records" the articles say to keep. */
  tourneyRecord?: { entries: number; wins: number; losses: number; titles: number };
  /** Per-arena cumulative breakdown. Key = arenaId. */
  byArena?: Record<string, { wins: number; losses: number; kills: number }>;
}

/**
 * Warrior status type.
 */
export type WarriorStatus = (typeof WARRIOR_STATUSES)[number];

/** Injury severity tiers (per Design Bible §Injuries) */
export type InjurySeverity = (typeof INJURY_SEVERITIES)[number];

/** Body locations that can sustain injuries */
export type InjuryLocation = (typeof INJURY_LOCATIONS)[number];

/**
 * Defines the shape of injury data.
 */
export interface InjuryData {
  id: InjuryId;
  name: string;
  description: string;
  severity: InjurySeverity;
  location?: InjuryLocation;
  weeksRemaining: number;
  penalties: Partial<Record<keyof Attributes | keyof BaseSkills, number>>;
  permanent?: boolean;
}

/**
 * Attribute potential type.
 */
export type AttributePotential = Record<keyof Attributes, number>;

/**
 * Per-weapon bout ledger row — the classic "charting" counters:
 * every swing attempted, crit landed, and knockdown caused while wielding
 * the keyed weapon. Persisted on the warrior so players can read the
 * hidden favorite's statistical signature before it is revealed.
 */
export interface WeaponChartEntry {
  /** Attack attempts with this weapon (hits, misses, whiffs, ripostes). */
  swings: number;
  /** Swings that rolled crit damage. */
  crits: number;
  /** Knockdowns inflicted with this weapon. */
  knockdowns: number;
  /** Crits that rolled above-baseline damage — the "extra value" column of the
   *  classic weapon chart. A high critDamages/crits ratio is the signature of
   *  a weapon whose criticals bite deep (favorite candidates). */
  critDamages?: number;
}

/**
 * Defines the shape of warrior favorites.
 */
export interface WarriorFavorites {
  weaponId: string;
  rhythm: { oe: number; al: number };
  /** V24 canon (Pagan): every warrior has a favorite tactic drawn from the
   *  style's possible-favorite set — fires hidden like the favorite weapon. */
  tactic?: string;
  discovered: {
    weapon: boolean;
    rhythm: boolean;
    weaponHints: number;
    rhythmHints: number;
    /** Revealed when the warrior knows which skill they learn fastest
     *  (the derived favorite learn). Optional for legacy saves. */
    learn?: boolean;
    learnHints?: number;
    /** V26 — the favorite tactic joins the shared discovery channel:
     *  epiphany rolls can reveal it like weapon/rhythm. Optional for
     *  legacy saves. */
    tactic?: boolean;
    tacticHints?: number;
  };
  /** Per-weapon performance ledger accumulated across bouts. Keyed by weapon id. */
  chart?: Record<string, WeaponChartEntry>;
}

/**
 * Defines the shape of warrior lineage.
 */
export interface WarriorLineage {
  parentId?: WarriorId;
  stableId?: StableId;
  generation: number;
  pedigree: 'Commoner' | 'Second Generation' | 'Legacy' | 'Noble Blood' | 'Exiled Legend';
  mentorName?: string;
}

/**
 * Defines the shape of warrior.
 */
/** Per-warrior plan-space ledger — the AI's trial-and-error memory.
 *  Keys are canon rhythm cells ("VL/L" … "VH/VH"); see strategyLab.ts. */
export interface StrategyMemory {
  /** Outcome counts per rhythm cell, keyed "VL/L" … "VH/VH". */
  cells: Record<string, { w: number; l: number }>;
  /** Top loss factors recorded from recent bout analyses — the AI's
   *  "why am I losing" ledger, used by the turnaround diagnostics. */
  recentLossFactors?: string[];
}

/** A warrior: attributes, career, hidden factors, and tournament state. */
export interface Warrior {
  /** V24-F4b: reigning tournament-victor status — stamped when the warrior
   *  wins a tier final, entitling their challenges to the tournament-victor
   *  precedence class (canon M1). Lapses silently on retirement/death. */
  tournamentVictorUntil?: { tournamentId: string; week: number; year: number };

  id: WarriorId;
  name: string;
  style: FightingStyle;
  attributes: Attributes;
  potential?: AttributePotential;
  baseSkills?: BaseSkills;
  /** Hidden canonical ±4-per-skill "luckfactor" rolled at creation. Applied in combat
   *  (fighterState), NOT shown in the overview — two identical builds differ in the arena. */
  luckfactor?: BaseSkills;
  /** Hidden −1..+1 "bloodlust" rolled at creation — canon (Assur): some
   *  warriors simply have a higher lust for the kill. Feeds the vitals
   *  roll when this warrior attacks; never displayed. */
  bloodlust?: number;
  /** Fight Equivalents (V27 canon): +1 per arena bout, +1 per odd tournament
   *  round fought — the counter that locks tournament-class membership at
   *  the freeze date. Career W/L stays the full record; FE is the
   *  experience counter the Duel2 class system runs on. */
  fightEquivalents?: number;
  /** Persisted handedness rolled once at creation (style-conditioned —
   *  defensive styles produce more lefties/ambis; ~85/7.5/7.5 baseline).
   *  'ambi-reversed' is the rare canon variant whose primary side is the
   *  left hand instead of the usual right. Ambidextrous (either variant)
   *  grants +1 ATT (canon) and eases dual-wield deftness requirements; the
   *  intro override keeps bout narration deterministic. */
  handedness?: 'right' | 'left' | 'ambidextrous' | 'ambi-reversed';
  derivedStats?: DerivedStats;
  fame: number;
  popularity: number;
  /** Earned epithet suffix (e.g. 'the Red', 'the Crowned') awarded at
   *  coronations, career milestones, retirement honors, and dynastic
   *  succession. `name` stays immutable — display via warriorDisplayName. */
  epithet?: string;
  titles: string[];
  injuries: InjuryData[];
  flair: string[];
  career: CareerRecord;
  champion: boolean;
  plan?: FightPlan;
  /** absoluteWeek the persisted plan was computed for (staleness check). */
  planWeek?: number;
  /** Stable id the persisted plan was computed against (opponent check). */
  planForStableId?: string;
  /** True when the persisted plan is a deliberate decoy — scouting reads it,
   *  but bout resolution always recomputes the real plan. */
  planMasked?: boolean;
  equipment?: EquipmentLoadout;
  status: WarriorStatus;
  age?: number;
  fatigue?: number;
  seasonPoints?: number;
  xp?: number;
  potentialRevealed?: Partial<Record<keyof Attributes, boolean>>;
  /** Skill drilling bonuses — additive flat modifiers on top of attribute-derived baseSkills. Capped at SKILL_DRILL_CAP per skill. */
  skillDrills?: Partial<Record<keyof BaseSkills, number>>;
  /** Arena lessons learned in actual bouts (Arena-93 "learns") — WT-gated
   *  additive skill gains rolled post-bout, distinct from drills. Capped at
   *  LEARN_PER_SKILL_CAP per skill and LEARN_CAREER_CAP per career. */
  learnedSkills?: Partial<Record<keyof BaseSkills, number>>;
  /** Skill-learn capacity spent on attribute training — Arena-93 "trains
   *  burn skills": each +1 attribute gain that crosses a skill breakpoint
   *  consumes that many learn slots for the affected skills, decrementing
   *  the effective LEARN_PER_SKILL_CAP. ST raises landing ≤14 and CN gains
   *  are free (they cross no breakpoints). */
  burnedSkills?: Partial<Record<keyof BaseSkills, number>>;
  deathWeek?: number;
  deathCause?: string;
  deathEvent?: DeathEvent;
  killedBy?: string;
  retiredWeek?: number;
  lastBoutWeek?: number;
  stableId?: StableId;
  favorites?: WarriorFavorites;
  strategyMemory?: StrategyMemory;
  isDead?: boolean;
  dateOfDeath?: string;
  causeOfDeath?: string;
  yearlySnapshots?: Record<number, CareerRecord>;
  awards?: AnnualAward[];
  traits: string[];
  /** Hidden 0–1 aptitude for learning new traits, rolled at birth (like potential). */
  trainability?: number;
  lore?: string;
  origin?: string;
  lineage?: WarriorLineage;
  isStarInvestment?: boolean;
  /** Player-pinned or advisory campaign focus archetype. */
  campaignFocus?: import('@/engine/advisor/types').CampaignFocus;
  /** Deterministic seed for the warrior's portrait. */
  avatarSeed?: number;
  /** Portrait gender — derived from avatarSeed at creation unless chosen. */
  gender?: AvatarGender;
}

// Re-exports for convenience
export {
  FightingStyle,
  STYLE_DISPLAY_NAMES,
  STYLE_ABBREV,
  type Attributes,
  ATTRIBUTE_KEYS,
  ATTRIBUTE_LABELS,
  ATTRIBUTE_MIN,
  ATTRIBUTE_MAX,
  ATTRIBUTE_TOTAL,
  type BaseSkills,
  type DerivedStats,
  type FightPlan,
  type DeathEvent,
};
