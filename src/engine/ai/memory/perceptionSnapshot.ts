/**
 * Perception snapshot — a single read-only view of the world built once per
 * tick in RivalStrategyPass and shared across every rival's agent context,
 * so per-rival perception work never re-scans arenaHistory or rankings.
 */
import type { GameState, FightSummary, RankingEntry } from '@/types/state.types';
import type { BoutOffer } from '@/types/state/rankings';
import type { StableId, WarriorId } from '@/types/shared.types';
import { computeMetaDrift, type StyleMeta } from '@/engine/analytics/metaDrift';
import { getFightsForWeek } from '@/engine/core/historyUtils';
import { isActive } from '@/engine/warrior/warriorStatus';
import { buildContenderIndex } from '@/engine/championship/arenaChampionship';
import { estimateThreat } from '@/engine/ai/memory/intelDossier';
import { resolveWarriorOwner } from '@/engine/core/warriorOwnership';
import { boutOfferAbsoluteWeek } from '@/engine/core/absoluteWeek';
import { clamp01, mapRange } from '@/utils/math';

/** How threatening the player's best-ranked warrior is vs the world field. */
export type PlayerThreatLevel = 'Dominant' | 'Moderate' | 'Neutral';

/** Recent-form window for the continuous threat score (Phase 4). */
export const THREAT_FORM_WINDOW_WEEKS = 4;
/** Component weights — v1 calibration, measurement-gated (plan item 4.0a). */
const THREAT_WEIGHT_RANK = 0.5;
const THREAT_WEIGHT_FAME = 0.3;
const THREAT_WEIGHT_FORM = 0.2;
/** Fame-share span: component saturates when the player holds 5x parity fame. */
const THREAT_FAME_SPAN = 4;
/** Band projection thresholds — v1 calibration, measurement-gated. */
export const THREAT_DOMINANT_SCORE = 0.6;
export const THREAT_MODERATE_SCORE = 0.4;

/**
 * Continuous player-threat score in [0, 1] — the Phase 4 replacement for the
 * percentile step function. Three components:
 *
 *  - rank standing (0.5): the player's best-ranked warrior percentile,
 *    inverted — the only direct measure of roster standing;
 *  - fame share (0.3): player fame relative to parity (an exactly-average
 *    stable scores 0; saturation at 5x parity) — accumulated dominance;
 *  - recent form (0.2): decisive-fight win rate over the last
 *    THREAT_FORM_WINDOW_WEEKS weeks; no fights reads neutral 0.5.
 *
 * The plan names fame share + recent win rate as the score inputs; rank is
 * retained as the third component because the band-projection compatibility
 * view must reproduce existing consumer texture, and rank is the only direct
 * measure of roster standing. Weights are v1 calibration — measurement-gated.
 */
export function computePlayerThreatScore(state: GameState): number {
  // Rank component — inverted best-rank percentile.
  let rankComponent = 0;
  const rankings = state.realmRankings;
  let totalRanked = 0;
  if (rankings) for (const _k in rankings) totalRanked++;
  if (totalRanked > 0) {
    let playerBestRank: number | null = null;
    for (const w of state.roster ?? []) {
      if (!w) continue;
      const entry = rankings[w.id];
      if (entry && (playerBestRank === null || entry.overallRank < playerBestRank)) {
        playerBestRank = entry.overallRank;
      }
    }
    if (playerBestRank !== null) {
      rankComponent = 1 - playerBestRank / totalRanked;
    }
  }

  // Fame-share component — share relative to parity, linear to the span.
  let fameComponent = 0;
  const playerFame = state.fame ?? 0;
  let totalFame = playerFame;
  let stableCount = 1;
  for (const r of state.rivals ?? []) {
    totalFame += r.fame ?? 0;
    stableCount++;
  }
  if (totalFame > 0 && playerFame > 0) {
    const share = playerFame / totalFame;
    const parity = 1 / stableCount;
    const ratio = share / parity;
    fameComponent = clamp01((ratio - 1) / THREAT_FAME_SPAN);
  }

  // Recent-form component — decisive win rate over the window, neutral 0.5
  // when the player hasn't fought (no evidence either way).
  const playerId = state.player?.id;
  const cutoff = (state.absoluteWeek ?? state.week) - THREAT_FORM_WINDOW_WEEKS;
  let wins = 0;
  let decisive = 0;
  for (const f of state.arenaHistory ?? []) {
    const fw = f.absoluteWeek ?? f.week;
    if (fw < cutoff) continue;
    if (f.stableIdA !== playerId && f.stableIdD !== playerId) continue;
    if (f.winner === null || f.winner === undefined) continue;
    decisive++;
    const playerIsA = f.stableIdA === playerId;
    if ((playerIsA && f.winner === 'A') || (!playerIsA && f.winner === 'D')) wins++;
  }
  const formComponent = decisive > 0 ? wins / decisive : 0.5;

  const score =
    THREAT_WEIGHT_RANK * rankComponent +
    THREAT_WEIGHT_FAME * fameComponent +
    THREAT_WEIGHT_FORM * formComponent;
  return clamp01(score);
}

/**
 * Continuous dominance pressure — the shared normalization every migrated
 * consumer scales with: zero at or below score 0.2, saturated at the Dominant
 * threshold 0.6. Linear ramp through the Moderate band, so consumers migrate
 * off the band step-function without inventing their own scalings.
 */
export function dominancePressure(score: number): number {
  return mapRange(score, 0.2, THREAT_DOMINANT_SCORE, 0, 1);
}

/**
 * Projects the continuous threat score onto the legacy Neutral/Moderate/Dominant
 * band ladder consumed by older rival-AI decision texture.
 */
export function threatLevelFromScore(score: number): PlayerThreatLevel {
  if (score >= THREAT_DOMINANT_SCORE) return 'Dominant';
  if (score >= THREAT_MODERATE_SCORE) return 'Moderate';
  return 'Neutral';
}

/**
 * Computes how threatening the player is relative to the world.
 * Since Phase 4 this is the band projection of the continuous score
 * (computePlayerThreatScore) — the percentile step function is retired.
 */
export function computePlayerThreatLevel(state: GameState): PlayerThreatLevel {
  return threatLevelFromScore(computePlayerThreatScore(state));
}

/** The shared read-only world view consumed by every rival's agent context. */
export interface PerceptionSnapshot {
  /** World meta drift (cached meta if the state already computed one). */
  meta: StyleMeta;
  /** This week's resolved fights. */
  weekFights: FightSummary[];
  /** stableId → active roster size. */
  activeRosterSize: Map<StableId, number>;
  /** warriorId → ranking entry (index over state.realmRankings). */
  rankingsByWarrior: Map<WarriorId, RankingEntry>;
  /** stableId → true if that stable had a warrior fight this week. */
  foughtThisWeek: Set<string>;
  /** arenaId → reigning champion warriorId (any lifecycle status). */
  championByArena: Map<string, WarriorId>;
  /** champion warriorId → arenaIds held (reverse index of championByArena). */
  arenasHeldByChampion: Map<WarriorId, string[]>;
  /** arenaId → top-N eligible contender ids (rankContenders order), built
   *  once per tick so crown campaigning never re-ranks ladders per rival. */
  contenderIndexByArena: Map<string, WarriorId[]>;
  weather: GameState['weather'];
  crowdMood: GameState['crowdMood'];
  recruitPoolSize: number;
  hiringPoolSize: number;
  /** Compact player summary every agent may consider. */
  player: {
    stableId: StableId;
    fame: number;
    treasury: number;
    activeRosterSize: number;
  };
  absoluteWeek: number;
  /** Player threat rating — pure f(state), hoisted out of createAgentContext. */
  playerThreatLevel: PlayerThreatLevel;
  /** Continuous threat score (Phase 4) — the level is its band projection. */
  playerThreatScore: number;
  /** stableId → dossier threat estimate (estimateThreat formula verbatim). */
  threatByStableId: Map<StableId, number>;
  /** warriorId → owning stableId for every weekFights participant
   *  (undefined = unowned/dead — the roster-scan miss is cached once). */
  weekFightStableOf: Map<WarriorId, StableId | undefined>;
  /** Every rival owner.id in declaration order — refreshKnownRivals filters. */
  knownRivalOwnerIds: StableId[];
  /** lag-weeks → meta drift computed over history truncated at absoluteWeek-lag.
   *  Non-Methodical owners perceive 1–2 week old meta; both lags prebuilt. */
  laggedMetaByLag: Map<number, StyleMeta>;
  /** Warriors signed to an upcoming title bout (titleArenaId + Signed +
   *  boutOfferAbsoluteWeek >= now) — they rest until the bout resolves. */
  signedUpcomingTitleIds: Set<string>;
  /** Live title offers (titleArenaId + Signed|Proposed) in boutOffers order —
   *  intelWorker's per-rival opponent picks iterate this pre-filtered list
   *  instead of rescanning the whole offers map. */
  titleOffers: BoutOffer[];
}

/**
 * Build the once-per-tick snapshot: meta drift, this week's fights, per-stable
 * roster sizes, rankings index, and a compact player summary.
 */
/** stableId-keyed facts indexed once over the rival list + player. */
function indexStableFacts(
  state: GameState,
  absoluteWeek: number,
  playerActive: number
): {
  activeRosterSize: Map<StableId, number>;
  threatByStableId: Map<StableId, number>;
  knownRivalOwnerIds: StableId[];
} {
  const activeRosterSize = new Map<StableId, number>();
  const threatByStableId = new Map<StableId, number>();
  const knownRivalOwnerIds: StableId[] = [];
  for (const rival of state.rivals ?? []) {
    activeRosterSize.set(
      rival.id,
      rival.roster.reduce((c, w) => (isActive(w) ? c + 1 : c), 0)
    );
    threatByStableId.set(
      rival.id,
      estimateThreat(rival.id, rival.fame ?? rival.owner.fame ?? 0, absoluteWeek)
    );
    knownRivalOwnerIds.push(rival.owner.id);
  }
  activeRosterSize.set(state.player.id, playerActive);
  threatByStableId.set(
    state.player.id,
    estimateThreat(state.player.id, state.fame ?? 0, absoluteWeek)
  );
  return { activeRosterSize, threatByStableId, knownRivalOwnerIds };
}

/** Per-fight participant indexes: who fought (by stable) and who owns whom. */
function indexWeekFights(
  state: GameState,
  weekFights: FightSummary[]
): {
  foughtThisWeek: Set<string>;
  weekFightStableOf: Map<WarriorId, StableId | undefined>;
} {
  const foughtThisWeek = new Set<string>();
  const weekFightStableOf = new Map<WarriorId, StableId | undefined>();
  const warriorToStable = state.warriorToStableMap;
  for (const fight of weekFights) {
    const a = warriorToStable?.get(fight.warriorIdA)?.stableId;
    const d = warriorToStable?.get(fight.warriorIdD)?.stableId;
    if (a) foughtThisWeek.add(a);
    if (d) foughtThisWeek.add(d);
    // One ownership resolution per participant — dead fighters cache their
    // roster-scan miss once instead of once per observing rival.
    if (!weekFightStableOf.has(fight.warriorIdA)) {
      weekFightStableOf.set(
        fight.warriorIdA,
        (a ?? resolveWarriorOwner(state, fight.warriorIdA)?.stableId) as StableId | undefined
      );
    }
    if (!weekFightStableOf.has(fight.warriorIdD)) {
      weekFightStableOf.set(
        fight.warriorIdD,
        (d ?? resolveWarriorOwner(state, fight.warriorIdD)?.stableId) as StableId | undefined
      );
    }
  }
  return { foughtThisWeek, weekFightStableOf };
}

/** One offers pass → signed-upcoming-title warrior ids + the ordered list
 *  of live title offers (Signed|Proposed) the intel pickers rescan per rival. */
function titleOfferIndex(
  state: GameState,
  now: number
): { signedUpcomingTitleIds: Set<string>; titleOffers: BoutOffer[] } {
  const ids = new Set<string>();
  const titleOffers: BoutOffer[] = [];
  for (const offer of Object.values(state.boutOffers ?? {})) {
    if (!offer.titleArenaId) continue;
    if (offer.status !== 'Signed' && offer.status !== 'Proposed') continue;
    titleOffers.push(offer);
    if (offer.status === 'Signed' && boutOfferAbsoluteWeek(offer) >= now) {
      for (const wId of offer.warriorIds) ids.add(wId as string);
    }
  }
  return { signedUpcomingTitleIds: ids, titleOffers };
}

/** Metas for the two non-Methodical perception delays — one history pass. */
function laggedMetaMap(state: GameState, absoluteWeek: number): Map<number, StyleMeta> {
  const history = state.arenaHistory ?? [];
  const cutoff1 = absoluteWeek - 1;
  const cutoff2 = absoluteWeek - 2;
  const lag1History: typeof history = [];
  const lag2History: typeof history = [];
  for (const f of history) {
    const wk = f.absoluteWeek ?? f.week;
    if (wk <= cutoff2) lag2History.push(f);
    if (wk <= cutoff1) lag1History.push(f);
  }
  return new Map<number, StyleMeta>([
    [1, computeMetaDrift(lag1History)],
    [2, computeMetaDrift(lag2History)],
  ]);
}

/** Builds the once-per-tick world view every rival's agent context shares. */
export function buildPerceptionSnapshot(state: GameState): PerceptionSnapshot {
  const absoluteWeek = state.absoluteWeek ?? state.week;
  const weekFights = getFightsForWeek(state.arenaHistory ?? [], absoluteWeek);
  const playerActive = (state.roster ?? []).reduce((c, w) => (isActive(w) ? c + 1 : c), 0);
  const { activeRosterSize, threatByStableId, knownRivalOwnerIds } = indexStableFacts(
    state,
    absoluteWeek,
    playerActive
  );
  const { foughtThisWeek, weekFightStableOf } = indexWeekFights(state, weekFights);

  const rankingsByWarrior = new Map<WarriorId, RankingEntry>();
  for (const [wid, entry] of Object.entries(state.realmRankings ?? {})) {
    rankingsByWarrior.set(wid as WarriorId, entry);
  }

  const championByArena = new Map<string, WarriorId>();
  const arenasHeldByChampion = new Map<WarriorId, string[]>();
  for (const [arenaId, t] of Object.entries(state.arenaChampions ?? {})) {
    const champId = t?.champion?.warriorId;
    if (!champId) continue;
    championByArena.set(arenaId, champId);
    arenasHeldByChampion.set(champId, [...(arenasHeldByChampion.get(champId) ?? []), arenaId]);
  }

  const playerThreatScoreValue = computePlayerThreatScore(state);

  return {
    meta: state.cachedMetaDrift ?? computeMetaDrift(state.arenaHistory ?? []),
    weekFights,
    activeRosterSize,
    rankingsByWarrior,
    foughtThisWeek,
    championByArena,
    arenasHeldByChampion,
    contenderIndexByArena: buildContenderIndex(state),
    weather: state.weather,
    crowdMood: state.crowdMood,
    recruitPoolSize: (state.recruitPool ?? []).length,
    hiringPoolSize: (state.hiringPool ?? []).length,
    player: {
      stableId: state.player.id,
      fame: state.fame ?? 0,
      treasury: state.treasury ?? 0,
      activeRosterSize: playerActive,
    },
    absoluteWeek,
    playerThreatLevel: threatLevelFromScore(playerThreatScoreValue),
    playerThreatScore: playerThreatScoreValue,
    threatByStableId,
    weekFightStableOf,
    knownRivalOwnerIds,
    laggedMetaByLag: laggedMetaMap(state, absoluteWeek),
    ...titleOfferIndex(state, absoluteWeek),
  };
}
