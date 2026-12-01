import type { GameState, InsightToken, InsightTokenType } from '@/types/state.types';
import type { IRNGService } from '@/engine/core/rng/IRNGService';
import { resolveRng } from '@/utils/random';

/**
 * PatronTokenService — Manages Tournament Reward Favors.
 * These are awarded for placing in the top 3 of a tournament.
 */
export const PatronTokenService = {
  /**
   * Awards a token to the stable's pool.
   */
  awardToken(
    state: GameState,
    type: InsightTokenType,
    source: string,
    rng?: IRNGService
  ): GameState {
    const idRng = resolveRng(rng, state.week * 7919 + 23);
    const newToken: InsightToken = {
      id: idRng.uuid() as import('@/types/shared.types').InsightId,
      type,
      warriorId: '' as import('@/types/shared.types').WarriorId, // Initially unassigned
      warriorName: 'Unassigned',
      detail: `Awarded from ${source}`,
      discoveredWeek: state.week,
    };

    return {
      ...state,
      insightTokens: [...(state.insightTokens || []), newToken],
      newsletter: [
        ...(state.newsletter || []),
        {
          id: idRng.uuid(),
          week: state.week,
          title: 'Patronage Awarded',
          items: [`The stable has earned a ${type} Patron's Favor from ${source}.`],
        },
      ],
    };
  },
};
