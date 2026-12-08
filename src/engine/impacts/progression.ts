import type { GameState, ProgressionState } from '@/types/state.types';

/**
 * Applies a progression-state replacement impact in place.
 */
const progression = (state: GameState, value: ProgressionState) => {
  state.progression = value;
};

export const progressionHandlers = { progression };
