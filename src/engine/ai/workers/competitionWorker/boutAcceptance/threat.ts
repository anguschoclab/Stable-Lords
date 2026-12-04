import type { Warrior, RivalStableData, GameState } from '@/types/state.types';
import { resolveWarriorOwner } from '@/engine/core/warriorOwnership';
import { computePlayerThreatLevel, type PlayerThreatLevel } from '@/engine/ai/agentCore';
import { computePlayerThreatScore } from '@/engine/ai/memory/perceptionSnapshot';

/**
 * Observed-danger flag (opponent stable witnessed brawling high-OE) and the
 * player-threat level for player-bound offers.
 */
export function buildThreatContext(
  rival: RivalStableData,
  opponent: Warrior | undefined,
  state: GameState | undefined
): { observedDanger: boolean; playerThreat: PlayerThreatLevel; playerThreatScore: number } {
  // Observed danger: witnessed-tells dossiers that saw the opponent's stable
  // brawl high-OE tighten the style-matchup tolerance for calculating owners.
  const oppStableInfo = opponent && state ? resolveWarriorOwner(state, opponent.id) : undefined;
  const oppTells = oppStableInfo?.stableId
    ? rival.agentMemory?.opponentDossiers?.[oppStableInfo.stableId]?.observedTells
    : undefined;
  const observedDanger = !!oppTells && oppTells.samples >= 2 && oppTells.oe >= 0.7;

  // Player-bound offers: when the player's stable dominates the realm
  // rankings, rival owners adjust — calculating camps refuse to feed the
  // dominant stable, Showmen chase the upset, and everyone negotiates harder
  // because the dominant stable can afford it.
  const playerBound = !!opponent && !!state && (oppStableInfo?.isPlayer ?? false);
  const playerThreat: PlayerThreatLevel =
    playerBound && state ? computePlayerThreatLevel(state) : 'Neutral';
  // Continuous companion — negotiation pressure scales with the score, not
  // the band step. Non-player-bound offers read zero pressure.
  const playerThreatScore = playerBound && state ? computePlayerThreatScore(state) : 0;

  return { observedDanger, playerThreat, playerThreatScore };
}
