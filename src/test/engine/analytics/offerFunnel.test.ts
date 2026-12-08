import { describe, it, expect, beforeEach } from 'vitest';
import {
  attributeTotal,
  playerRankPercentile,
  bandForPercentile,
  channelOf,
  createOfferFunnelTracker,
} from '@/engine/analytics/offerFunnel';
import { BID_MATCHMAKING_ID } from '@/engine/ai/workers/competitionWorker/boutBidding/generation';
import {
  makeGameState,
  makeWarrior,
  makeRival,
  makeBoutOffer,
  makeFightSummary,
  resetFixtureIds,
} from '@/test/_fixtures/factories';
import type { BoutOffer, GameState } from '@/types/state.types';
import type { BoutOfferId, PromoterId, WarriorId } from '@/types/shared.types';

beforeEach(() => resetFixtureIds());

describe('attributeTotal', () => {
  it('sums all seven attributes', () => {
    const w = makeWarrior({
      attributes: { ST: 11, CN: 12, SZ: 13, WT: 14, WL: 15, SP: 16, DF: 17 },
    });
    expect(attributeTotal(w)).toBe(98);
  });
});

describe('playerRankPercentile', () => {
  it('returns null when there are no rankings or no ranked player warrior', () => {
    const state = makeGameState({ realmRankings: {} });
    expect(playerRankPercentile(state)).toBeNull();
  });

  it('computes best-player-rank over field size as a continuous ratio', () => {
    const pw = makeWarrior({ id: 'pw1' as WarriorId });
    const state = makeGameState({
      roster: [pw],
      realmRankings: {
        pw1: { overallRank: 1, classRank: 1, compositeScore: 100 },
        rw1: { overallRank: 2, classRank: 2, compositeScore: 50 },
        rw2: { overallRank: 3, classRank: 3, compositeScore: 40 },
        rw3: { overallRank: 4, classRank: 4, compositeScore: 30 },
      },
    });
    expect(playerRankPercentile(state)).toBeCloseTo(0.25); // rank 1 of 4 ranked warriors
  });
});

describe('bandForPercentile', () => {
  it('matches the threat ternary boundaries', () => {
    expect(bandForPercentile(0.15)).toBe('Dominant');
    expect(bandForPercentile(0.151)).toBe('Moderate');
    expect(bandForPercentile(0.4)).toBe('Moderate');
    expect(bandForPercentile(0.401)).toBe('Neutral');
    expect(bandForPercentile(null)).toBe('Neutral');
  });
});

describe('channelOf', () => {
  it('classifies title, rival-bid, and promoter channels', () => {
    const base = makeBoutOffer();
    expect(channelOf({ ...base, titleArenaId: 'arena-1' })).toBe('title');
    expect(channelOf({ ...base, promoterId: BID_MATCHMAKING_ID as PromoterId })).toBe('rival-bid');
    expect(channelOf(base)).toBe('promoter');
  });
});

/** Builds a minimal two-stable world with one player warrior + one rival warrior. */
function funnelWorld(over: Partial<GameState> = {}): {
  state: GameState;
  pw: ReturnType<typeof makeWarrior>;
  rw: ReturnType<typeof makeWarrior>;
  rival: ReturnType<typeof makeRival>;
} {
  const pw = makeWarrior({ id: 'pw1' as WarriorId, fame: 100 });
  const rw = makeWarrior({ id: 'rw1' as WarriorId, fame: 40 });
  const rival = makeRival({ id: 'r1' as never, roster: [rw] });
  const state = makeGameState({
    roster: [pw],
    rivals: [rival],
    week: 10,
    absoluteWeek: 114, // display week 10 of year 3
    ...over,
  });
  return { state, pw, rw, rival };
}

describe('createOfferFunnelTracker', () => {
  it('records a signed offer lifecycle with channel, fame delta, and per-side responses', () => {
    const { state } = funnelWorld();
    const tracker = createOfferFunnelTracker();

    const offer = makeBoutOffer({
      id: 'o1' as BoutOfferId,
      promoterId: BID_MATCHMAKING_ID as PromoterId,
      warriorIds: ['rw1' as WarriorId, 'pw1' as WarriorId],
      createdAbsoluteWeek: 114,
      status: 'Proposed',
      responses: { rw1: 'Accepted', pw1: 'Pending' } as never,
    });
    state.boutOffers = { ['o1' as BoutOfferId]: offer };
    tracker.observe(state);

    // Week 2: the player accepts → offer signs.
    const signed: BoutOffer = {
      ...offer,
      status: 'Signed',
      responses: { rw1: 'Accepted', pw1: 'Accepted' } as never,
    };
    const week2 = { ...state, absoluteWeek: 115, boutOffers: { ['o1' as BoutOfferId]: signed } };
    tracker.observe(week2 as GameState);

    const s = tracker.summary();
    expect(s.totals.offersCreated).toBe(1);
    const band = s.bands.Neutral; // no rankings → Neutral
    expect(band.outcomes.signed).toBe(1);
    expect(band.byChannel['rival-bid']).toBe(1);
    expect(band.rivalResponses.Accepted).toBe(1);
    expect(band.playerResponses.Accepted).toBe(1);
  });

  it('captures rival decline reasons from responseNotes', () => {
    const { state } = funnelWorld();
    const tracker = createOfferFunnelTracker();

    const offer = makeBoutOffer({
      id: 'o2' as BoutOfferId,
      warriorIds: ['pw1' as WarriorId, 'rw1' as WarriorId],
      createdAbsoluteWeek: 114,
      status: 'Proposed',
      responses: { pw1: 'Accepted', rw1: 'Pending' } as never,
    });
    state.boutOffers = { ['o2' as BoutOfferId]: offer };
    tracker.observe(state);

    const declined: BoutOffer = {
      ...offer,
      status: 'Rejected',
      responses: { pw1: 'Accepted', rw1: 'Declined' } as never,
      responseNotes: { rw1: 'outclassed-significantly' } as never,
    };
    tracker.observe({
      ...state,
      absoluteWeek: 115,
      boutOffers: { ['o2' as BoutOfferId]: declined },
    } as GameState);

    const s = tracker.summary();
    expect(s.bands.Neutral.outcomes.rejected).toBe(1);
    expect(s.bands.Neutral.rivalReasons['outclassed-significantly']).toBe(1);
    expect(s.bands.Neutral.rivalResponses.Declined).toBe(1);
  });

  it('treats disappearance while still Proposed as expired', () => {
    const { state } = funnelWorld();
    const tracker = createOfferFunnelTracker();
    const offer = makeBoutOffer({
      id: 'o3' as BoutOfferId,
      warriorIds: ['pw1' as WarriorId, 'rw1' as WarriorId],
      createdAbsoluteWeek: 114,
    });
    state.boutOffers = { ['o3' as BoutOfferId]: offer };
    tracker.observe(state);
    tracker.observe({ ...state, absoluteWeek: 116, boutOffers: {} } as GameState);

    expect(tracker.summary().bands.Neutral.outcomes.expired).toBe(1);
  });

  it('detects mid-run minted stables with attribute totals and world median', () => {
    const { state, rw } = funnelWorld();
    rw.attributes = { ST: 10, CN: 10, SZ: 10, WT: 10, WL: 10, SP: 10, DF: 10 }; // TOT 70
    const tracker = createOfferFunnelTracker();
    tracker.observe(state); // initial world — not a mint

    const mintedWarrior = makeWarrior({
      id: 'mw1' as WarriorId,
      attributes: { ST: 15, CN: 15, SZ: 15, WT: 15, WL: 15, SP: 15, DF: 15 }, // TOT 105
    });
    const minted = makeRival({ id: 'r2' as never, roster: [mintedWarrior] });
    const week2 = {
      ...state,
      absoluteWeek: 115,
      rivals: [...(state.rivals ?? []), minted],
    } as GameState;
    tracker.observe(week2);

    const s = tracker.summary();
    expect(s.mints).toHaveLength(1);
    const mint = s.mints[0]!;
    expect(mint.stableId).toBe('r2');
    expect(mint.absoluteWeek).toBe(115);
    expect(mint.seasonalWeek).toBe(11); // 115 − 2×52 = 11
    expect(mint.warriorTots).toEqual([105]);
    // median of [70, 105] → floor((70+105)/2) = 87
    expect(mint.worldMedianTot).toBe(87);
    expect(s.powerCurve.length).toBe(2);
  });

  it('counts repeat pairings within the 8-week window per dominance band', () => {
    const { state } = funnelWorld();
    const tracker = createOfferFunnelTracker();

    // Rankings that put the player at top-of-field → Dominant band.
    const ranked = {
      ...state,
      realmRankings: {
        pw1: { overallRank: 1, classRank: 1, compositeScore: 500 },
        ...Object.fromEntries(
          Array.from({ length: 19 }, (_, i) => [
            `x${i}`,
            { overallRank: i + 2, classRank: 1, compositeScore: 100 - i },
          ])
        ),
      },
    } as GameState;

    const fight = (absWeek: number, oppId: string) =>
      makeFightSummary({
        warriorIdA: 'pw1' as WarriorId,
        warriorIdD: oppId as WarriorId,
        absoluteWeek: absWeek,
        week: absWeek,
      });

    // Pipeline timing: bouts resolving during the week-N advance are stamped
    // N, but the tracker observes the post-finalize state whose absoluteWeek
    // has already incremented to N+1. The fight scan must therefore read the
    // PREVIOUS absolute week — observing at 114 sees the fights stamped 113.
    const w1 = { ...ranked, absoluteWeek: 114, arenaHistory: [fight(113, 'opp-a')] } as GameState;
    tracker.observe(w1);
    const w3 = {
      ...ranked,
      absoluteWeek: 116,
      arenaHistory: [fight(113, 'opp-a'), fight(115, 'opp-a'), fight(115, 'opp-b')],
    } as GameState;
    tracker.observe(w3);

    const s = tracker.summary();
    expect(s.bands.Dominant.playerFights).toBe(3);
    expect(s.bands.Dominant.repeatFights).toBe(1);
    expect(s.bands.Dominant.uniqueOpponents).toBe(2);
    expect(s.bands.Dominant.repeatRate).toBeCloseTo(1 / 3);
    expect(s.bands.Dominant.weeks).toBe(2);
  });

  it('splits intra-stable spam offers from cross-stable supply (1.0d)', () => {
    // 79% of player-involving offer volume in the elite baseline was
    // intra-stable spam — offers pairing two of the player's OWN warriors,
    // which no rival ever responds to. Lumping them into the band counters
    // makes before/after supply measurement meaningless: the split must
    // isolate real cross-stable supply from the noise channel.
    const pw2 = makeWarrior({ id: 'pw2' as WarriorId, fame: 90 });
    const { state } = funnelWorld({
      roster: [makeWarrior({ id: 'pw1' as WarriorId, fame: 100 }), pw2],
    });
    const tracker = createOfferFunnelTracker();

    const intra = makeBoutOffer({
      id: 'o-intra' as BoutOfferId,
      warriorIds: ['pw1' as WarriorId, 'pw2' as WarriorId],
      createdAbsoluteWeek: 114,
    });
    const cross = makeBoutOffer({
      id: 'o-cross' as BoutOfferId,
      warriorIds: ['rw1' as WarriorId, 'pw1' as WarriorId],
      createdAbsoluteWeek: 114,
    });
    state.boutOffers = {
      ['o-intra' as BoutOfferId]: intra,
      ['o-cross' as BoutOfferId]: cross,
    };
    tracker.observe(state);
    tracker.observe({ ...state, absoluteWeek: 116, boutOffers: {} } as GameState);

    const band = tracker.summary().bands.Neutral;
    expect(band.offersCreated).toBe(2);
    expect(band.intraOffersCreated).toBe(1);
    expect(band.crossOffersCreated).toBe(1);
    expect(band.intraOutcomes.expired).toBe(1);
    expect(band.crossOutcomes.expired).toBe(1);
  });

  it('excludes stablemate fights from supply metrics, counting them as intraFights (1.0d)', () => {
    // A stablemate bout is zero-sum within the player's own roster — it
    // consumes a warrior-week without supplying competition. Counting it as
    // a player fight (or worse, a stablemate as a 'unique opponent') inflates
    // every supply metric the campaign is trying to move.
    const pw2 = makeWarrior({ id: 'pw2' as WarriorId });
    const { state } = funnelWorld({
      roster: [makeWarrior({ id: 'pw1' as WarriorId }), pw2],
    });
    const tracker = createOfferFunnelTracker();

    const fight = (a: string, d: string) =>
      makeFightSummary({
        warriorIdA: a as WarriorId,
        warriorIdD: d as WarriorId,
        absoluteWeek: 113,
        week: 113,
      });
    const w1 = {
      ...state,
      absoluteWeek: 114,
      arenaHistory: [fight('pw1', 'pw2'), fight('pw1', 'opp-a')],
    } as GameState;
    tracker.observe(w1);

    const band = tracker.summary().bands.Neutral;
    expect(band.playerFights).toBe(1); // only the cross-stable fight
    expect(band.uniqueOpponents).toBe(1);
    expect(band.intraFights).toBe(1);
  });
});
