/**
 * RosterWorker: Handles training and equipment for AI stables.
 * Orchestrates training (rosterWorkerTraining) and equipment (rosterWorkerEquipment).
 * Re-exports public symbols for backward compatibility.
 */
import { updateEntityInList } from '@/utils/stateUtils';
import type { RivalStableData, SeasonalGrowth, TrainingAssignment } from '@/types/state.types';
import { TRAINING_COST } from '@/constants/economy';
import type { Season, WeatherType } from '@/types/shared.types';
import { checkBudget } from './budgetWorker';
import { logAgentAction, logFinanceEvent } from '../agentCore';
import type { IRNGService } from '@/engine/core/rng/IRNGService';
import { resolveRng } from '@/utils/random';
import { getHealingTrainerBonus } from '@/engine/training/coachLogic';
import { tickStableHealth } from '@/engine/warrior/stableHealth';
import { isActive } from '@/engine/warrior/warriorStatus';
import { FightingStyle } from '@/types/shared.types';
import {
  AI_GEAR_COST,
  AI_GEAR_CHAMPION_TREASURY_GATE,
  AI_GEAR_EXPANSION_TREASURY_GATE,
} from '@/constants/world';
import {
  performAITraining,
  performAISkillDrill,
  processTraitDevelopment,
  aiTrainingLimit,
} from './rosterWorkerTraining';
import { applyGearUpgrade, refitRosterWeapons } from './rosterWorkerEquipment';
import { applyTurnaroundDiagnosis } from '@/engine/ai/turnaround';
import { warriorDisplayName } from '@/utils/warriorDisplay';

// Re-export public symbols for backward compatibility
export {
  selectTrainingFocus,
  FLAW_EXPOSURE_CHANCE,
  QUALIFIED_DEV_APPETITE,
} from './rosterWorkerTraining';

/**
 * AI training pass — ⚡ TSA: prioritize champion/high-fame units.
 * Injured warriors are excluded (they're in the recovery path) and warriors on
 * a 'recovery' assignment (tournament prep, crown posture) rest — no drills
 * means no training-injury roll before a booked engagement.
 */
function runAITraining(
  rival: RivalStableData,
  season: Season | undefined,
  healingBonus: number,
  rngService: IRNGService,
  weather: WeatherType
): void {
  let seasonalGrowth: SeasonalGrowth[] = rival.seasonalGrowth ?? [];

  const restingIds = new Set(
    (rival.trainingAssignments ?? []).filter((a) => a.type === 'recovery').map((a) => a.warriorId)
  );
  const trainingLimit = aiTrainingLimit(rival.treasury);
  const { champions, nonChampions } = rival.roster.reduce(
    (acc, w) => {
      if (!isActive(w) || (w.injuries ?? []).length > 0) return acc;
      if (restingIds.has(w.id)) return acc;
      if (w.champion || w.isStarInvestment) acc.champions.push(w);
      else acc.nonChampions.push(w);
      return acc;
    },
    {
      champions: [] as typeof rival.roster,
      nonChampions: [] as typeof rival.roster,
    }
  );
  nonChampions.sort((a, b) => (b.fame || 0) - (a.fame || 0));
  const trainees = [...champions, ...nonChampions].slice(0, trainingLimit);

  for (const trainee of trainees) {
    const budgetReport = checkBudget(rival, TRAINING_COST, 'ROSTER');

    if (budgetReport.isAffordable) {
      // With the `skillDrilling` feature flag on, roughly 1-in-4 AI training
      // weeks spend on skill drilling instead of attribute training — same
      // option surface the player has in the TrainingAssignment UI. Below the
      // cap a drill is comparatively cheap and the attribute pipeline handles
      // the rest of the time.
      const doDrill = rngService.next() < 0.25;
      if (doDrill) {
        rival.roster = updateEntityInList(rival.roster, trainee.id, (w) =>
          performAISkillDrill(w, rival, rngService, weather)
        );
        rival.trainingAssignments = [
          ...(rival.trainingAssignments || []),
          { warriorId: trainee.id, type: 'skillDrill' } as TrainingAssignment,
        ];
      } else {
        const {
          warrior,
          seasonalGrowth: nextGrowth,
          chosen,
        } = performAITraining({
          w: trainee,
          stable: rival,
          season: season,
          seasonalGrowth: seasonalGrowth,
          rng: rngService,
          healingBonus: healingBonus,
          weather: weather,
        });
        seasonalGrowth = nextGrowth;
        rival.roster = updateEntityInList(rival.roster, warrior.id, () => warrior);
        if (chosen) {
          rival.trainingAssignments = [
            ...(rival.trainingAssignments || []),
            { warriorId: trainee.id, type: 'attribute', attribute: chosen } as TrainingAssignment,
          ];
        }
      }
    }
  }
  rival.seasonalGrowth = seasonalGrowth;
}

interface BuyGearUpgradeArgs {
  rival: RivalStableData;
  warrior: RivalStableData['roster'][number];
  gearCost: number;
  currentWeek: number;
  rngService: IRNGService;
  isChampion: boolean;
}

/** Item slots compared to decide whether an upgrade actually changed the loadout. */
const LOADOUT_SLOTS = ['weapon', 'armor', 'shield', 'helm', 'backup', 'offhand'] as const;

/** True when two loadouts are item-for-item identical. */
function sameLoadout(
  a: RivalStableData['roster'][number]['equipment'],
  b: RivalStableData['roster'][number]['equipment']
): boolean {
  if (!a || !b) return a === b;
  return LOADOUT_SLOTS.every((slot) => (a[slot] ?? '') === (b[slot] ?? ''));
}

/**
 * Purchase a gear upgrade for one warrior: apply first, then deduct cost and
 * log both books — but only when the fit actually changed something. The
 * upgrade is deterministic per warrior (the rng param is vestigial), so a
 * repeat purchase on an already-fitted warrior is a pure waste otherwise.
 */
function buyGearUpgrade(args: BuyGearUpgradeArgs): RivalStableData {
  const { rival, warrior, gearCost, currentWeek, rngService } = args;
  const { isChampion } = args;
  const budgetReport = checkBudget(rival, gearCost, 'ROSTER');
  if (!budgetReport.isAffordable) return rival;

  const upgradedWarrior = applyGearUpgrade(warrior, rngService);
  if (sameLoadout(warrior.equipment, upgradedWarrior.equipment)) return rival;

  rival.treasury -= gearCost;
  rival.roster = updateEntityInList(rival.roster, warrior.id, () => upgradedWarrior);
  let updated = logFinanceEvent(rival, {
    label: `Gear upgrade — ${warriorDisplayName(warrior)}`,
    amount: -gearCost,
    week: currentWeek,
    category: 'other',
    description: `Invested ${gearCost}g in gear for ${isChampion ? 'champion ' : ''}${warriorDisplayName(warrior)}.`,
    riskTier: budgetReport.riskTier,
  });
  updated = logAgentAction({
    rival: updated,
    type: 'ROSTER',
    description: `Invested ${gearCost}g in gear for ${isChampion ? 'champion ' : ''}${warriorDisplayName(warrior)}.`,
    riskTier: budgetReport.riskTier,
    week: currentWeek,
  });
  return updated;
}

/**
 * RosterWorker: Handles training and equipment.
 * Implements "Risk-Tiered Execution" for gear.
 */
/**
 * Args for processRoster.
 */
export interface ProcessRosterArgs {
  currentWeek: number;
  season?: Season;
  seed?: number;
  rng?: IRNGService;
  weather?: WeatherType;
}

/**
 * Weekly roster pass for one AI stable: shared health tick, then training,
 * turnaround diagnosis, trait development, and the intent-gated gear policy.
 */
export function processRoster(rival: RivalStableData, args: ProcessRosterArgs): RivalStableData {
  const { currentWeek, season, seed, rng, weather = 'Clear' } = args;
  const rngService = resolveRng(rng, seed ?? currentWeek * 7919 + 101);
  let updatedRival = { ...rival };
  const intent = updatedRival.strategy?.intent ?? 'CONSOLIDATION';

  const healingBonus = getHealingTrainerBonus(updatedRival.trainers ?? []);
  // V30: one shared health tick — fatigue decay, baseline injury tick, and
  // accelerated healing only for 'recovery'-assigned warriors (same ruleset
  // as the player roster; rivals no longer get free accelerated healing).
  const restingIds = new Set(
    (updatedRival.trainingAssignments ?? [])
      .filter((a) => a.type === 'recovery')
      .map((a) => a.warriorId)
  );
  updatedRival.roster = tickStableHealth({
    warriors: updatedRival.roster,
    recoveryWarriorIds: restingIds,
    healingBonus,
  }).warriors;

  // ⚡ Bolt Optimization: Using updateEntityInList instead of .map()
  // 💡 What: Replaced .map() traversal with a targeted index update.
  // 🎯 Why: Avoids O(N) allocations and redundant iterations when modifying a single element.
  // 📊 Impact: Significantly reduces GC pressure during hot loops updating game state arrays.

  runAITraining(updatedRival, season, healingBonus, rngService, weather);

  // V26 — the shared turnaround diagnosis prescribes drill/WT assignments
  // for confidently-diagnosed losers (the same "one win condition" doctrine
  // the player's advisor teaches).
  updatedRival = applyTurnaroundDiagnosis(updatedRival);

  updatedRival = applyTraitDevelopment(updatedRival, currentWeek, rngService);
  updatedRival = applyGearPolicy(updatedRival, intent, currentWeek, rngService);
  updatedRival.roster = refitRosterWeapons(updatedRival.roster);

  return updatedRival;
}

/**
 * Trait Development — delegates to processTraitDevelopment in
 * rosterWorkerTraining; coaching hours debit the treasury.
 */
function applyTraitDevelopment(
  rival: RivalStableData,
  currentWeek: number,
  rngService: IRNGService
): RivalStableData {
  const traitDev = processTraitDevelopment(
    rival.roster,
    rival.treasury ?? 0,
    rival.owner.personality,
    rngService
  );
  let updated = { ...rival, roster: traitDev.roster };
  if (traitDev.spent > 0) {
    updated.treasury -= traitDev.spent;
    updated = logFinanceEvent(updated, {
      label: 'Trait development program',
      amount: -traitDev.spent,
      week: currentWeek,
      category: 'training',
      description: `Paid ${traitDev.spent}g in coaching fees for trait development.`,
      riskTier: 'Low',
    });
  }
  return updated;
}

/**
 * Equipment (High Risk). Champions always get gear consideration regardless
 * of intent (treasury gate only); EXPANSION/VENDETTA intents gear one more
 * active warrior, preferring the champion or the 'Muddy' Basher.
 */
function applyGearPolicy(
  rival: RivalStableData,
  intent: string,
  currentWeek: number,
  rngService: IRNGService
): RivalStableData {
  const GEAR_COST = AI_GEAR_COST;
  let updated = rival;
  const activeForGear = updated.roster.filter((w) => isActive(w));
  const champWarrior = activeForGear.find((w) => w.champion);
  if (champWarrior && updated.treasury > AI_GEAR_CHAMPION_TREASURY_GATE) {
    updated = buyGearUpgrade({
      rival: updated,
      warrior: champWarrior,
      gearCost: GEAR_COST,
      currentWeek: currentWeek,
      rngService: rngService,
      isChampion: true,
    });
  }
  if (
    (intent === 'EXPANSION' || intent === 'VENDETTA') &&
    updated.treasury > AI_GEAR_EXPANSION_TREASURY_GATE
  ) {
    // Never gear the same warrior twice in one week — the champion branch
    // above may already have fitted them, and a second purchase is a no-op.
    const ungeared = activeForGear.filter((w) => w.id !== champWarrior?.id);
    const gearCandidate =
      ungeared.find((w) => w.style === FightingStyle.BashingAttack) ??
      (ungeared.length > 0 ? rngService.pick(ungeared) : undefined);

    if (gearCandidate) {
      updated = buyGearUpgrade({
        rival: updated,
        warrior: gearCandidate,
        gearCost: GEAR_COST,
        currentWeek: currentWeek,
        rngService: rngService,
        isChampion: false,
      });
    }
  }
  return updated;
}
