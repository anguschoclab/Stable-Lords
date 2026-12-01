// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import {
  lowerBound,
  upperBound,
  isWeatherDisadvantaged,
  pruneStaleBoutOffers,
  collectUnavailableWarriorIds,
  findBestOpponent,
  createBoutOffer,
  type OpponentSearchContext,
  type OfferBuildContext,
} from '@/engine/promoters/offerMatchmaking';
import { makeGameState, makeWarrior, makeBoutOffer } from '@/test/_fixtures/factories';
import { SeededRNG } from '@/utils/random';
import { FightingStyle } from '@/types/shared.types';
import type { Promoter, Warrior } from '@/types/state.types';
import type { BoutOfferId, PromoterId, WarriorId, TournamentId } from '@/types/shared.types';
import { getPairKey } from '@/utils/keyUtils';
import { calculateHype } from '@/engine/promoters/hypeCalculator';
import { FIGHT_PURSE } from '@/constants/economy';
import { TIER_MULTIPLIERS } from '@/engine/promoters/promoterConfig';

function makePromoter(over: Partial<Promoter> = {}): Promoter {
  return {
    id: 'p1' as PromoterId,
    name: 'Test Promoter',
    age: 45,
    personality: 'Corporate',
    tier: 'Local',
    capacity: 2,
    biases: [],
    history: { totalPursePaid: 0, notableBouts: [], legacyFame: 0 },
    ...over,
  };
}

function makeCtx(over: Partial<OpponentSearchContext> = {}): OpponentSearchContext {
  return {
    promoter: makePromoter(),
    matchedIds: new Set<string>(),
    recentFightPairs: new Set<string>(),
    playerWarriorIds: new Set<string>(),
    avoidSet: new Set<string>(),
    challengeSet: new Set<string>(),
    gapWidth: 20,
    ...over,
  };
}

function w(id: string): Warrior {
  return makeWarrior({ id: id as WarriorId, name: `Warrior ${id}` });
}

describe('lowerBound / upperBound', () => {
  const scores = [10, 20, 30, 40, 50];

  it('lowerBound returns first index with arr[i] >= target', () => {
    expect(lowerBound(scores, 25)).toBe(2);
    expect(lowerBound(scores, 20)).toBe(1);
    expect(lowerBound(scores, 0)).toBe(0);
    expect(lowerBound(scores, 60)).toBe(5);
  });

  it('upperBound returns first index with arr[i] > target', () => {
    expect(upperBound(scores, 30)).toBe(3);
    expect(upperBound(scores, 35)).toBe(3);
    expect(upperBound(scores, 0)).toBe(0);
    expect(upperBound(scores, 100)).toBe(5);
  });
});

describe('isWeatherDisadvantaged', () => {
  it('penalizes LungingAttack in Rainy and Dense Fog', () => {
    const lunger = w('l1');
    lunger.style = FightingStyle.LungingAttack;
    expect(isWeatherDisadvantaged(lunger, 'Rainy')).toBe(true);
    expect(isWeatherDisadvantaged(lunger, 'Dense Fog')).toBe(true);
    expect(isWeatherDisadvantaged(lunger, 'Clear')).toBe(false);
  });

  it('penalizes everyone in Tornado and Acid Rain', () => {
    const striker = w('s1');
    striker.style = FightingStyle.StrikingAttack;
    expect(isWeatherDisadvantaged(striker, 'Tornado')).toBe(true);
    expect(isWeatherDisadvantaged(striker, 'Acid Rain')).toBe(true);
    expect(isWeatherDisadvantaged(striker, 'Clear')).toBe(false);
  });
});

describe('pruneStaleBoutOffers', () => {
  const state = makeGameState({ absoluteWeek: 10 });

  it('drops offers whose bout week has passed', () => {
    const offers = {
      past: makeBoutOffer({ id: 'past' as BoutOfferId, boutWeek: 5, expirationWeek: 4 }),
      future: makeBoutOffer({ id: 'future' as BoutOfferId, boutWeek: 12, expirationWeek: 11 }),
    };
    const result = pruneStaleBoutOffers({ ...state, boutOffers: offers });
    expect(Object.keys(result)).toEqual(['future']);
  });

  it('drops expired unsigned offers but keeps signed ones', () => {
    const offers = {
      expired: makeBoutOffer({
        id: 'expired' as BoutOfferId,
        boutWeek: 12,
        expirationWeek: 9,
        status: 'Proposed',
      }),
      signed: makeBoutOffer({
        id: 'signed' as BoutOfferId,
        boutWeek: 12,
        expirationWeek: 9,
        status: 'Signed',
      }),
    };
    const result = pruneStaleBoutOffers({ ...state, boutOffers: offers });
    expect(Object.keys(result)).toEqual(['signed']);
  });
});

describe('collectUnavailableWarriorIds', () => {
  const state = makeGameState({ absoluteWeek: 10 });
  const targetWeek = 12;

  it('marks warriors on Signed or Proposed offers for target week and the week after', () => {
    const offers = {
      signed: makeBoutOffer({
        id: 's' as BoutOfferId,
        warriorIds: ['a' as WarriorId, 'b' as WarriorId],
        boutWeek: 12,
        status: 'Signed',
      }),
      proposed: makeBoutOffer({
        id: 'p' as BoutOfferId,
        warriorIds: ['c' as WarriorId, 'd' as WarriorId],
        boutWeek: 13,
        status: 'Proposed',
      }),
      rejected: makeBoutOffer({
        id: 'r' as BoutOfferId,
        warriorIds: ['e' as WarriorId, 'f' as WarriorId],
        boutWeek: 12,
        status: 'Rejected',
      }),
      distant: makeBoutOffer({
        id: 'd' as BoutOfferId,
        warriorIds: ['g' as WarriorId, 'h' as WarriorId],
        boutWeek: 20,
        status: 'Signed',
      }),
    };
    const ids = collectUnavailableWarriorIds(state, offers, targetWeek);
    expect([...ids].sort()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('adds tournament participants when isTournamentWeek, skipping completed ones', () => {
    const locked = w('tw1');
    const done = w('tw2');
    const tournamentState = makeGameState({
      absoluteWeek: 10,
      isTournamentWeek: true,
      tournaments: [
        {
          id: 't1' as TournamentId,
          name: 'T',
          tierId: 'Gold',
          season: 'Spring',
          week: 10,
          participants: [locked],
          bracket: [],
          completed: false,
        },
        {
          id: 't2' as TournamentId,
          name: 'T2',
          tierId: 'Gold',
          season: 'Spring',
          week: 10,
          participants: [done],
          bracket: [],
          completed: true,
        },
      ],
    });
    const ids = collectUnavailableWarriorIds(tournamentState, {}, targetWeek);
    expect(ids.has('tw1')).toBe(true);
    expect(ids.has('tw2')).toBe(false);
  });
});

describe('findBestOpponent', () => {
  it('returns null when no candidates are eligible', () => {
    const wa = w('wa');
    const result = findBestOpponent(wa, 100, [wa], [100], makeCtx());
    expect(result).toBeNull();
  });

  it('restricts candidates to the additive gap-width score window (1.2)', () => {
    // 1.2 semantic change — deliberately replacing the proportional-window
    // pin: compositeScore is ADDITIVE (fame + winRate×100 + kills×50), so a
    // proportional window is scale-mismatched in both directions — around an
    // elite score (~350) it excludes nearly the whole world (median ~85);
    // around a weak score it is razor-thin. The width is now absolute points.
    const wa = w('wa');
    const wBelow = w('w70'); // score 70 — outside [80, 120] at width 20
    const wIn = w('w90'); // score 90 — inside
    const wAbove = w('w130'); // score 130 — outside
    const sorted = [wBelow, wIn, wa, wAbove];
    const scores = [70, 90, 100, 130];
    const result = findBestOpponent(wa, 100, sorted, scores, makeCtx({ gapWidth: 20 }));
    expect(result?.id).toBe('w90');
  });

  it('includes boundary scores exactly on the additive window edges (1.2)', () => {
    const wa = w('wa');
    const wLo = w('w80');
    const wHi = w('w120');
    const sorted = [wLo, wa, wHi];
    const scores = [80, 100, 120];
    // width 20 → window [80, 120] inclusive on both ends; equal gaps —
    // first in order wins.
    const result = findBestOpponent(wa, 100, sorted, scores, makeCtx({ gapWidth: 20 }));
    expect(result?.id).toBe('w80');
  });

  it('window width does not scale with the searcher score (1.2)', () => {
    // The proportional defect: at scoreA=400 the old ±25% window spanned
    // [300, 500]; additive width 20 must span [380, 420] regardless of how
    // large scoreA is — same width at every scale.
    const wa = w('wa');
    const wIn = w('w390');
    const wOut = w('w370');
    const sorted = [wOut, wIn, wa];
    const scores = [370, 390, 400];
    const result = findBestOpponent(wa, 400, sorted, scores, makeCtx({ gapWidth: 20 }));
    expect(result?.id).toBe('w390');
  });

  it('picks the tightest gap for Corporate promoters', () => {
    const wa = w('wa');
    const w80 = w('w80');
    const w90 = w('w90');
    const result = findBestOpponent(wa, 100, [w80, w90, wa], [80, 90, 100], makeCtx());
    expect(result?.id).toBe('w90');
  });

  it('picks the widest gap for Greedy promoters', () => {
    const wa = w('wa');
    const w80 = w('w80');
    const w110 = w('w110');
    const ctx = makeCtx({ promoter: makePromoter({ personality: 'Greedy' }), gapWidth: 40 });
    const result = findBestOpponent(wa, 100, [w80, wa, w110], [80, 100, 110], ctx);
    expect(result?.id).toBe('w80');
  });

  it('never pairs warriors sharing a stableId, even when the stablemate is closest (1.1)', () => {
    // Adjudicated design decision (plan-45cf62bdf4039e7d Part 1b V1): the
    // cross-stable principle canon establishes for every other matchmaking
    // lane applies to promoter matchmaking too — an intra-stable bout is
    // zero-sum within the stable and cannibalizes the week's fight supply.
    const wa = w('wa');
    wa.stableId = 'stable_a' as never;
    const stablemate = w('stablemate');
    stablemate.stableId = 'stable_a' as never;
    const outsider = w('outsider');
    outsider.stableId = 'stable_b' as never;
    // stablemate at 99 is the closest in-window candidate and would win the
    // gap comparison; the exclusion must force the outsider at 96 instead.
    const sorted = [outsider, stablemate, wa];
    const scores = [96, 99, 100];
    const result = findBestOpponent(wa, 100, sorted, scores, makeCtx());
    expect(result?.id).toBe('outsider');
  });

  it('never pairs two player-roster warriors (player stableId is null) (1.1)', () => {
    // Player roster warriors carry NO stableId — the exclusion keys off
    // playerWarriorIds membership instead, mirroring the feud-owner keying.
    const wa = w('wa');
    const teammate = w('teammate');
    const outsider = w('outsider');
    outsider.stableId = 'stable_b' as never;
    const ctx = makeCtx({ playerWarriorIds: new Set(['wa', 'teammate']) });
    const sorted = [outsider, teammate, wa];
    const scores = [96, 99, 100];
    const result = findBestOpponent(wa, 100, sorted, scores, ctx);
    expect(result?.id).toBe('outsider');
  });

  it('returns null when every in-window candidate is a stablemate (1.1)', () => {
    const wa = w('wa');
    wa.stableId = 'stable_a' as never;
    const s1 = w('s1');
    s1.stableId = 'stable_a' as never;
    const s2 = w('s2');
    s2.stableId = 'stable_a' as never;
    const sorted = [s1, s2, wa];
    const scores = [95, 98, 100];
    expect(findBestOpponent(wa, 100, sorted, scores, makeCtx())).toBeNull();
  });

  it('still pairs warriors when only one side carries a stableId (1.1)', () => {
    // Undefined stableId must never compare equal — unsigned/free warriors
    // are not stablemates of anyone.
    const wa = w('wa');
    wa.stableId = 'stable_a' as never;
    const unsigned = w('unsigned'); // no stableId
    const sorted = [unsigned, wa];
    const scores = [99, 100];
    expect(findBestOpponent(wa, 100, sorted, scores, makeCtx())?.id).toBe('unsigned');
  });

  it('skips already-matched warriors and recent opponents', () => {
    const wa = w('wa');
    const w90 = w('w90');
    const w80 = w('w80');
    const sorted = [w80, w90, wa];
    const scores = [80, 90, 100];

    const matched = findBestOpponent(
      wa,
      100,
      sorted,
      scores,
      makeCtx({ matchedIds: new Set(['w90']) })
    );
    expect(matched?.id).toBe('w80');

    const recent = findBestOpponent(
      wa,
      100,
      sorted,
      scores,
      makeCtx({ recentFightPairs: new Set([getPairKey('wa', 'w90')]) })
    );
    expect(recent?.id).toBe('w80');
  });

  it('skips avoided warriors when a player warrior is in the matchup', () => {
    const wa = w('wa');
    const w90 = w('w90');
    const w80 = w('w80');
    const ctx = makeCtx({
      playerWarriorIds: new Set(['wa']),
      avoidSet: new Set(['w90']),
    });
    const result = findBestOpponent(wa, 100, [w80, w90, wa], [80, 90, 100], ctx);
    expect(result?.id).toBe('w80');
  });

  it('boosts challenged warriors when a player warrior is in the matchup', () => {
    const wa = w('wa');
    const w90 = w('w90');
    const w80 = w('w80');
    // Without the challenge bonus Corporate prefers w90 (tighter gap);
    // the bonus should flip it to w80.
    const ctx = makeCtx({
      playerWarriorIds: new Set(['wa']),
      challengeSet: new Set(['w80']),
    });
    const result = findBestOpponent(wa, 100, [w80, w90, wa], [80, 90, 100], ctx);
    expect(result?.id).toBe('w80');
  });
});

describe('createBoutOffer', () => {
  const state = makeGameState({ absoluteWeek: 10 });
  const ctx: OfferBuildContext = {
    playerWarriorIds: new Set<string>(),
    weather: 'Clear',
  };

  it('builds a Proposed offer with pending responses and display-week fields', () => {
    const wa = w('wa');
    const wb = w('wb');
    const promoter = makePromoter({ personality: 'Corporate', tier: 'Local' });
    const offer = createBoutOffer({
      warriorA: wa,
      opponentB: wb,
      promoter: promoter,
      state: state,
      rngService: new SeededRNG(42),
      ctx: ctx,
    });

    expect(offer.status).toBe('Proposed');
    expect(offer.promoterId).toBe('p1');
    expect(offer.warriorIds).toEqual(['wa', 'wb']);
    expect(offer.responses).toEqual({ wa: 'Pending', wb: 'Pending' });
    expect(offer.boutWeek).toBe(12);
    expect(offer.expirationWeek).toBe(11);
    expect(offer.createdAbsoluteWeek).toBe(10);
    expect(typeof offer.arenaId).toBe('string');
    expect(offer.id).toBeTruthy();
  });

  it('computes purse as FIGHT_PURSE * tierMult * hype% * personalityMod, floored', () => {
    const wa = w('wa');
    const wb = w('wb');
    const promoter = makePromoter({ personality: 'Corporate', tier: 'Local' });
    const offer = createBoutOffer({
      warriorA: wa,
      opponentB: wb,
      promoter: promoter,
      state: state,
      rngService: new SeededRNG(42),
      ctx: ctx,
    });

    const hype = calculateHype(wa, wb, promoter);
    expect(offer.hype).toBe(hype);
    const expected = Math.floor(FIGHT_PURSE * TIER_MULTIPLIERS.Local * (hype / 100) * 1.05);
    expect(offer.purse).toBe(expected);
  });

  it('is deterministic for the same rng seed', () => {
    const wa = w('wa');
    const wb = w('wb');
    const promoter = makePromoter();
    const o1 = createBoutOffer({
      warriorA: wa,
      opponentB: wb,
      promoter: promoter,
      state: state,
      rngService: new SeededRNG(7),
      ctx: ctx,
    });
    const o2 = createBoutOffer({
      warriorA: wa,
      opponentB: wb,
      promoter: promoter,
      state: state,
      rngService: new SeededRNG(7),
      ctx: ctx,
    });
    expect(o1).toEqual(o2);
  });
});

describe('findBestOpponent — window boundaries & early-exit pin', () => {
  const sorted = (entries: [Warrior, number][]) => ({
    warriors: entries.map(([w]) => w),
    scores: entries.map(([, s]) => s),
  });

  it('includes candidates exactly at the gap-width edges', () => {
    // scoreA=100, gapWidth 25 → window [75,125] inclusive on both ends.
    const a = w('a');
    const lo = w('lo');
    const hi = w('hi');
    const { warriors, scores } = sorted([
      [lo, 75],
      [a, 100],
      [hi, 125],
    ]);
    const ctx = makeCtx({ promoter: makePromoter({ personality: 'Corporate' }), gapWidth: 25 });
    // Corporate personality score is a constant 5 → nearest score wins; both
    // edge candidates are eligible, the first-seen (lower index) takes ties.
    const best = findBestOpponent(a, 100, warriors, scores, ctx);
    expect(best).not.toBeNull();
    expect([lo.id, hi.id]).toContain(best!.id);
  });

  it('excludes candidates strictly outside the gap window', () => {
    const a = w('a');
    const inside = w('inside');
    const outside = w('outside');
    const { warriors, scores } = sorted([
      [outside, 50],
      [inside, 90],
      [a, 100],
    ]);
    const ctx = makeCtx({ promoter: makePromoter({ personality: 'Corporate' }) });
    expect(findBestOpponent(a, 100, warriors, scores, ctx)!.id).toBe('inside');
  });

  it('returns null when every in-window candidate is already matched', () => {
    const a = w('a');
    const b = w('b');
    const { warriors, scores } = sorted([
      [b, 95],
      [a, 100],
    ]);
    const ctx = makeCtx({
      promoter: makePromoter({ personality: 'Corporate' }),
      matchedIds: new Set<string>(['b']),
    });
    expect(findBestOpponent(a, 100, warriors, scores, ctx)).toBeNull();
  });

  it('ties resolve to the first-scanned (lowest-index) candidate', () => {
    // Equal scoreBs → identical candidateScore; the earlier index keeps it.
    const a = w('a');
    const first = w('first');
    const second = w('second');
    const { warriors, scores } = sorted([
      [first, 100],
      [a, 100],
      [second, 100],
    ]);
    const ctx = makeCtx({ promoter: makePromoter({ personality: 'Corporate' }) });
    expect(findBestOpponent(a, 100, warriors, scores, ctx)!.id).toBe('first');
  });

  it('a feud target outside the score window still wins', () => {
    const a = w('a');
    a.stableId = 'stable_a' as never;
    const feud = w('feud');
    const near = w('near');
    const { warriors, scores } = sorted([
      [near, 99],
      [a, 100],
      [feud, 30],
    ]);
    const ctx = makeCtx({
      promoter: makePromoter({ personality: 'Corporate' }),
      feudTargetsByStable: new Map([['stable_a', new Set(['feud'])]]),
    });
    expect(findBestOpponent(a, 100, warriors, scores, ctx)!.id).toBe('feud');
  });

  it('is deterministic for identical inputs', () => {
    const a = w('a');
    const pool = [w('x'), w('y'), w('z')];
    const { warriors, scores } = sorted([
      [pool[0]!, 80],
      [a, 100],
      [pool[1]!, 110],
      [pool[2]!, 120],
    ]);
    const ctx = makeCtx({ promoter: makePromoter({ personality: 'Sadistic' }) });
    expect(findBestOpponent(a, 100, warriors, scores, ctx)?.id).toBe(
      findBestOpponent(a, 100, warriors, scores, ctx)?.id
    );
  });
});
