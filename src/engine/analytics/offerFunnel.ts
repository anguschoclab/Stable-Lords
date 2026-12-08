/**
 * Offer-funnel analytics — measures the flow of bout offers to the player
 * stable: which channel produces them, whose gates they survive, why rivals
 * decline, how often opponents repeat, and how dominant the player was when
 * it all happened. Pure deterministic reduction over per-week GameState
 * observations — the diagnostic driver lives in scripts/offer-funnel-diag.ts.
 *
 * Dominance bands replicate the computePlayerThreatLevel percentile ternary
 * (top 15% / top 40% / rest) so funnel numbers line up with the threat model
 * the AI actually uses.
 */
import type { GameState, BoutOffer, Warrior } from '@/types/state.types';
import { ATTRIBUTE_KEYS } from '@/types/shared.types';
import { displayWeek } from '@/engine/core/absoluteWeek';
import { getFightsForWeek } from '@/engine/core/historyUtils';
import { BID_MATCHMAKING_ID } from '@/engine/ai/workers/competitionWorker/boutBidding/generation';

/** Player dominance band — same boundaries as the threat ternary. */
export type DominanceBand = 'Dominant' | 'Moderate' | 'Neutral';

/** Sum of the seven trainable/fixed attributes — the raw power budget. */
export function attributeTotal(w: Warrior): number {
  let tot = 0;
  for (const k of ATTRIBUTE_KEYS) tot += w.attributes[k] ?? 0;
  return tot;
}

/**
 * Continuous version of computePlayerThreatLevel: the player's best-ranked
 * warrior's percentile in the realm field (lower = more dominant), or null
 * when the player has no ranked warrior.
 */
export function playerRankPercentile(state: GameState): number | null {
  const rankings = state.realmRankings;
  if (!rankings) return null;
  let totalRanked = 0;
  for (const _k in rankings) totalRanked++;
  if (totalRanked === 0) return null;

  let best: number | null = null;
  for (const w of state.roster ?? []) {
    const entry = rankings[w.id];
    if (entry && (best === null || entry.overallRank < best)) best = entry.overallRank;
  }
  return best === null ? null : best / totalRanked;
}

/** Band boundaries identical to the threat ternary in perceptionSnapshot. */
export function bandForPercentile(percentile: number | null): DominanceBand {
  if (percentile !== null && percentile <= 0.15) return 'Dominant';
  if (percentile !== null && percentile <= 0.4) return 'Moderate';
  return 'Neutral';
}

/** Offer supply channel — who brokered the bout. */
type OfferChannel = 'rival-bid' | 'promoter' | 'title';

/** Classify an offer's supply channel: title bout, rival bid, or promoter. */
export function channelOf(offer: BoutOffer): OfferChannel {
  if (offer.titleArenaId) return 'title';
  return (offer.promoterId as string) === BID_MATCHMAKING_ID ? 'rival-bid' : 'promoter';
}

/** One player-involving offer's lifecycle as the funnel sees it. */
interface FunnelOfferRecord {
  offerId: string;
  channel: OfferChannel;
  createdWeek: number;
  bandAtCreation: DominanceBand;
  playerWarriorIds: string[];
  opponentWarriorIds: string[];
  /** opponent.fame − playerWarrior.fame at creation (first participant pair). */
  opponentFameDelta: number | null;
  outcome: 'signed' | 'rejected' | 'expired' | 'unresolved';
  /** Per-participant terminal responses, keyed by warrior id. */
  rivalResponses: Record<string, string>;
  playerResponses: Record<string, string>;
  /** Decline/counter reason codes persisted by the rival verdict sweep. */
  rivalReasons: Record<string, string>;
  terminalWeek: number;
}

/** A minted rival stable detected mid-run. */
interface MintObservation {
  absoluteWeek: number;
  seasonalWeek: number;
  stableId: string;
  warriorTots: number[];
  /** Median attribute total across every living rival warrior that week. */
  worldMedianTot: number;
}

/** Internal per-offer tracking state across weekly observations. */
interface TrackedOffer {
  record: FunnelOfferRecord;
  status: string;
  responses: Record<string, string>;
  notes: Record<string, string>;
}

/** Aggregated funnel metrics for one player-dominance band. */
interface BandSummary {
  weeks: number;
  offersCreated: number;
  offersPerWeek: number;
  byChannel: Record<OfferChannel, number>;
  outcomes: Record<FunnelOfferRecord['outcome'], number>;
  rivalResponses: Record<string, number>;
  rivalReasons: Record<string, number>;
  playerResponses: Record<string, number>;
  opponentFameDeltas: number[];
  playerFights: number;
  repeatFights: number;
  repeatRate: number;
  uniqueOpponents: number;
  /** 1.0d split — intra-stable spam isolated from real cross-stable supply. */
  intraOffersCreated: number;
  crossOffersCreated: number;
  intraOutcomes: Record<FunnelOfferRecord['outcome'], number>;
  crossOutcomes: Record<FunnelOfferRecord['outcome'], number>;
  /** Stablemate fights — zero-sum within the player's roster, excluded from
   *  every supply metric but visible as the noise they are. */
  intraFights: number;
}

/** Full funnel reduction across the run. */
export interface FunnelSummary {
  bands: Record<DominanceBand, BandSummary>;
  mints: MintObservation[];
  /** Median world attribute total sampled weekly (for the power curve). */
  powerCurve: { absoluteWeek: number; seasonalWeek: number; medianTot: number }[];
  totals: {
    weeks: number;
    offersCreated: number;
    playerFights: number;
    repeatFights: number;
  };
  /** Per-offer terminal lifecycles — the diagnostic's raw evidence. */
  offerRecords: FunnelOfferRecord[];
}

const emptyBand = (): BandSummary => ({
  weeks: 0,
  offersCreated: 0,
  offersPerWeek: 0,
  byChannel: { 'rival-bid': 0, promoter: 0, title: 0 },
  outcomes: { signed: 0, rejected: 0, expired: 0, unresolved: 0 },
  rivalResponses: {},
  rivalReasons: {},
  playerResponses: {},
  opponentFameDeltas: [],
  playerFights: 0,
  repeatFights: 0,
  repeatRate: 0,
  uniqueOpponents: 0,
  intraOffersCreated: 0,
  crossOffersCreated: 0,
  intraOutcomes: { signed: 0, rejected: 0, expired: 0, unresolved: 0 },
  crossOutcomes: { signed: 0, rejected: 0, expired: 0, unresolved: 0 },
  intraFights: 0,
});

/** Window for repeat-pairing measurement — mirrors historyLogic's 8 weeks. */
const FUNNEL_REPEAT_WINDOW_WEEKS = 8;

/**
 * Stateful per-week collector. Feed it the post-advance state once per week
 * (read synchronously — harness states are mutated in place across weeks),
 * then call summary() at the end of the run.
 */
/** Internal mutable tracker state shared by the scanner helpers. */
interface TrackerState {
  tracked: Map<string, TrackedOffer>;
  finalized: FunnelOfferRecord[];
  mints: MintObservation[];
  powerCurve: FunnelSummary['powerCurve'];
  seenRivalIds: Set<string> | null;
  fightPairWindow: { key: string; week: number; opponentId: string }[];
  fightPairKeys: Set<string>;
  fightPairsByBand: Record<
    DominanceBand,
    { total: number; repeats: number; opponents: Set<string>; intraFights: number }
  >;
  bandWeeks: Record<DominanceBand, number>;
  totalWeeks: number;
}

/** Per-week observation context shared by the scanner helpers. */
interface ObserveCtx {
  t: TrackerState;
  state: GameState;
  playerIds: Set<string>;
  info: Map<string, { fame: number; isPlayer: boolean }>;
  band: DominanceBand;
  absoluteWeek: number;
  seasonal: number;
  rivalIds: Set<string>;
  medianTot: number;
}

/** Median of an already-sorted numeric array (0 when empty). */
function medianOf(sorted: number[]): number {
  if (sorted.length === 0) return 0;
  if (sorted.length % 2 === 1) return sorted[(sorted.length - 1) / 2] ?? 0;
  return Math.floor(((sorted[sorted.length / 2 - 1] ?? 0) + (sorted[sorted.length / 2] ?? 0)) / 2);
}

/** Build the weekly participant index: player ids, warrior fame table, rival ids. */
function buildParticipantIndex(state: GameState): {
  playerIds: Set<string>;
  info: Map<string, { fame: number; isPlayer: boolean }>;
  rivalIds: Set<string>;
  medianTot: number;
} {
  const playerIds = new Set<string>((state.roster ?? []).map((w) => w.id as string));
  const info = new Map<string, { fame: number; isPlayer: boolean }>();
  for (const w of state.roster ?? []) {
    info.set(w.id as string, { fame: w.fame ?? 0, isPlayer: true });
  }
  const rivalIds = new Set<string>();
  const tots: number[] = [];
  for (const r of state.rivals ?? []) {
    rivalIds.add(r.id as string);
    for (const w of r.roster) {
      info.set(w.id as string, { fame: w.fame ?? 0, isPlayer: false });
      tots.push(attributeTotal(w));
    }
  }
  tots.sort((a, b) => a - b);
  return { playerIds, info, rivalIds, medianTot: medianOf(tots) };
}

/** Detect stables absent from last week's snapshot and record them as mints. */
function scanMints(c: ObserveCtx): void {
  const { t, state, rivalIds, medianTot, absoluteWeek, seasonal } = c;
  if (t.seenRivalIds === null) {
    t.seenRivalIds = rivalIds; // initial world — not a mint event
    return;
  }
  for (const r of state.rivals ?? []) {
    if (t.seenRivalIds.has(r.id as string)) continue;
    t.mints.push({
      absoluteWeek,
      seasonalWeek: seasonal,
      stableId: r.id as string,
      warriorTots: r.roster.map((w) => attributeTotal(w)),
      worldMedianTot: medianTot,
    });
  }
  t.seenRivalIds = rivalIds;
}

/** Open a tracking record for a newly-seen player-involving offer. */
function openTracking(
  offer: BoutOffer,
  c: ObserveCtx,
  playerParticipants: string[],
  opponents: string[]
): TrackedOffer {
  const { band, absoluteWeek, info } = c;
  const pw = playerParticipants[0];
  const ow = opponents[0];
  const pFame = pw !== undefined ? info.get(pw)?.fame : undefined;
  const oFame = ow !== undefined ? info.get(ow)?.fame : undefined;
  return {
    record: {
      offerId: offer.id as string,
      channel: channelOf(offer),
      createdWeek: offer.createdAbsoluteWeek ?? absoluteWeek,
      bandAtCreation: band,
      playerWarriorIds: playerParticipants,
      opponentWarriorIds: opponents,
      opponentFameDelta: pFame !== undefined && oFame !== undefined ? oFame - pFame : null,
      outcome: 'unresolved',
      rivalResponses: {},
      playerResponses: {},
      rivalReasons: {},
      terminalWeek: absoluteWeek,
    },
    status: offer.status,
    responses: { ...(offer.responses as Record<string, string>) },
    notes: { ...((offer.responseNotes ?? {}) as Record<string, string>) },
  };
}

/** Scan live offers: open new tracking records, refresh existing snapshots. */
function scanOffers(c: ObserveCtx): Set<string> {
  const { t, state, playerIds } = c;
  const presentIds = new Set<string>();
  for (const offer of Object.values(state.boutOffers ?? {})) {
    if (!offer) continue;
    // Plain iteration: warriorIds is always a pair — array .filter/.find in
    // the outer offers loop reads as a linear scan to the perf ratchet.
    const playerParticipants: string[] = [];
    const opponents: string[] = [];
    for (const id of offer.warriorIds) {
      if (playerIds.has(id as string)) playerParticipants.push(id as string);
      else opponents.push(id as string);
    }
    if (playerParticipants.length === 0) continue;
    presentIds.add(offer.id as string);
    const existing = t.tracked.get(offer.id as string);
    if (!existing) {
      const fresh = openTracking(
        offer,
        c,
        playerParticipants.map((id) => id as string),
        opponents
      );
      t.tracked.set(offer.id as string, fresh);
      t.finalized.push(fresh.record); // outcome/fields mutated in place on finalize
    } else {
      existing.status = offer.status;
      existing.responses = { ...(offer.responses as Record<string, string>) };
      existing.notes = { ...((offer.responseNotes ?? {}) as Record<string, string>) };
    }
  }
  return presentIds;
}

/** Finalize tracked offers that left the map or the Proposed state. */
function finalizeTracked(t: TrackerState, presentIds: Set<string>, absoluteWeek: number): void {
  for (const [id, tracked] of t.tracked) {
    const gone = !presentIds.has(id);
    const terminal = tracked.status !== 'Proposed';
    if (!gone && !terminal) continue;
    const rec = tracked.record;
    rec.terminalWeek = absoluteWeek;
    rec.outcome = tracked.status === 'Signed' ? 'signed' : terminal ? 'rejected' : 'expired';
    for (const wid of rec.opponentWarriorIds) {
      const resp = tracked.responses[wid];
      if (resp) rec.rivalResponses[wid] = resp;
      const note = tracked.notes[wid];
      if (note) rec.rivalReasons[wid] = note;
    }
    for (const wid of rec.playerWarriorIds) {
      const resp = tracked.responses[wid];
      if (resp) rec.playerResponses[wid] = resp;
    }
    t.tracked.delete(id);
  }
}

/** Measure repeat pairings over player-involved fights in the resolution week. */
function scanFightPairs(
  t: TrackerState,
  state: GameState,
  playerIds: Set<string>,
  band: DominanceBand,
  absoluteWeek: number
): void {
  // Observation is post-finalize: state.absoluteWeek has already advanced past
  // the week whose bouts just resolved. Those fights are stamped with the
  // resolution week — the PREVIOUS absolute week — not the observed one.
  const weekFights = getFightsForWeek(state.arenaHistory ?? [], absoluteWeek - 1);
  for (const fight of weekFights) {
    const aPlayer = playerIds.has(fight.warriorIdA as string);
    const dPlayer = playerIds.has(fight.warriorIdD as string);
    if (!aPlayer && !dPlayer) continue;
    // 1.0d: a stablemate bout is zero-sum within the roster — it consumes a
    // warrior-week without supplying competition. Counted as noise, never as
    // a player fight, repeat pairing, or 'unique opponent'.
    if (aPlayer && dPlayer) {
      t.fightPairsByBand[band].intraFights++;
      continue;
    }
    const playerWid = (aPlayer ? fight.warriorIdA : fight.warriorIdD) as string;
    const oppWid = (aPlayer ? fight.warriorIdD : fight.warriorIdA) as string;
    const key = [playerWid, oppWid].sort().join('|');
    const prior = t.fightPairKeys.has(key);
    const cell = t.fightPairsByBand[band];
    cell.total++;
    if (prior) cell.repeats++;
    cell.opponents.add(oppWid);
    t.fightPairKeys.add(key);
    t.fightPairWindow.push({ key, week: absoluteWeek, opponentId: oppWid });
  }
  while (
    t.fightPairWindow.length > 0 &&
    (t.fightPairWindow[0]?.week ?? 0) < absoluteWeek - FUNNEL_REPEAT_WINDOW_WEEKS
  ) {
    const evicted = t.fightPairWindow.shift();
    if (evicted) t.fightPairKeys.delete(evicted.key);
  }
}

/** Reduce finalized records into per-band funnel counters. */
function reduceBands(t: TrackerState): {
  bands: Record<DominanceBand, BandSummary>;
  offersCreated: number;
} {
  const bands: Record<DominanceBand, BandSummary> = {
    Dominant: emptyBand(),
    Moderate: emptyBand(),
    Neutral: emptyBand(),
  };
  let offersCreated = 0;
  for (const rec of t.finalized) {
    if (rec.outcome === 'unresolved') continue;
    const b = bands[rec.bandAtCreation];
    b.offersCreated++;
    offersCreated++;
    b.byChannel[rec.channel]++;
    b.outcomes[rec.outcome]++;
    // 1.0d: intra-stable spam (no non-player participant) is tracked apart
    // from real cross-stable supply — lumping them made the elite baseline's
    // expiry mass unreadable.
    if (rec.opponentWarriorIds.length === 0) {
      b.intraOffersCreated++;
      b.intraOutcomes[rec.outcome]++;
    } else {
      b.crossOffersCreated++;
      b.crossOutcomes[rec.outcome]++;
    }
    if (rec.opponentFameDelta !== null) b.opponentFameDeltas.push(rec.opponentFameDelta);
    for (const resp of Object.values(rec.rivalResponses)) {
      b.rivalResponses[resp] = (b.rivalResponses[resp] ?? 0) + 1;
    }
    for (const reason of Object.values(rec.rivalReasons)) {
      b.rivalReasons[reason] = (b.rivalReasons[reason] ?? 0) + 1;
    }
    for (const resp of Object.values(rec.playerResponses)) {
      b.playerResponses[resp] = (b.playerResponses[resp] ?? 0) + 1;
    }
  }
  return { bands, offersCreated };
}

/** Create the weekly offer-funnel tracker: observe once per post-advance week. */
export function createOfferFunnelTracker() {
  const t: TrackerState = {
    tracked: new Map<string, TrackedOffer>(),
    finalized: [],
    mints: [],
    powerCurve: [],
    seenRivalIds: null,
    fightPairWindow: [],
    fightPairKeys: new Set<string>(),
    fightPairsByBand: {
      Dominant: { total: 0, repeats: 0, opponents: new Set(), intraFights: 0 },
      Moderate: { total: 0, repeats: 0, opponents: new Set(), intraFights: 0 },
      Neutral: { total: 0, repeats: 0, opponents: new Set(), intraFights: 0 },
    },
    bandWeeks: { Dominant: 0, Moderate: 0, Neutral: 0 },
    totalWeeks: 0,
  };

  function observe(state: GameState): void {
    t.totalWeeks++;
    const absoluteWeek = state.absoluteWeek ?? state.week;
    const seasonal = displayWeek(absoluteWeek);
    const band = bandForPercentile(playerRankPercentile(state));
    t.bandWeeks[band]++;

    const idx = buildParticipantIndex(state);
    t.powerCurve.push({ absoluteWeek, seasonalWeek: seasonal, medianTot: idx.medianTot });
    const c: ObserveCtx = {
      t,
      state,
      playerIds: idx.playerIds,
      info: idx.info,
      band,
      absoluteWeek,
      seasonal,
      rivalIds: idx.rivalIds,
      medianTot: idx.medianTot,
    };
    scanMints(c);
    const presentIds = scanOffers(c);
    finalizeTracked(t, presentIds, absoluteWeek);
    scanFightPairs(t, state, idx.playerIds, band, absoluteWeek);
  }

  function summary(): FunnelSummary {
    const { bands, offersCreated } = reduceBands(t);
    let playerFights = 0;
    let repeatFights = 0;
    for (const band of ['Dominant', 'Moderate', 'Neutral'] as const) {
      const b = bands[band];
      b.weeks = t.bandWeeks[band];
      b.offersPerWeek = b.weeks > 0 ? b.offersCreated / b.weeks : 0;
      const cell = t.fightPairsByBand[band];
      b.playerFights = cell.total;
      b.repeatFights = cell.repeats;
      b.repeatRate = cell.total > 0 ? cell.repeats / cell.total : 0;
      b.uniqueOpponents = cell.opponents.size;
      b.intraFights = cell.intraFights;
      playerFights += cell.total;
      repeatFights += cell.repeats;
    }
    return {
      bands,
      mints: t.mints,
      powerCurve: t.powerCurve,
      totals: { weeks: t.totalWeeks, offersCreated, playerFights, repeatFights },
      offerRecords: t.finalized,
    };
  }

  return { observe, summary };
}
