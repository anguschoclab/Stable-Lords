/**
 * Injury System — combat can cause injuries with mechanical effects.
 *
 * Injuries have:
 * - A name/description
 * - Stat penalties (applied during fights)
 * - Recovery time in weeks
 * - Severity level
 */
import type { Warrior, InjuryData, InjurySeverity } from '@/types/warrior.types';
import type { FightOutcome } from '@/types/combat.types';
import type { IRNGService } from '@/engine/core/rng/IRNGService';
import { resolveRng } from '@/utils/random';
import {
  INJURY_LOCATION_BIAS_HITS,
  INJURY_ARM_LOCATIONS,
  INJURY_LEG_LOCATIONS,
} from '@/constants/combat';

const INJURY_TABLE: Omit<InjuryData, 'id' | 'weeksRemaining'>[] = [
  // Minor (1-3 weeks)
  {
    name: 'Bruised Ribs',
    description: 'Painful but manageable.',
    severity: 'Minor',
    location: 'Chest',
    penalties: { CN: -1 },
  },
  {
    name: 'Sprained Wrist',
    description: 'Weapon control slightly impaired.',
    severity: 'Minor',
    location: 'Right Arm',
    penalties: { ATT: -1, DF: -1 },
  },
  {
    name: 'Black Eye',
    description: 'Vision slightly obscured.',
    severity: 'Minor',
    location: 'Head',
    penalties: { DEF: -1 },
  },
  {
    name: 'Strained Shoulder',
    description: 'Swings lack full power.',
    severity: 'Minor',
    location: 'Left Arm',
    penalties: { ST: -1 },
  },
  {
    name: 'Twisted Ankle',
    description: 'Footwork compromised.',
    severity: 'Minor',
    location: 'Right Leg',
    penalties: { SP: -1 },
  },
  // Moderate (3-6 weeks)
  {
    name: 'Broken Nose',
    description: 'Hard to breathe during exertion.',
    severity: 'Moderate',
    location: 'Head',
    penalties: { CN: -2, SP: -1 },
  },
  {
    name: 'Cracked Ribs',
    description: 'Every blow sends agony.',
    severity: 'Moderate',
    location: 'Chest',
    penalties: { CN: -2, ST: -1 },
  },
  {
    name: 'Concussion',
    description: 'Reactions slowed, judgment impaired.',
    severity: 'Moderate',
    location: 'Head',
    penalties: { SP: -2, DF: -1, DEF: -1 },
  },
  {
    name: 'Deep Laceration',
    description: 'A wound that weakens with every movement.',
    severity: 'Moderate',
    location: 'Abdomen',
    penalties: { ST: -1, CN: -2 },
  },
  {
    name: 'Dislocated Shoulder',
    description: 'Arm can barely hold a weapon.',
    severity: 'Moderate',
    location: 'Right Arm',
    penalties: { ST: -2, ATT: -2 },
  },
  // Severe (6-12 weeks)
  {
    name: 'Broken Arm',
    description: 'Arm in a sling. Fighting ability devastated.',
    severity: 'Severe',
    location: 'Left Arm',
    penalties: { ST: -3, ATT: -3, PAR: -2 },
  },
  {
    name: 'Shattered Kneecap',
    description: 'Mobility severely restricted.',
    severity: 'Severe',
    location: 'Left Leg',
    penalties: { SP: -4, DEF: -3 },
  },
  {
    name: 'Skull Fracture',
    description: 'Lucky to be alive. Everything is slower.',
    severity: 'Severe',
    location: 'Head',
    penalties: { SP: -3, DF: -3, CN: -2 },
  },
  {
    name: 'Severed Tendon',
    description: 'A career-threatening wound.',
    severity: 'Severe',
    location: 'Right Arm',
    penalties: { ST: -3, SP: -2, ATT: -2 },
  },
  // Critical (12-24 weeks)
  {
    name: 'Shattered Jaw',
    description: 'Wired shut for months. Hard to focus through the pain.',
    severity: 'Critical',
    location: 'Head',
    penalties: { WT: -3, DF: -2, CN: -2 },
  },
  {
    name: 'Crushed Hand',
    description: 'Fingers splinted and useless. May never grip the same.',
    severity: 'Critical',
    location: 'Right Arm',
    penalties: { ST: -4, ATT: -3, PAR: -2 },
  },
  {
    name: 'Splintered Femur',
    description: 'The leg takes a season to rebuild.',
    severity: 'Critical',
    location: 'Left Leg',
    penalties: { SP: -5, DEF: -3, CN: -2 },
  },
  // Permanent (never heals — the warrior carries it forever)
  {
    name: 'Maimed Sword Hand',
    description: 'Half the fingers never closed right again.',
    severity: 'Permanent',
    location: 'Right Arm',
    penalties: { ST: -3, ATT: -4 },
  },
  {
    name: 'Ruined Knee',
    description: 'It buckles without warning, and always will.',
    severity: 'Permanent',
    location: 'Right Leg',
    penalties: { SP: -4, DEF: -3 },
  },
  {
    name: 'Addled Wits',
    description: 'Too many blows to the skull. The sharpness never came back.',
    severity: 'Permanent',
    location: 'Head',
    penalties: { WT: -4, DF: -3 },
  },
];

const SEVERITY_WEEKS: Record<InjurySeverity, [number, number]> = {
  Minor: [1, 3],
  Moderate: [3, 6],
  Severe: [6, 12],
  Critical: [12, 24],
  Permanent: [999, 999],
};

/**
 * Roll for a possible injury after a fight. Returns an Injury or null.
 *
 * @param warrior - The warrior who may be injured
 * @param outcome - The outcome of the fight
 * @param side - Which side the warrior fought on ('A' or 'D')
 * @param seed - Optional seed for RNG
 * @param rng - Optional RNG service
 * @returns An InjuryData object if injured, or null
 */
export function generateInjury(
  warrior: Warrior,
  outcome: FightOutcome,
  side: 'A' | 'D',
  seed?: number,
  rng?: IRNGService
): InjuryData | null {
  const rngService = resolveRng(
    rng,
    seed ?? (outcome.post?.fatalExchangeIndex ?? 0) + side.charCodeAt(0)
  );
  const wasHit = side === 'A' ? (outcome.post?.hitsD ?? 0) : (outcome.post?.hitsA ?? 0);
  const lost = outcome.winner !== side && outcome.winner !== null;
  const wasKilled =
    (side === 'A' && outcome.post?.gotKillD) || (side === 'D' && outcome.post?.gotKillA);

  if (wasKilled) return null; // dead warriors don't get injured, they're dead

  // Base injury chance: 5% per hit taken, +15% if lost, +10% if KO'd
  let chance = wasHit * 0.05;
  if (lost) chance += 0.15;
  if (lost && outcome.by === 'KO') chance += 0.1;

  // CN reduces injury chance
  const cnBonus = (warrior.attributes.CN - 10) * 0.01;
  chance = Math.max(0.02, chance - cnBonus);

  if (rngService.next() >= chance) return null;

  // Determine severity based on damage taken
  let severityRoll = rngService.next();
  if (outcome.by === 'KO' && lost) severityRoll += 0.2;

  // Deep tiers: Critical at ~2% of unaugmented rolls (wider under the KO
  // bump — stretchered fighters crack skulls), Permanent only reachable with
  // the KO bump pushing the roll past 1.17 (~3% of KO-loss injuries). Scars
  // are real attrition: permanent injuries end careers.
  let severity: InjurySeverity;
  if (severityRoll > 1.17) severity = 'Permanent';
  else if (severityRoll > 0.98) severity = 'Critical';
  else if (severityRoll > 0.85) severity = 'Severe';
  else if (severityRoll > 0.5) severity = 'Moderate';
  else severity = 'Minor';

  // Pick a random injury of the right severity. Heavy limb attrition biases
  // the pool toward that limb — a fighter whose arm was beaten on all bout
  // comes out with arm injuries, not random black eyes. Falls back to the
  // full severity pool when the limb has no injuries at that tier.
  let candidates = INJURY_TABLE.filter((i) => i.severity === severity);
  const limbHits =
    side === 'A'
      ? { arm: outcome.post?.armHitsA ?? 0, leg: outcome.post?.legHitsA ?? 0 }
      : { arm: outcome.post?.armHitsD ?? 0, leg: outcome.post?.legHitsD ?? 0 };
  const biasLocs =
    limbHits.arm >= INJURY_LOCATION_BIAS_HITS
      ? INJURY_ARM_LOCATIONS
      : limbHits.leg >= INJURY_LOCATION_BIAS_HITS
        ? INJURY_LEG_LOCATIONS
        : null;
  if (biasLocs) {
    const biased = candidates.filter(
      (i) => i.location && (biasLocs as readonly string[]).includes(i.location)
    );
    if (biased.length > 0) candidates = biased;
  }
  if (candidates.length === 0) return null;

  const template = rngService.pick(candidates);

  const [minWeeks, maxWeeks] = SEVERITY_WEEKS[severity];
  const weeks = minWeeks + Math.floor(rngService.next() * (maxWeeks - minWeeks + 1));

  return {
    ...template,
    id: rngService.uuid() as import('@/types/shared.types').InjuryId,
    weeksRemaining: weeks,
  };
}

/**
 * Ticks all injuries down by 1 week, and removes healed ones.
 *
 * @param injuries - The current array of injuries
 * @returns Object containing the new active injuries and a list of healed injury names
 */
export function tickInjuries(injuries: InjuryData[]): { active: InjuryData[]; healed: string[] } {
  const healed: string[] = [];
  const active: InjuryData[] = [];

  for (const inj of injuries) {
    const remaining = inj.weeksRemaining - 1;
    if (remaining <= 0) {
      healed.push(inj.name);
    } else {
      active.push({ ...inj, weeksRemaining: remaining });
    }
  }

  return { active, healed };
}

/**
 * Aggregates total stat penalties from all active injuries.
 *
 * @param injuries - The array of active injuries
 * @returns A record of stat keys and their cumulative negative modifiers
 */
export function getInjuryPenalties(injuries: InjuryData[]): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const inj of injuries) {
    for (const [stat, penalty] of Object.entries(inj.penalties)) {
      totals[stat] = (totals[stat] ?? 0) + (penalty ?? 0);
    }
  }
  return totals;
}

/**
 * Checks if a warrior is too severely injured to participate in a fight.
 *
 * @param injuries - The array of active injuries
 * @returns True if the warrior has a severe injury with more than 2 weeks remaining
 */
export function isTooInjuredToFight(injuries: InjuryData[]): boolean {
  return injuries.some(
    (i) =>
      (i.severity === 'Severe' || i.severity === 'Critical' || i.severity === 'Permanent') &&
      i.weeksRemaining > 2
  );
}
