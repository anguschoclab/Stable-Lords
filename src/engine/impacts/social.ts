/**
 * Social Domain Impacts
 * Handles owner grudges, rivalries, player challenges, player avoids, and unacknowledged deaths.
 */
import type { GameState, Owner, OwnerGrudge, Rivalry } from '@/types/state.types';

/**
 * Apply owner grudges to state.
 */
const ownerGrudges = (state: GameState, value: OwnerGrudge[]) => {
  state.ownerGrudges = value;
};

/**
 * Apply rivalries to state.
 */
const rivalries = (state: GameState, value: Rivalry[]) => {
  state.rivalries = value;
};

/**
 * Apply player challenges to state.
 */
const playerChallenges = (state: GameState, value: string[]) => {
  state.playerChallenges = [...(state.playerChallenges || []), ...value];
};

/**
 * Apply player avoids to state.
 */
const playerAvoids = (state: GameState, value: string[]) => {
  state.playerAvoids = [...(state.playerAvoids || []), ...value];
};

/**
 * Apply player stable avoids to state.
 */
const playerStableAvoids = (state: GameState, value: string[]) => {
  state.playerStableAvoids = [...(state.playerStableAvoids || []), ...value];
};

/**
 * Apply unacknowledged deaths to state.
 */
const unacknowledgedDeaths = (state: GameState, value: string[]) => {
  state.unacknowledgedDeaths = [...(state.unacknowledgedDeaths || []), ...value];
};

/**
 * Apply a partial player-owner update — shallow field merge.
 */
const playerUpdate = (state: GameState, value: Partial<Owner>) => {
  if (state.player) state.player = { ...state.player, ...value };
};

/**
 * Social impact handlers map.
 */
export const socialHandlers = {
  ownerGrudges,
  rivalries,
  playerChallenges,
  playerAvoids,
  playerStableAvoids,
  unacknowledgedDeaths,
  playerUpdate,
};
