/**
 * Player-directed bout bids.
 * Vendetta stables must be able to bid on the player's warriors; player
 * avoids/challenges steer contact; player-bound offers are capped
 * (≤1 per rival, ≤3 globally); isBookable is honored on both sides.
 */
import { describe, it, expect } from 'vitest';
import {
  generateBoutBids,
  convertBidsToOffers,
} from '@/engine/ai/workers/competitionWorker/boutBidding';
import { makeGameState, makeRival, makeWarrior } from '@/test/_fixtures/factories';
import { SeededRNG } from '@/utils/random';
import type { StableId } from '@/types/shared.types';

function vendettaRivalTargeting(targetId: StableId) {
  return makeRival({
    roster: [makeWarrior({ fame: 80 }), makeWarrior({ fame: 90 })],
    strategy: { intent: 'VENDETTA', planWeeksRemaining: 4, targetStableId: targetId },
  });
}

function playerRoster() {
  return [makeWarrior({ fame: 60 }), makeWarrior({ fame: 100 }), makeWarrior({ fame: 140 })];
}

describe('player-directed bids', () => {
  it('VENDETTA target=player emits a bid on the player stable', () => {
    const state = makeGameState({ roster: playerRoster() });
    const rival = vendettaRivalTargeting(state.player.id);
    const { bids } = generateBoutBids({
      rival: rival,
      _currentWeek: 5,
      weather: 'Clear',
      crowdMood: 'Calm',
      rivals: [rival],
      state: state,
    });
    expect(bids.length).toBeGreaterThan(0);
    expect(bids.every((b) => b.targetStableId === state.player.id)).toBe(true);
  });

  it('player-bound bids convert into offers pairing rival + player warriors', () => {
    const state = makeGameState({ roster: playerRoster() });
    const rival = vendettaRivalTargeting(state.player.id);
    const { bids } = generateBoutBids({
      rival: rival,
      _currentWeek: 5,
      weather: 'Clear',
      crowdMood: 'Calm',
      rivals: [rival],
      state: state,
    });
    const offers = convertBidsToOffers(
      bids.map((bid) => ({ bid, rivalId: rival.id as string })),
      [rival],
      state,
      new SeededRNG(1),
      new Set()
    );
    expect(offers.length).toBeGreaterThan(0);
    const offer = offers[0]!;
    expect(offer.proposerStableId).toBe(rival.id);
    const playerWarriorIds = new Set(state.roster.map((w) => w.id as string));
    expect(offer.warriorIds.some((id) => playerWarriorIds.has(id as string))).toBe(true);
  });

  it('playerAvoids hard-skips the marked rival warrior for player-bound bids', () => {
    const stateWithAvoids = makeGameState({ roster: playerRoster() });
    const rival = vendettaRivalTargeting(stateWithAvoids.player.id);
    // Avoid marks only bind on listed warriors — give the roster a fight each.
    rival.roster = rival.roster.map((w) => ({
      ...w,
      career: { wins: 1, losses: 0, kills: 0 },
    }));
    // Player avoids BOTH rival warriors → no player-bound bid possible
    stateWithAvoids.playerAvoids = rival.roster.map((w) => w.id);
    const { bids } = generateBoutBids({
      rival: rival,
      _currentWeek: 5,
      weather: 'Clear',
      crowdMood: 'Calm',
      rivals: [rival],
      state: stateWithAvoids,
    });
    expect(bids.filter((b) => b.targetStableId === stateWithAvoids.player.id)).toHaveLength(0);
  });

  it('playerChallenges marked rival warrior produces a player-targeted bid without VENDETTA', () => {
    // Marked warrior must be "listed" (≥1 career fight) for the mark to bind —
    // canon: challenges don't work until a warrior has fought and is listed.
    const marked = makeWarrior({ fame: 100, career: { wins: 3, losses: 2, kills: 0 } });
    const rival = makeRival({
      roster: [marked],
      strategy: { intent: 'CONSOLIDATION', planWeeksRemaining: 4 },
    });
    const state = makeGameState({ playerChallenges: [marked.id] });
    const { bids } = generateBoutBids({
      rival: rival,
      _currentWeek: 5,
      weather: 'Clear',
      crowdMood: 'Calm',
      rivals: [rival],
      state: state,
    });
    const playerBid = bids.find((b) => b.targetStableId === state.player.id);
    expect(playerBid).toBeDefined();
    expect(playerBid!.proposingWarriorId).toBe(marked.id);
  });

  it('caps player-bound offers at 1 per rival and 3 globally', () => {
    const state = makeGameState({ roster: playerRoster() });
    const rivals = Array.from({ length: 5 }, () => vendettaRivalTargeting(state.player.id));
    const allBids: { bid: ReturnType<typeof generateBoutBids>['bids'][number]; rivalId: string }[] =
      [];
    for (const rival of rivals) {
      const { bids } = generateBoutBids({
        rival: rival,
        _currentWeek: 5,
        weather: 'Clear',
        crowdMood: 'Calm',
        rivals: rivals,
        state: state,
      });
      for (const bid of bids) allBids.push({ bid, rivalId: rival.id as string });
    }
    const offers = convertBidsToOffers(allBids, rivals, state, new SeededRNG(7), new Set());
    const playerIds = new Set(state.roster.map((w) => w.id as string));
    const playerBound = offers.filter((o) =>
      o.warriorIds.some((id) => playerIds.has(id as string))
    );
    expect(playerBound.length).toBeLessThanOrEqual(3);
    const byProposer = new Map<string, number>();
    for (const o of playerBound) {
      const key = o.proposerStableId as string;
      byProposer.set(key, (byProposer.get(key) ?? 0) + 1);
    }
    for (const count of byProposer.values()) expect(count).toBeLessThanOrEqual(1);
  });

  it('playerStableAvoids suppresses vendetta bids to the player (generation-level)', () => {
    const state = makeGameState({ roster: playerRoster() });
    const rival = vendettaRivalTargeting(state.player.id);
    state.playerStableAvoids = [rival.id as string];
    const { bids } = generateBoutBids({
      rival: rival,
      _currentWeek: 5,
      weather: 'Clear',
      crowdMood: 'Calm',
      rivals: [rival],
      state: state,
    });
    expect(bids.filter((b) => b.targetStableId === state.player.id)).toHaveLength(0);
  });

  it('playerStableAvoids vetoes player-bound offers at conversion even when bids exist', () => {
    const state = makeGameState({ roster: playerRoster() });
    const rival = vendettaRivalTargeting(state.player.id);
    const { bids } = generateBoutBids({
      rival: rival,
      _currentWeek: 5,
      weather: 'Clear',
      crowdMood: 'Calm',
      rivals: [rival],
      state: state,
    });
    expect(bids.length).toBeGreaterThan(0);
    // The stable-avoid is set AFTER bids generate — conversion is the backstop.
    state.playerStableAvoids = [rival.id as string];
    const offers = convertBidsToOffers(
      bids.map((bid) => ({ bid, rivalId: rival.id as string })),
      [rival],
      state,
      new SeededRNG(1),
      new Set()
    );
    const playerIds = new Set(state.roster.map((w) => w.id as string));
    expect(
      offers.filter((o) => o.warriorIds.some((id) => playerIds.has(id as string)))
    ).toHaveLength(0);
  });

  it('player challenge mark on an UNLISTED rival warrior produces no answering bid', () => {
    const marked = makeWarrior({ fame: 100, career: { wins: 0, losses: 0, kills: 0 } });
    const rival = makeRival({
      roster: [marked],
      strategy: { intent: 'CONSOLIDATION', planWeeksRemaining: 4 },
    });
    const state = makeGameState({ playerChallenges: [marked.id] });
    const { bids } = generateBoutBids({
      rival: rival,
      _currentWeek: 5,
      weather: 'Clear',
      crowdMood: 'Calm',
      rivals: [rival],
      state: state,
    });
    const playerBid = bids.find(
      (b) => b.targetStableId === state.player.id && b.proposingWarriorId === marked.id
    );
    expect(playerBid).toBeUndefined();
  });

  it('isBookable honored: warriors in trainingAssignments are never offered', () => {
    const roster = playerRoster();
    const playerTarget = roster[0]!;
    const rival = vendettaRivalTargeting('placeholder' as StableId);
    const stateWithTraining = makeGameState({
      roster,
      rivals: [rival],
      trainingAssignments: [{ warriorId: playerTarget.id, type: 'attribute', attribute: 'ST' }],
    });
    rival.strategy!.targetStableId = stateWithTraining.player.id;
    const { bids } = generateBoutBids({
      rival: rival,
      _currentWeek: 5,
      weather: 'Clear',
      crowdMood: 'Calm',
      rivals: [rival],
      state: stateWithTraining,
    });
    const offers = convertBidsToOffers(
      bids.map((bid) => ({ bid, rivalId: rival.id as string })),
      [rival],
      stateWithTraining,
      new SeededRNG(3),
      new Set()
    );
    for (const o of offers) {
      expect(o.warriorIds).not.toContain(playerTarget.id);
    }
  });

  it('isBookable honored: rival proposer with a training assignment does not bid', () => {
    const resting = makeWarrior({ fame: 90 });
    const available = makeWarrior({ fame: 80 });
    const rival = makeRival({
      roster: [resting, available],
      trainingAssignments: [{ warriorId: resting.id, type: 'recovery' }],
      strategy: { intent: 'CONSOLIDATION', planWeeksRemaining: 4 },
    });
    const state = makeGameState({ rivals: [rival] });
    const { bids } = generateBoutBids({
      rival: rival,
      _currentWeek: 5,
      weather: 'Clear',
      crowdMood: 'Calm',
      rivals: [rival],
      state: state,
    });
    expect(bids.every((b) => b.proposingWarriorId !== resting.id)).toBe(true);
    expect(bids.some((b) => b.proposingWarriorId === available.id)).toBe(true);
  });
});

describe('untargeted-bid player pool inclusion (1.3)', () => {
  // RED 2026-12-01 — the direction-A channel is structurally dead: untargeted
  // bids iterate rival stables only, so state.roster is invisible unless a
  // vendetta explicitly targets the player. Funnel evidence across every
  // seed: zero rival-bid offers, ever. The conversion.ts item: untargeted
  // bids may select player warriors (the pairwise scorer already weights
  // fame proximity); caps + player avoid-vetoes re-key on the OUTCOME
  // (opponent is a player warrior), not the bid's intent.
  const untargetedBid = (warriorId: string, priority = 5) => ({
    proposingWarriorId: warriorId,
    priority,
    description: 'red-spec',
  });

  function convertFor(
    bids: { proposingWarriorId: string; priority: number; description?: string }[],
    rivals: ReturnType<typeof makeRival>[],
    state: ReturnType<typeof makeGameState>
  ) {
    return convertBidsToOffers(
      bids.map((bid) => ({ bid: bid as never, rivalId: rivals[0]!.id as string })),
      rivals,
      state,
      new SeededRNG(1),
      new Set()
    );
  }

  it('an untargeted bid may select a player warrior when only player opponents exist', () => {
    const state = makeGameState({ roster: playerRoster() });
    const proposer = makeWarrior({ fame: 100 });
    const rival = makeRival({ roster: [proposer] });
    // No other rival stables — the untargeted pool is empty of rival warriors.
    const offers = convertFor(
      [untargetedBid(proposer.id as string)],
      [rival],
      state
    );
    expect(offers).toHaveLength(1);
    const playerWarriorIds = new Set(state.roster.map((w) => w.id as string));
    expect(offers[0]!.warriorIds.some((id) => playerWarriorIds.has(id as string))).toBe(true);
    expect(offers[0]!.promoterId).toBeDefined();
  });

  it('per-rival cap binds on outcome: two untargeted bids, only player opponents → one offer', () => {
    const state = makeGameState({ roster: playerRoster() });
    const w1 = makeWarrior({ fame: 100 });
    const w2 = makeWarrior({ fame: 100 });
    const rival = makeRival({ roster: [w1, w2] });
    const offers = convertFor(
      [untargetedBid(w1.id as string), untargetedBid(w2.id as string)],
      [rival],
      state
    );
    // MAX_PLAYER_OFFERS_PER_RIVAL = 1 — keyed on the opponent being a player
    // warrior, not on the bid targeting the player.
    expect(offers).toHaveLength(1);
  });

  it('global cap binds on outcome: five stables bid, exactly three player-bound offers', () => {
    // Player warriors all fame-proximal (decisively outscore the fame-20
    // rival pool); enough of them that pairing exclusivity never binds.
    const state = makeGameState({
      roster: [96, 100, 104, 98].map((f) => makeWarrior({ fame: f })),
    });
    // Rival warriors carry winning careers — the pairwise scorer's win-rate
    // term (+20 for a winless opponent) makes the zero-career player warriors
    // decisively attractive even against fame-equal rival candidates (who
    // otherwise win ties by pool ordering).
    const winningCareer = { wins: 5, losses: 0, kills: 0 } as never;
    const proposers = [0, 1, 2, 3, 4].map(() =>
      makeWarrior({ fame: 100, career: winningCareer })
    );
    const rivals = proposers.map((w) =>
      makeRival({ roster: [w, makeWarrior({ fame: 20, career: winningCareer })] })
    );
    const offers = convertBidsToOffers(
      proposers.map((w, i) => ({
        bid: untargetedBid(w.id as string) as never,
        rivalId: rivals[i]!.id as string,
      })),
      rivals,
      state,
      new SeededRNG(1),
      new Set()
    );
    const playerWarriorIds = new Set(state.roster.map((w) => w.id as string));
    const playerBound = offers.filter((o) =>
      o.warriorIds.some((id) => playerWarriorIds.has(id as string))
    );
    // MAX_PLAYER_OFFERS_GLOBAL = 3, outcome-keyed — pre-fix this is 0
    // because player warriors never enter the untargeted pool at all.
    expect(playerBound).toHaveLength(3);
  });

  it('cap-exhausted bids fall back to rival opponents rather than dying', () => {
    const state = makeGameState({ roster: [makeWarrior({ fame: 100 }), makeWarrior({ fame: 100 })] });
    const w1 = makeWarrior({ fame: 100 });
    const w2 = makeWarrior({ fame: 100 });
    const rival = makeRival({ roster: [w1, w2] });
    // Fallback pool: far-fame rival warriors — less attractive than the
    // fame-proximal player warriors, but bookable.
    const fallback = makeRival({ roster: [makeWarrior({ fame: 20 }), makeWarrior({ fame: 20 })] });
    const offers = convertBidsToOffers(
      [untargetedBid(w1.id as string), untargetedBid(w2.id as string)].map((bid) => ({
        bid: bid as never,
        rivalId: rival.id as string,
      })),
      [rival, fallback],
      state,
      new SeededRNG(1),
      new Set()
    );
    // First bid takes a player warrior (fame-proximal); the cap then binds
    // and the second bid falls back to a rival opponent instead of dying.
    expect(offers).toHaveLength(2);
    const playerWarriorIds = new Set(state.roster.map((w) => w.id as string));
    const playerBound = offers.filter((o) =>
      o.warriorIds.some((id) => playerWarriorIds.has(id as string))
    );
    expect(playerBound).toHaveLength(1);
  });

  it('player avoid-veto binds on outcome: avoided proposers never land on player warriors incidentally', () => {
    const state = makeGameState({ roster: [makeWarrior({ fame: 100 })] });
    const proposer = makeWarrior({ fame: 100 });
    const rival = makeRival({ roster: [proposer] });
    const fallback = makeRival({ roster: [makeWarrior({ fame: 20 })] });
    state.playerAvoids = [proposer.id];
    const offers = convertBidsToOffers(
      [{ bid: untargetedBid(proposer.id as string) as never, rivalId: rival.id as string }],
      [rival, fallback],
      state,
      new SeededRNG(1),
      new Set()
    );
    const playerWarriorIds = new Set(state.roster.map((w) => w.id as string));
    expect(
      offers.filter((o) => o.warriorIds.some((id) => playerWarriorIds.has(id as string)))
    ).toHaveLength(0);
    // ...but the bid still books a rival opponent — the veto shields the
    // player, it doesn't gag the proposer.
    expect(offers).toHaveLength(1);
  });
});
