import type { StyleStrategy } from '../types';
import { EMPTY_PASSIVE, scale } from './shared';
import {
  WS_WALL_PAR,
  WS_PASSIVE_WALL_CAP_BASE,
  WS_PASSIVE_WALL_EXCHANGE_DIV,
  WS_PASSIVE_WALL_PAR_ADD,
  WS_KILL_BONUS,
  WS_KILL_WINDOW_HP_MULT,
  WS_TEMPO_OPENING,
  WS_TEMPO_MID,
  WS_TEMPO_LATE,
  WS_ENDURANCE_MULT,
} from '@/constants/combat';

export const wallOfSteel: StyleStrategy = {
  tempo: {
    opening: WS_TEMPO_OPENING,
    mid: WS_TEMPO_MID,
    late: WS_TEMPO_LATE,
    enduranceMult: WS_ENDURANCE_MULT,
  },
  /**
   * Computes Wall of Steel's exchange-scaling defensive, parry, and initiative bonuses.
   */
  getPassive: (ctx, m) => {
    const wallBonus = Math.min(
      WS_PASSIVE_WALL_CAP_BASE + m.bonus,
      Math.floor(ctx.exchange / WS_PASSIVE_WALL_EXCHANGE_DIV)
    );
    return {
      ...EMPTY_PASSIVE,
      mastery: m.tier,
      defBonus: scale(wallBonus, m),
      parBonus: WS_WALL_PAR + (wallBonus > 0 ? WS_PASSIVE_WALL_PAR_ADD : 0),
      iniBonus: scale(wallBonus, m),
      hasPassiveNarrative: wallBonus >= 1,
    };
  },
  /**
   * Computes Wall of Steel's weight-through-the-defense kill mechanics.
   */
  getKillMechanic: () => ({
    killBonus: WS_KILL_BONUS,
    decBonus: 0,
    extendedKillWindow: false,
    killWindowHpMult: WS_KILL_WINDOW_HP_MULT,
    killNarrative: 'shifts their weight and drives through the defense!',
  }),
  /**
   * Reports no offensive or defensive tactic anti-synergy for Wall of Steel.
   */
  getAntiSynergy: () => ({ offMult: 1, defMult: 1 }),
};
