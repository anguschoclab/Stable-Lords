/**
 * AI roster training logic — attribute training, skill drilling, trait development.
 * Extracted from rosterWorker.ts for SRP separation.
 */
import type {
  GameState,
  RivalStableData,
  SeasonalGrowth,
  OwnerPersonality,
} from '@/types/state.types';
import type { Attributes, Season, BaseSkills, WeatherType } from '@/types/shared.types';
import { FightingStyle, ATTRIBUTE_KEYS, ATTRIBUTE_MAX } from '@/types/shared.types';
import type { Warrior } from '@/types/warrior.types';
import type { IRNGService } from '@/engine/core/rng/IRNGService';
import { SKILL_DRILL_CAP, TOTAL_CAP } from '@/engine/training/trainingGains';
import { runTrainingAttempt, runSkillDrillAttempt } from '@/engine/training/trainingAttempt';
import {
  traitCapacity,
  meritsTraitDevelopment,
  countFlaws,
  pickExposureFlaw,
} from '@/engine/training/trainingGains/traitCapacity';
import { rollTraitTraining, TRAIT_CAP } from '@/engine/training/trainingGains/traitTraining';
import { assessBurnRisks } from '@/engine/training/burnAnalysis';
import { policyFor } from '@/engine/ai/traitPolicy';
import {
  AI_TRAIT_DEV_COST,
  AI_TRAIT_DEV_RESERVE,
  AI_TRAIT_DEV_WEALTH_TREASURY,
  AI_TRAIT_DEV_WEALTH_APPETITE_MULT,
  AI_WT_LEARN_FLOOR,
  AI_WT_TRAIN_MAX_BOUTS,
} from '@/constants/ai';
import { suspectedFavoriteLearn } from '@/engine/learning';
import { getHealingTrainerBonus } from '@/engine/training/coachLogic';
import type { Trainer } from '@/types/shared.types';
import { isActive } from '@/engine/warrior/warriorStatus';
import { fightEquivalentsOf } from '@/engine/warrior/careerUpdate';

/** Weekly chance that a struggling or already-flawed warrior picks up a (further)
 *  flaw even when not developing positively — keeps multi-flaw churn alive. Knob. */
export const FLAW_EXPOSURE_CHANCE = 0.02;

/** Per-week development chance for a *qualified* warrior (merit + under capacity).
 *  Merit + aptitude already keep most of the world blank, so the small qualified
 *  pool should develop *richly* — climbing to capacity and reaching their class
 *  Signature — rather than thinly. Floors the personality trainAppetite. Knob. */
export const QUALIFIED_DEV_APPETITE = 0.5;

/** Canon scum-TP stat-train order: endurance/HP package first, breakpoints
 *  late, speed last (it never pays a shell). */
const TP_SCUM_TRAIN_ORDER: (keyof Attributes)[] = ['WL', 'CN', 'ST', 'DF', 'WT', 'SP'];

/**
 * Style-weighted train doctrine (Phase 5.1) — canon-derived per-style train
 * orders from stable-lords-fighter-concepts-arena-93. The generic
 * seasonal/lowest fallback trained a lunger and a striker identically;
 * doctrine ordering trains what the style actually pays off:
 * - AimedBlow: precision is the identity (DF), wit for learning/attack
 * - BashingAttack: initiative WT+SP pressure, hits hard (ST), endurance to press
 * - LungingAttack: the highest endurance burn in the game (WL), even physicals
 * - ParryLunge: damage first, WT/WL 15-21 doctrine, DF 11+ feeds attack+parry
 * - ParryRiposte: riposte keystone WT/DF, endurance behind it
 * - ParryStrike: wit is the keystone (17-21 canon), deftness second
 * - SlashingAttack: stack wit/will/deftness — "never spend on speed" (SP last)
 * - StrikingAttack: endurance and damage first, then attack/initiative/decisiveness
 * - WallOfSteel: will is the keystone (15 min, 17+ preferred), burns endurance
 *   like a lunger; defense lags behind its learning, so DF early
 * TotalParry is absent — scum keeps its own carve-out above, and un-scum TP
 * builds (WT>=15 & DF>=11) are skill-learners served fine by doctrine-less fallback.
 */
const STYLE_TRAIN_ORDER: Partial<Record<FightingStyle, (keyof Attributes)[]>> = {
  [FightingStyle.AimedBlow]: ['DF', 'WT', 'WL', 'ST', 'CN', 'SP'],
  [FightingStyle.BashingAttack]: ['WT', 'ST', 'WL', 'SP', 'DF', 'CN'],
  [FightingStyle.LungingAttack]: ['WL', 'ST', 'CN', 'DF', 'WT', 'SP'],
  [FightingStyle.ParryLunge]: ['WL', 'WT', 'DF', 'ST', 'CN', 'SP'],
  [FightingStyle.ParryRiposte]: ['WT', 'DF', 'WL', 'CN', 'ST', 'SP'],
  [FightingStyle.ParryStrike]: ['WT', 'DF', 'WL', 'ST', 'CN', 'SP'],
  [FightingStyle.SlashingAttack]: ['WT', 'WL', 'DF', 'ST', 'CN', 'SP'],
  [FightingStyle.StrikingAttack]: ['WL', 'ST', 'WT', 'DF', 'CN', 'SP'],
  [FightingStyle.WallOfSteel]: ['WL', 'WT', 'DF', 'CN', 'ST', 'SP'],
};

/**
 * Select which attribute the AI should train this week.
 * Uses seasonal priority (Spring→CN, Summer→ST), falling back to the lowest trainable stat.
 * Never selects SZ (untrainable). Returns undefined if no trainable stat is available.
 */
export function selectTrainingFocus(
  w: Warrior,
  season: Season | undefined,
  exclude?: ReadonlySet<keyof Attributes>
): keyof Attributes | undefined {
  const trainableKeys = ATTRIBUTE_KEYS.filter(
    (k) => k !== 'SZ' && !exclude?.has(k)
  ) as (keyof Attributes)[];

  // Canon scum train order (Consortium doctrine): physicals before skills —
  // WL/CN/ST two-to-three deep, then DF for parry breakpoints; SP dead last
  // ("does not help a scum at all"). Un-Scum builds (WT≥15 & DF≥11) keep the
  // generic focus — their edge is skill-learning, not burning.
  if (w.style === FightingStyle.TotalParry && !(w.attributes.WT >= 15 && w.attributes.DF >= 11)) {
    const trainable = new Set(trainableKeys);
    for (const k of TP_SCUM_TRAIN_ORDER) {
      if (trainable.has(k) && w.attributes[k] < ATTRIBUTE_MAX) return k;
    }
  }

  // Canon godling doctrine: wit gates arena learning — a young warrior with
  // low WT is paying for fights and skipping the lesson. Burn WT to the
  // learn-rate floor while the career window is open; veterans past it keep
  // their normal focus.
  const bouts = fightEquivalentsOf(w);
  if (
    w.attributes.WT < AI_WT_LEARN_FLOOR &&
    bouts < AI_WT_TRAIN_MAX_BOUTS &&
    trainableKeys.includes('WT')
  ) {
    return 'WT';
  }

  // Style-weighted doctrine: train the style's keystone stats in canon
  // order — the first doctrine entry that is trainable and below max.
  const doctrine = STYLE_TRAIN_ORDER[w.style];
  if (doctrine) {
    const trainable = new Set(trainableKeys);
    for (const k of doctrine) {
      if (trainable.has(k) && w.attributes[k] < ATTRIBUTE_MAX) return k;
    }
  }

  let chosen: keyof Attributes | undefined;
  if (season === 'Spring') chosen = 'CN';
  else if (season === 'Summer') chosen = 'ST';

  if (!chosen || w.attributes[chosen] >= ATTRIBUTE_MAX || exclude?.has(chosen)) {
    if (trainableKeys.length > 0) {
      // ⚡ Bolt Optimization: Replace .reduce() with a for loop to avoid iterator overhead in hot loop
      chosen = trainableKeys[0];
      for (let i = 1; i < trainableKeys.length; i++) {
        const k = trainableKeys[i];
        if (k && chosen && w.attributes[k] < w.attributes[chosen]) {
          chosen = k;
        }
      }
    }
  }

  return chosen;
}

interface ExecuteTrainingAttemptArgs {
  w: Warrior;
  chosen: keyof Attributes;
  stable: RivalStableData;
  season: Season | undefined;
  seasonalGrowth: SeasonalGrowth[];
  rng: IRNGService;
  healingBonus: number;
  weather: WeatherType;
}

/**
 * Execute a single training attempt through the shared V30 executor —
 * identical gating, weather-aware injury roll, and stat recompute as the
 * player's training-assignment path.
 */
function executeTrainingAttempt(args: ExecuteTrainingAttemptArgs): {
  warrior: Warrior;
  seasonalGrowth: SeasonalGrowth[];
} {
  const { w, chosen, stable, season, seasonalGrowth } = args;
  const { rng, healingBonus, weather } = args;
  const stateAdapter = {
    season: season ?? 'Spring',
    trainers: stable.trainers ?? [],
  } as unknown as GameState;

  const out = runTrainingAttempt({
    warrior: w,
    attribute: chosen,
    state: stateAdapter,
    seasonalGrowth: seasonalGrowth,
    healingBonus: healingBonus,
    weather: weather,
    rng: rng,
  });
  return { warrior: out.warrior, seasonalGrowth: out.seasonalGrowth };
}

interface PerformAITrainingArgs {
  w: Warrior;
  stable: RivalStableData;
  season: Season | undefined;
  seasonalGrowth: SeasonalGrowth[];
  rng: IRNGService;
  healingBonus?: number;
  weather?: WeatherType;
}

/** SeasonalGrowth is shared across a stable's roster, so we thread it through the loop. */
export function performAITraining(args: PerformAITrainingArgs): {
  warrior: Warrior;
  seasonalGrowth: SeasonalGrowth[];
  chosen?: keyof Attributes;
} {
  const { w, stable, season, seasonalGrowth, rng } = args;
  const { healingBonus = 0, weather = 'Clear' } = args;

  const total = ATTRIBUTE_KEYS.reduce((sum, k) => sum + w.attributes[k], 0);
  if (total >= TOTAL_CAP) return { warrior: w, seasonalGrowth };

  // Burn protection: attributes already at their potential ceiling are a wasted
  // week — exclude them so the focus lands on a stat that can still grow.
  const burned = new Set(
    assessBurnRisks(w, stable.trainers ?? [])
      .filter((risk) => risk.severity === 'high')
      .map((risk) => risk.attribute)
  );
  const chosen = selectTrainingFocus(w, season, burned);
  if (!chosen) return { warrior: w, seasonalGrowth };

  const { warrior, seasonalGrowth: nextGrowth } = executeTrainingAttempt({
    w: w,
    chosen: chosen,
    stable: stable,
    season: season,
    seasonalGrowth: seasonalGrowth,
    rng: rng,
    healingBonus: healingBonus,
    weather: weather,
  });

  return { warrior, seasonalGrowth: nextGrowth, chosen };
}

/**
 * Style → primary drilled skill. Mirrors the player's implicit affinity when
 * they pick a drill focus in the Training UI — a BashingAttack fighter drills
 * ATT, a TotalParry fighter drills PAR, etc. Kept as a small lookup rather
 * than style-passive-derived so future style rebalances don't silently
 * reroute AI drill priorities.
 */
const STYLE_PRIMARY_DRILL: Record<FightingStyle, keyof BaseSkills> = {
  [FightingStyle.AimedBlow]: 'DEC',
  [FightingStyle.BashingAttack]: 'ATT',
  [FightingStyle.LungingAttack]: 'ATT',
  [FightingStyle.ParryLunge]: 'PAR',
  [FightingStyle.ParryRiposte]: 'RIP',
  [FightingStyle.ParryStrike]: 'PAR',
  [FightingStyle.SlashingAttack]: 'ATT',
  [FightingStyle.StrikingAttack]: 'ATT',
  [FightingStyle.TotalParry]: 'PAR',
  [FightingStyle.WallOfSteel]: 'DEF',
};

const DRILLABLE_SKILLS: (keyof BaseSkills)[] = ['ATT', 'PAR', 'DEF', 'INI', 'RIP', 'DEC'];

/**
 * Skill drilling for AI warriors — routes through the shared
 * `processSkillDrillTraining` pipeline so cap (`SKILL_DRILL_CAP=3`),
 * chance formula, and trainer-focus bonus are all evaluated identically
 * to the player path.
 *
 * Focus policy: prefer the style's primary skill if still below the drill
 * cap; otherwise pick the lowest-drilled skill overall so a capped warrior
 * still benefits from the week's training slot rather than no-op-ing.
 */
export function performAISkillDrill(
  w: Warrior,
  stable: RivalStableData,
  rng: IRNGService,
  weather: WeatherType = 'Clear'
): Warrior {
  const primary = STYLE_PRIMARY_DRILL[w.style as FightingStyle];
  const drills = w.skillDrills ?? {};
  let skill: keyof BaseSkills | undefined;
  // Evidence first (tinkering doctrine): when the learn ledger shows a
  // suspected favorite learn, drill that skill — the warrior is proving the
  // aptitude in the arena, so the stable doubles down on the route.
  const suspected = suspectedFavoriteLearn(w);
  if (suspected && (drills[suspected] ?? 0) < SKILL_DRILL_CAP) {
    skill = suspected;
  } else if (primary && (drills[primary] ?? 0) < SKILL_DRILL_CAP) {
    skill = primary;
  } else {
    // Fall back to the least-drilled still-below-cap skill; ties broken by
    // declaration order in DRILLABLE_SKILLS.
    let bestCount = SKILL_DRILL_CAP;
    for (const s of DRILLABLE_SKILLS) {
      const c = drills[s] ?? 0;
      if (c < bestCount) {
        bestCount = c;
        skill = s;
      }
    }
  }
  if (!skill) return w; // All skills at cap — nothing to drill.

  const stateAdapter = { trainers: stable.trainers ?? [] } as unknown as GameState;
  // V30: shared drill executor — the AI roll now fires under the same odds
  // (healingBonus + 1) and weather as the player's skillDrill assignment.
  const out = runSkillDrillAttempt({
    warrior: w,
    skill: skill,
    state: stateAdapter,
    healingBonus: getHealingTrainerBonus(stable.trainers ?? []),
    weather: weather,
    rng: rng,
  });
  return out.warrior;
}

/**
 * Weekly training-slot limit for AI stables, banded by treasury so wealth
 * translates into a real (and costly) training program rather than sitting
 * idle: ≤500 → 1 slot, ≤2k → 3, ≤10k → 5, else → 8.
 */
export function aiTrainingLimit(treasury: number): number {
  if (treasury <= 500) return 1;
  if (treasury <= 2_000) return 3;
  if (treasury <= 10_000) return 5;
  return 8;
}

/**
 * Trait development pass for AI stables — per active warrior, with probability
 * trainAppetite (gated by treasury), resolve one rollTraitTraining against a
 * synthetic trainer at the policy ceiling.
 *
 * Development hours cost AI_TRAIT_DEV_COST per attempted roll, whether or not
 * the roll produces a trait — the stable is paying coaches for the time.
 * Spending stops at AI_TRAIT_DEV_RESERVE so development can never push a
 * stable toward bankruptcy, and stables above AI_TRAIT_DEV_WEALTH_TREASURY
 * run a premium program (appetite × AI_TRAIT_DEV_WEALTH_APPETITE_MULT).
 */
export function processTraitDevelopment(
  roster: Warrior[],
  treasury: number,
  ownerPersonality: OwnerPersonality | undefined,
  rng: IRNGService
): { roster: Warrior[]; spent: number } {
  const traitPolicy = policyFor(ownerPersonality);
  if (treasury <= AI_TRAIT_DEV_RESERVE) return { roster, spent: 0 };

  const aiTrainer: Trainer = {
    id: 'ai',
    name: 'AI Coach',
    tier: traitPolicy.ceiling,
    focus: 'Mind',
    fame: 0,
    age: 40,
    contractWeeksLeft: 99,
  };

  const appetiteScale =
    treasury > AI_TRAIT_DEV_WEALTH_TREASURY ? AI_TRAIT_DEV_WEALTH_APPETITE_MULT : 1;
  let spent = 0;

  const developed = roster.map((w) => {
    if (!isActive(w)) return w;
    const traits = w.traits ?? [];
    if (traits.length >= TRAIT_CAP) return w;

    const canDevelop = meritsTraitDevelopment(w) && traits.length < traitCapacity(w);
    if (canDevelop) {
      if (treasury - spent <= AI_TRAIT_DEV_RESERVE) return w;
      const devChance = Math.min(
        1,
        Math.max(traitPolicy.trainAppetite, QUALIFIED_DEV_APPETITE) * appetiteScale
      );
      if (rng.next() > devChance) return w;
      spent += AI_TRAIT_DEV_COST;
      const roll = rollTraitTraining(w, aiTrainer, rng);
      if (roll.outcome !== 'none' && roll.traitId) {
        return { ...w, traits: [...traits, roll.traitId] };
      }
      return w;
    }

    const struggling = (w.career?.losses ?? 0) > (w.career?.wins ?? 0);
    if ((struggling || countFlaws(w) >= 1) && rng.next() < FLAW_EXPOSURE_CHANCE) {
      const flawId = pickExposureFlaw(w, rng);
      if (flawId) return { ...w, traits: [...traits, flawId] };
    }
    return w;
  });
  return { roster: developed, spent };
}
