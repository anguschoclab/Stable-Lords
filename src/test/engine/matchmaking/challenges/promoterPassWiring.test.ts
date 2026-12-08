// @vitest-environment node
/**
 * Claim-booking wiring into runPromoterPass (V24-F1 phase C3b).
 *
 * Canon M1 enforcement: a challenge claim that resolves produces a SIGNED
 * bout offer — the fight happens, no decline gauntlet (canon: challenges go
 * through; avoids are the intended counterplay, sharpening registered).
 * The booking consumes both warriors: promoter scans never re-match them.
 */
import { describe, it, expect } from 'vitest';
import { runPromoterPass } from '@/engine/pipeline/passes/PromoterPass';
import { makeGameState, makeWarrior } from '@/test/_fixtures/factories';
import { FightingStyle } from '@/types/shared.types';
import type { GameState } from '@/types/state.types';

const PLAYER_STABLE = 'player-stable-id';

function challengeState(): GameState {
  // player warrior p1, challenged target t1 in a rival stable
  const attrs = { fame: 60, status: 'Active', style: FightingStyle.StrikingAttack } as const;
  const p1 = makeWarrior({ id: 'p1', ...attrs } as never);
  const t1 = makeWarrior({ id: 't1', stableId: 'rival-a', ...attrs } as never);
  const filler = makeWarrior({ id: 't2', stableId: 'rival-a', ...attrs } as never);
  const state = makeGameState({
    week: 10,
    absoluteWeek: 10,
    roster: [p1],
    playerChallenges: ['t1'],
    player: { id: PLAYER_STABLE } as never,
    arenaHistory: [],
  } as never) as GameState;
  state.rivals = [
    {
      id: 'rival-a',
      stableId: 'rival-a',
      roster: [t1, filler],
      owner: { id: 'rival-a', name: 'Rival', stableName: 'Rival A', fame: 100 },
    } as never,
  ];
  state.realmRankings = {
    p1: { overallRank: 1, compositeScore: 100 },
    t1: { overallRank: 2, compositeScore: 100 },
    t2: { overallRank: 3, compositeScore: 100 },
  } as never;
  return state;
}

describe('runPromoterPass — claim enforcement (C3b)', () => {
  it('a player challenge on an available target produces a SIGNED offer, no decline gauntlet', () => {
    const state = challengeState();
    const impact = runPromoterPass(state);
    const offers = Object.values(
      (impact as never as { boutOffers?: Record<string, never> }).boutOffers ?? {}
    );
    const claim = offers.find((o) => {
      const offer = o as { warriorIds: string[]; status: string };
      return offer.warriorIds.includes('t1') && offer.warriorIds.includes('p1');
    }) as { status: string; responses: Record<string, string> } | undefined;
    expect(claim).toBeDefined();
    expect(claim!.status).toBe('Signed');
    expect(claim!.responses['t1']).toBe('Accepted');
    expect(claim!.responses['p1']).toBe('Accepted');
  });

  it('the consumed target never reappears in ordinary scan offers the same week', () => {
    const state = challengeState();
    const impact = runPromoterPass(state);
    const offers = Object.values(
      (impact as never as { boutOffers?: Record<string, never> }).boutOffers ?? {}
    );
    const t1Offers = offers.filter((o) =>
      (o as { warriorIds: string[] }).warriorIds.includes('t1')
    );
    expect(t1Offers).toHaveLength(1);
  });

  it('no claims means no signed offers — ordinary world unchanged', () => {
    const state = challengeState();
    state.playerChallenges = [];
    const impact = runPromoterPass(state);
    const offers = Object.values(
      (impact as never as { boutOffers?: Record<string, never> }).boutOffers ?? {}
    );
    expect(offers.every((o) => (o as { status: string }).status !== 'Signed')).toBe(true);
  });
});
