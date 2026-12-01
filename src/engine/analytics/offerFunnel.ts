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
export type OfferChannel = 'rival-bid' | 'promoter' | 'title';

/** Classify an offer's supply channel: title bout, rival bid, or promoter. */
export function channelOf(offer: BoutOffer): OfferChannel {
  if (offer.titleArenaId) return 'title';
  return (offer.promoterId as string) === BID_MATCHMAKING_ID ? 'rival-bid' : 'promoter';
}

/** One player-involving offer's lifecycle as the funnel sees it. */
export interface FunnelOfferRecord {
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
export interface MintObservation {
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
export interface BandSummary {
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
});

/** Window for repeat-pairing measurement — mirrors historyLogic's 8 weeks. */
export const FUNNEL_REPEAT_WINDOW_WEEKS = 8;

/**
 * Stateful per-week collector. Feed it the post-advance state once per week
 * (read synchronously — harness states are mutated in place across weeks),
 * then call summary() at the end of the run.
 */
export function createOfferFunnelTracker() {
  const tracked = new Map<string, TrackedOffer>();
  const finalized: FunnelOfferRecord[] = [];
  const mints: MintObservation[] = [];
  const powerCurve: FunnelSummary['powerCurve'] = [];
  let seenRivalIds: Set<string> | null = null;
  // Sliding window of player-involved fight pairs: sorted-pair key → week.
  const fightPairWindow: { key: string; week: number; opponentId: string }[] = [];
  const fightPairsByBand: Record<DominanceBand, { total: number; repeats: number; opponents: Set<string> }> = {
    Dominant: { total: 0, repeats: 0, opponents: new Set() },
    Moderate: { total: 0, repeats: 0, opponents: new Set() },
    Neutral: { total: 0, repeats: 0, opponents: new Set() },
  };
  const bandWeeks: Record<DominanceBand, number> = { Dominant: 0, Moderate: 0, Neutral: 0 };
  let totalWeeks = 0;

  function observe(state: GameState): void {
    totalWeeks++;
    const absoluteWeek = state.absoluteWeek ?? state.week;
    const seasonal = displayWeek(absoluteWeek);
    const percentile = playerRankPercentile(state);
    const band = bandForPercentile(percentile);
    bandWeeks[band]++;

    // ── Participant index: warriorId → { fame, stableId, isPlayer } ──
    const playerIds = new Set<string>((state.roster ?? []).map((w) => w.id as string));
    const info = new Map<string, { fame: number; isPlayer: boolean }>();
    for (const w of state.roster ?? []) {
      info.set(w.id as string, { fame: w.fame ?? 0, isPlayer: true });
    }
    const rivalIds = new Set<string>();
    const totSorted: number[] = [];
    for (const r of state.rivals ?? []) {
      rivalIds.add(r.id as string);
      for (const w of r.roster) {
        info.set(w.id as string, { fame: w.fame ?? 0, isPlayer: false });
        const tot = attributeTotal(w);
        totSorted.push(tot);
      }
    }
    totSorted.sort((a, b) => a - b);
    const medianTot =
      totSorted.length === 0
        ? 0
        : totSorted.length % 2 === 1
          ? (totSorted[(totSorted.length - 1) / 2] ?? 0)
          : Math.floor(
              ((totSorted[totSorted.length / 2 - 1] ?? 0) + (totSorted[totSorted.length / 2] ?? 0)) / 2
            );
    powerCurve.push({ absoluteWeek, seasonalWeek: seasonal, medianTot });

    // ── Mint detection: rival ids not present in last week's snapshot ──
    if (seenRivalIds === null) {
      seenRivalIds = rivalIds; // initial world — not a mint event
    } else {
      for (const r of state.rivals ?? []) {
        if (seenRivalIds.has(r.id as string)) continue;
        mints.push({
          absoluteWeek,
          seasonalWeek: seasonal,
          stableId: r.id as string,
          warriorTots: r.roster.map((w) => attributeTotal(w)),
          worldMedianTot: medianTot,
        });
      }
      seenRivalIds = rivalIds;
    }

    // ── Offer lifecycle scan ──
    const offers = state.boutOffers ?? {};
    const presentIds = new Set<string>();
    for (const offer of Object.values(offers)) {
      if (!offer) continue;
      const playerParticipants = offer.warriorIds.filter((id) => playerIds.has(id as string));
      if (playerParticipants.length === 0) continue;
      presentIds.add(offer.id as string);

      const opponents = offer.warriorIds.filter((id) => !playerIds.has(id as string));
      let t = tracked.get(offer.id as string);
      if (!t) {
        const pw = playerParticipants[0] as string | undefined;
        const ow = opponents[0] as string | undefined;
        const pFame = pw !== undefined ? info.get(pw)?.fame : undefined;
        const oFame = ow !== undefined ? info.get(ow)?.fame : undefined;
        t = {
          record: {
            offerId: offer.id as string,
            channel: channelOf(offer),
            createdWeek: offer.createdAbsoluteWeek ?? absoluteWeek,
            bandAtCreation: band,
            playerWarriorIds: playerParticipants.map((id) => id as string),
            opponentWarriorIds: opponents.map((id) => id as string),
            opponentFameDelta:
              pFame !== undefined && oFame !== undefined ? oFame - pFame : null,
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
        tracked.set(offer.id as string, t);
        finalized.push(t.record); // outcome/fields mutated in place on finalize
      } else {
        t.status = offer.status;
        t.responses = { ...(offer.responses as Record<string, string>) };
        t.notes = { ...((offer.responseNotes ?? {}) as Record<string, string>) };
      }
    }

    // ── Finalize offers that left the Proposed state or the map ──
    for (const [id, t] of tracked) {
      const stillProposed = presentIds.has(id) && t.status === 'Proposed';
      if (stillProposed) continue;
      // An unexpired Proposed offer that merely hasn't been answered this
      // tick is still live; only disappearance, terminal status, or passing
      // the expiration week finalizes it.
      const gone = !presentIds.has(id);
      const terminal = t.status !== 'Proposed';
      if (!gone && !terminal) continue;

      const rec = t.record;
      rec.terminalWeek = absoluteWeek;
      rec.outcome = t.status === 'Signed' ? 'signed' : terminal ? 'rejected' : 'expired';
      for (const wid of rec.opponentWarriorIds) {
        const resp = t.responses[wid];
        if (resp) rec.rivalResponses[wid] = resp;
        const note = t.notes[wid];
        if (note) rec.rivalReasons[wid] = note;
      }
      for (const wid of rec.playerWarriorIds) {
        const resp = t.responses[wid];
        if (resp) rec.playerResponses[wid] = resp;
      }
      tracked.delete(id);
    }

    // ── Repeat-pairing measurement over player-involved fights ──
    const weekFights = getFightsForWeek(state.arenaHistory ?? [], absoluteWeek);
    for (const fight of weekFights) {
      const aPlayer = playerIds.has(fight.warriorIdA as string);
      const dPlayer = playerIds.has(fight.warriorIdD as string);
      if (!aPlayer && !dPlayer) continue;
      const playerWid = (aPlayer ? fight.warriorIdA : fight.warriorIdD) as string;
      const oppWid = (aPlayer ? fight.warriorIdD : fight.warriorIdA) as string;
      const key = [playerWid, oppWid].sort().join('|');
      const prior = fightPairWindow.find((p) => p.key === key);
      const cell = fightPairsByBand[band];
      cell.total++;
      if (prior) cell.repeats++;
      cell.opponents.add(oppWid);
      fightPairWindow.push({ key, week: absoluteWeek, opponentId: oppWid });
    }
    while (
      fightPairWindow.length > 0 &&
      (fightPairWindow[0]?.week ?? 0) < absoluteWeek - FUNNEL_REPEAT_WINDOW_WEEKS
    ) {
      fightPairWindow.shift();
    }
  }

  function summary(): FunnelSummary {
    const bands: Record<DominanceBand, BandSummary> = {
      Dominant: emptyBand(),
      Moderate: emptyBand(),
      Neutral: emptyBand(),
    };
    let offersCreated = 0;
    for (const rec of finalized) {
      if (rec.outcome === 'unresolved') continue;
      const b = bands[rec.bandAtCreation];
      b.offersCreated++;
      offersCreated++;
      b.byChannel[rec.channel]++;
      b.outcomes[rec.outcome]++;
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
    let playerFights = 0;
    let repeatFights = 0;
    for (const band of ['Dominant', 'Moderate', 'Neutral'] as const) {
      const b = bands[band];
      b.weeks = bandWeeks[band];
      b.offersPerWeek = b.weeks > 0 ? b.offersCreated / b.weeks : 0;
      const cell = fightPairsByBand[band];
      b.playerFights = cell.total;
      b.repeatFights = cell.repeats;
      b.repeatRate = cell.total > 0 ? cell.repeats / cell.total : 0;
      b.uniqueOpponents = cell.opponents.size;
      playerFights += cell.total;
      repeatFights += cell.repeats;
    }
    return {
      bands,
      mints,
      powerCurve,
      totals: { weeks: totalWeeks, offersCreated, playerFights, repeatFights },
    };
  }

  return { observe, summary };
}
