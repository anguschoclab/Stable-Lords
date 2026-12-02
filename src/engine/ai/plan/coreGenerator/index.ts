/**
 * AI Plan Core Generator
 * Main orchestrator for generating personality-, philosophy-, meta-, and matchup-aware fight plans.
 */
import { FightingStyle } from '@/types/shared.types';
import type { Warrior } from '@/types/warrior.types';
import type { FightPlan } from '@/types/combat.types';
import type { OwnerPersonality, AIIntent, OpponentDossier } from '@/types/state.types';
import type { OwnerCompetence } from '@/types/state/owner';
import { defaultPlanForWarrior } from '@/engine/simulate';
import { clamp } from '@/utils/math';
import { getStyleMatchupMods, getStyleSuitabilityBias } from '@/engine/ai/matchup/styleMatcher';
import { applyStyleDoctrine, applyStrategyLabSteering } from './doctrine';
import { validateAndAdjustPlan } from '@/engine/ai/plan/strategyValidator';
import { reconcileGearTwoHanded } from '@/engine/strategy/planBias';
import { computePlanModifiers, mergePlanModifiers } from './modifiers';
import { applyStrategicLayer } from './strategicLayer';
import { OFFENSIVE_TACTICS } from '@/types/enumSources';
import type { OffensiveTactic, DefensiveTactic, ChallengePlans } from '@/types/shared/fightPlan';

/**
 * Canon "special strategy" preparation by personality: planners (Tactician/
 * Methodical) keep alternates for both roles, Aggressive stables pack an
 * all-out opener for their own challenges, and VENDETTA stables prep a
 * surprise counter for the grudge match they expect to be challenged into.
 */
function applyChallengePlanEmission(
  plan: FightPlan,
  personality: OwnerPersonality,
  intent?: AIIntent
): void {
  const slots: ChallengePlans = {};
  if (personality === 'Tactician' || personality === 'Methodical') {
    slots.whenProposer = {
      OE: clamp(plan.OE + 1, 1, 10),
      AL: clamp(plan.AL - 1, 1, 10),
    };
    slots.whenChallenged = {
      OE: clamp(plan.OE - 2, 1, 10),
      AL: clamp(plan.AL + 2, 1, 10),
      killDesire: Math.max(1, (plan.killDesire ?? 5) - 2),
    };
  }
  if (personality === 'Aggressive') {
    slots.whenProposer = {
      OE: clamp(plan.OE + 2, 1, 10),
      AL: clamp(plan.AL - 1, 1, 10),
      killDesire: Math.min(10, (plan.killDesire ?? 5) + 2),
    };
  }
  if (intent === 'VENDETTA' && !slots.whenChallenged) {
    // The blood feud they expect: meet the challenger hot.
    slots.whenChallenged = {
      OE: clamp(plan.OE + 1, 1, 10),
      AL: clamp(plan.AL - 1, 1, 10),
    };
  }
  if (slots.whenProposer || slots.whenChallenged) plan.challengePlans = slots;
}

/**
 * Generate a personality-, philosophy-, meta-, and matchup-aware fight plan for an AI warrior.
 * Now includes per-style matchup heuristics, global strategic intent, and strategy score validation.
 */
import type { StyleMeta } from '@/engine/analytics/metaDrift';
import type { MetaAdaptation } from '@/types/state/owner';

interface AiPlanForWarriorArgs {
  w: Warrior;
  personality: OwnerPersonality;
  philosophy: string;
  opponentStyle?: FightingStyle;
  /** Opponent warrior id — keys per-warrior dossier intel lookups (3c). */
  opponentId?: string;
  intent?: AIIntent;
  grudgeIntensity?: number;
  dossier?: OpponentDossier;
  now?: number;
  /** Owner competence tier — scales adaptive-condition density. */
  competence?: OwnerCompetence;
  /** Arena meta-drift snapshot (item 6b) — absent means meta-blind planning. */
  meta?: StyleMeta;
  /** Owner meta adaptation — types the response; absent defaults to Opportunist. */
  metaAdaptation?: MetaAdaptation;
}

/** Aggregates every dial source into the initial clamped plan. */
function assembleBasePlan(args: AiPlanForWarriorArgs): {
  plan: FightPlan;
  mods: ReturnType<typeof computePlanModifiers>;
} {
  const { w, personality, philosophy, opponentStyle, intent } = args;
  const { grudgeIntensity = 0, dossier, now } = args;
  const base = defaultPlanForWarrior(w);
  const mods = computePlanModifiers(intent, grudgeIntensity, dossier, now);

  // Per-style matchup heuristics
  const matchup = opponentStyle
    ? getStyleMatchupMods(w.style, opponentStyle)
    : { oe: 0, al: 0, kd: 0 };

  const plan = mergePlanModifiers({ base, personality, philosophy, matchup, mods });
  applyStrategyLabSteering(plan, w, now ?? 0);
  return { plan, mods };
}

export { applyStyleDoctrine } from './doctrine';

/**
 * V26 — the AI consumes the same discovered favorites a player sees on the
 * favorites panel. STRICT information parity: only `discovered.*` fields
 * steer the plan; hidden values are never read.
 *
 * - rhythm → the plan's OE/AL move onto the revealed natural rhythm, then
 *   doctrine re-clamps (a TP scum can't hot-rhythm because the dice said
 *   9/9 — the favorite is honored inside the style's canon bounds).
 * - tactic → fills whichever slot matches its side; favorites are drawn
 *   from the style's WS-suited pool at generation, so no re-validation.
 *
 * Weapon/learn discoveries are consumed elsewhere (armory fitting /
 * training drills), not in the fight plan.
 */
function applyDiscoveredFavorites(plan: FightPlan, w: Warrior): void {
  const fav = w.favorites;
  if (!fav?.discovered) return;
  if (fav.discovered.rhythm) {
    plan.OE = fav.rhythm.oe;
    plan.AL = fav.rhythm.al;
    applyStyleDoctrine(plan, w);
  }
  const tactic = fav.discovered.tactic ? fav.tactic : undefined;
  if (tactic && tactic !== 'none') {
    if ((OFFENSIVE_TACTICS as readonly string[]).includes(tactic)) {
      plan.offensiveTactic = tactic as OffensiveTactic;
    } else {
      plan.defensiveTactic = tactic as DefensiveTactic;
    }
  }
}

/** Strategy-score validation and style-suitability bias on the assembled plan. */
function applyPlanValidation(plan: FightPlan, w: Warrior): void {
  // Strategy score validation with retry logic
  validateAndAdjustPlan(plan, w);

  // Tactic suitability validation - adjust OE/AL based on style compatibility
  // High OE is more suitable for aggressive styles, high AL for defensive styles
  const styleSuitabilityBias = getStyleSuitabilityBias(w.style);
  plan.OE = clamp(plan.OE + styleSuitabilityBias.oe, 1, 10);
  plan.AL = clamp(plan.AL + styleSuitabilityBias.al, 1, 10);

  applyStyleDoctrine(plan, w);
}

/**
 * Meta-responsive tempering (item 6b, v1 semantics — adjudicable design).
 * When the arena is solving the warrior's style (drift ≤ −3): MetaChaser
 * and Opportunist owners temper OE by 1 (caution); Innovators sharpen by 1
 * (contrarian — zag when the style is counted out); Traditionalists never
 * respond to fashion. Positive drift never inflates — the meta signal is
 * a warning channel, not a hype amplifier. Noise band (|drift| < 3) and
 * absent meta are inert, so meta-blind callers are byte-identical.
 */
function applyMetaResponse(
  plan: FightPlan,
  w: Warrior,
  meta: StyleMeta | undefined,
  adaptation: MetaAdaptation | undefined
): void {
  if (!meta) return;
  const drift = meta[w.style] ?? 0;
  if (drift <= -3) {
    const kind = adaptation ?? 'Opportunist';
    if (kind === 'Traditionalist') return;
    const delta = kind === 'Innovator' ? 1 : -1;
    plan.OE = Math.min(10, Math.max(1, plan.OE + delta));
  }
}

/** Generates a full weekly plan for one AI warrior given owner personality. */
export function aiPlanForWarrior(args: AiPlanForWarriorArgs): FightPlan {
  const { w, personality, intent } = args;
  const { dossier } = args;
  const { plan, mods } = assembleBasePlan(args);

  applyPlanValidation(plan, w);

  // Favorites-first ordering (adjudicated 2026-12-01, item 3a): the warrior's
  // discovered rhythm/tactic identity is the BASELINE the strategic layer's
  // counters adjust. The V26 ordering (favorites last) erased counter-intel
  // exactly where it mattered — veterans with discovered favorites — and
  // anchored counter-condition overrides to pre-favorite validation-era
  // OE/AL, yanking fighters off their rhythm identity when triggered.
  applyDiscoveredFavorites(plan, w);

  applyStrategicLayer({
    plan: plan,
    w: w,
    personality: personality,
    intent: intent,
    dossier: dossier,
    opponentStyle: args.opponentStyle,
    opponentId: args.opponentId,
    mods: mods,
    competence: args.competence,
  });

  applyMetaResponse(plan, w, args.meta, args.metaAdaptation);

  applyChallengePlanEmission(plan, personality, intent);

  // Reconcile two-handed weapon + shield conflict
  if (w.equipment) {
    reconcileGearTwoHanded(plan, w.equipment);
  }

  return plan;
}
