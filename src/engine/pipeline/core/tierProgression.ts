import type { GameState, RivalStableData } from '@/types/state.types';
import type { Warrior } from '@/types/warrior.types';
import { type Season, type StableId, type StableTier } from '@/types/shared.types';
import type { IRNGService } from '@/engine/core/rng/IRNGService';
import { hashStr, resolveRng } from '@/utils/random';
import { StateImpact } from '@/engine/impacts';
import { filterActive } from '@/utils/roster';
import { fightEquivalentsOf } from '@/engine/warrior/careerUpdate';

/** Aggregated roster career stats the tier rules evaluate. */
export interface TierStats {
  totalWins: number;
  totalKills: number;
  totalFights: number;
  activeCount: number;
}

type TierRule = (stats: TierStats) => { newTier: StableTier; newsTemplate: string } | null;

const tierRules: Record<StableTier, TierRule[]> = {
  Minor: [
    (stats) =>
      stats.totalWins >= 15 && stats.totalKills >= 2 && stats.activeCount >= 5
        ? { newTier: 'Established', newsTemplate: '📈 {name} has risen to Established status!' }
        : null,
  ],
  Established: [
    (stats) =>
      stats.totalWins >= 30 &&
      stats.totalKills >= 5 &&
      stats.activeCount >= 7 &&
      stats.totalFights > 0 &&
      stats.totalWins / stats.totalFights >= 0.6
        ? { newTier: 'Major', newsTemplate: '🏆 {name} ascends to Major stable status!' }
        : null,
    (stats) =>
      stats.activeCount < 3
        ? { newTier: 'Minor', newsTemplate: '📉 {name} falls to Minor status.' }
        : null,
  ],
  Major: [
    (stats) =>
      stats.totalWins >= 60 &&
      stats.totalKills >= 10 &&
      stats.activeCount >= 10 &&
      stats.totalFights > 0 &&
      stats.totalWins / stats.totalFights >= 0.65
        ? { newTier: 'Legendary', newsTemplate: '👑 {name} is crowned a Legendary stable!' }
        : null,
    (stats) =>
      stats.activeCount < 4
        ? { newTier: 'Established', newsTemplate: '📉 {name} has been downgraded to Established.' }
        : null,
  ],
  Legendary: [
    (stats) =>
      stats.activeCount < 5
        ? { newTier: 'Major', newsTemplate: '📉 {name} has been downgraded to Major.' }
        : null,
  ],
};

const TIER_ORDER: StableTier[] = ['Minor', 'Established', 'Major', 'Legendary'];
const TIER_RANK = new Map(TIER_ORDER.map((t, i) => [t, i] as const));

/**
 * Aggregate the roster career stats the tier rules read.
 */
export function computeTierStats(roster: Warrior[]): TierStats {
  const stats: TierStats = { totalWins: 0, totalKills: 0, totalFights: 0, activeCount: 0 };
  for (const w of roster) {
    stats.totalWins += w.career.wins;
    stats.totalKills += w.career.kills;
    stats.totalFights += fightEquivalentsOf(w);
  }
  stats.activeCount = filterActive(roster).length;
  return stats;
}

/**
 * Derive the tier a roster would hold from its stats alone — walks promotions
 * upward from Minor. Used as a display fallback when no persisted tier exists
 * (e.g. the player stable before its first season-boundary evaluation).
 */
export function deriveStableTier(stats: TierStats): StableTier {
  let tier: StableTier = 'Minor';
  for (let steps = 0; steps < 3; steps++) {
    let promoted = false;
    const rules: TierRule[] = tierRules[tier];
    for (const rule of rules) {
      const result = rule(stats);
      if (!result) continue;
      if ((TIER_RANK.get(result.newTier) ?? 0) > (TIER_RANK.get(tier) ?? 0)) {
        tier = result.newTier;
        promoted = true;
      }
      break;
    }
    if (!promoted) break;
  }
  return tier;
}

/**
 * Evaluate a single stable's stats against its current tier's rules.
 * Returns the transition (new tier + news line) or null when unchanged.
 */
function evaluateTier(
  currentTier: StableTier,
  stats: TierStats
): { newTier: StableTier; newsTemplate: string } | null {
  for (const rule of tierRules[currentTier]) {
    const result = rule(stats);
    if (result) return result;
  }
  return null;
}

/**
 * Process tier progression.
 * @param state -
 * @param newSeason -
 * @param newWeek -
 * @param rng -
 */
export function processTierProgression(
  state: GameState,
  newSeason: Season,
  newWeek: number,
  rng?: IRNGService
): StateImpact {
  if (newSeason === state.season) return {};

  const createdAt = state.meta?.createdAt || new Date(0).toISOString();
  const rngService = resolveRng(rng, hashStr(createdAt) + state.week);

  const promotionNews: string[] = [];
  const rivalsUpdates = new Map<StableId, Partial<RivalStableData>>();

  (state.rivals || []).forEach((r) => {
    const transition = evaluateTier(r.tier || 'Minor', computeTierStats(r.roster));
    if (transition) {
      promotionNews.push(transition.newsTemplate.replace('{name}', r.owner.stableName));
      // Key by rival.id (StableId), not owner.id — rivalsUpdates handler indexes by r.id.
      rivalsUpdates.set(r.id as StableId, { tier: transition.newTier });
    }
  });

  const impact: StateImpact = { rivalsUpdates };

  // The player stable evaluates against the same ladder — persisted through
  // the playerUpdate impact so the leaderboard reflects it after each season.
  if (state.player) {
    const transition = evaluateTier(
      state.player.tier || 'Minor',
      computeTierStats(state.roster || [])
    );
    if (transition) {
      promotionNews.push(transition.newsTemplate.replace('{name}', state.player.stableName));
      impact.playerUpdate = { tier: transition.newTier };
    }
  }

  if (promotionNews.length > 0) {
    impact.newsletterItems = [
      {
        id: rngService.uuid(),
        week: newWeek,
        title: 'Stable Rankings Update',
        items: promotionNews,
      },
    ];
  }

  return impact;
}
