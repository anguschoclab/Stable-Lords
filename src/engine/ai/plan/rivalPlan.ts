/**
 * Shared rival-warrior fight-plan builder — collapses the grudge-lookup +
 * `aiPlanForWarrior` tail duplicated across `getNPCPlan` (bout resolution),
 * `getAIPlan` (tournament selection), and `agentPlanForWarrior` (plan
 * persistence).
 */
import type { GameState, RivalStableData } from '@/types/state.types';
import type { OpponentDossier } from '@/types/state/game';
import type { Warrior } from '@/types/warrior.types';
import type { FightingStyle } from '@/types/shared.types';
import type { FightPlan } from '@/types/combat.types';
import { aiPlanForWarrior } from './coreGenerator';
import { hashStr } from '@/utils/random';
import { getPairKey } from '@/utils/keyUtils';

/** Options for {@link rivalFightPlan}. */
interface RivalFightPlanOpts {
  /** Opponent fighting style, when known. */
  opponentStyle?: FightingStyle;
  /**
   * Grudge-map lookup key in the OWNER-id namespace — a fallback used only
   * when `opponentStableId` is absent. (The player's `state.player.id`
   * doubles as the player-side key.)
   */
  opponentId?: string;
  /**
   * Opponent WARRIOR id — keys per-warrior dossier intel (3c). Deliberately
   * distinct from `opponentId` above: that one is the owner-namespace grudge
   * fallback, this one identifies the individual fighter. 3.3-VERIFY found
   * the collision — forwarding the grudge key into the intel slot meant
   * counters never fired in production.
   */
  opponentWarriorId?: string;
  /** Opponent's stable id — used for `agentMemory.opponentDossiers` lookup. */
  opponentStableId?: string;
  /** Explicit dossier — takes precedence over the stableId lookup. */
  dossier?: OpponentDossier;
  /** Current absolute week for intel freshness (defaults to state). */
  now?: number;
}

/**
 * The meta this stable *perceives* for plan generation (item 6b) — lagged
 * for non-Methodical owners so meta-awareness stays a belief, not
 * omniscience. Mirrors `metaLagWeeks`/`perceivedMeta` in agentCore but
 * reads the once-per-week cached lagged snapshots instead of rescanning
 * arenaHistory (bout-resolution calls this per bout).
 */
function perceivedMetaForPlanning(rival: RivalStableData, state: GameState) {
  const lag =
    rival.owner.personality === 'Methodical'
      ? 0
      : 1 + (hashStr(`${rival.owner.id}|meta-lag`) % 2);
  if (lag === 0) return state.cachedMetaDrift;
  return state.cachedLaggedMeta?.[lag] ?? state.cachedMetaDrift;
}

/**
 * Build the fight plan a rival stable's warrior commits against an opponent:
 * the shared grudge-lookup + `aiPlanForWarrior` tail. The no-rival fallback
 * (`defaultPlanForWarrior` + `killDesire: 7`) stays at the call sites.
 */
export function rivalFightPlan(
  state: GameState,
  w: Warrior,
  rival: RivalStableData,
  opts: RivalFightPlanOpts = {}
): FightPlan {
  const { opponentStyle, opponentId, opponentWarriorId, opponentStableId, dossier, now } = opts;

  // Grudge keys live in the OWNER-id namespace. The stable id identifies the
  // actual opponent and wins over a caller-supplied opponentId: a rival
  // stable resolves to its owner's id through rivalMap; anything else (the
  // player stable) uses its own id, which doubles as the player-side key.
  const grudgeKey =
    opponentStableId !== undefined
      ? (state.rivalMap?.get(opponentStableId)?.owner.id ?? opponentStableId)
      : opponentId;

  let grudgeIntensity = 0;
  if (grudgeKey) {
    const grudge = state.grudgeMap?.get(getPairKey(rival.owner.id, grudgeKey));
    grudgeIntensity = grudge?.intensity ?? 0;
  }

  return aiPlanForWarrior({
    w: w,
    personality: rival.owner.personality || 'Pragmatic',
    philosophy: rival.philosophy || 'Opportunist',
    opponentStyle: opponentStyle,
    opponentId: opponentWarriorId,
    intent: rival.strategy?.intent,
    grudgeIntensity: grudgeIntensity,
    dossier:
      dossier ??
      (opponentStableId ? rival.agentMemory?.opponentDossiers?.[opponentStableId] : undefined),
    now: now ?? state.absoluteWeek ?? state.week,
    competence: rival.owner.competence,
    // Item 6b — belief-correct meta context: Methodical owners read the
    // current meta; everyone else reacts to the cached 1–2-week-old snapshot
    // (mirrors perceivedMeta in agentCore). Reads are O(1) — the lagged
    // snapshots are cached once per week in the bout pipeline stage.
    meta: perceivedMetaForPlanning(rival, state),
    metaAdaptation: rival.owner.metaAdaptation,
  });
}
