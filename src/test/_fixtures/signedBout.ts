import type { GameState, BoutOffer, Promoter } from '@/types/state.types';
import { FightingStyle } from '@/types/shared.types';
import { SeededRNG } from '@/utils/random';
import { makeWarrior } from '@/engine/factories/warriorFactory';
import { makeGameState, makePromoter } from '@/test/_fixtures/factories';

/** Shared bout-spec warrior builder — the boilerplate every pipeline bout
 * fixture repeats (explicit flat attrs + id/name/fame wiring). */
export function makeBoutWarrior(
  id: string,
  name: string,
  style: FightingStyle,
  fame: number,
  rng: SeededRNG
) {
  return makeWarrior({
    id: id as import('@/types/shared.types').WarriorId,
    name,
    style,
    attrs: { ST: 10, CN: 10, SZ: 10, WT: 10, WL: 10, SP: 10, DF: 10 },
    overrides: { fame },
    rng: rng,
  });
}

/** Shared player-stable identity boilerplate for pipeline bout specs. */
export function makeBoutPlayer(fame = 10) {
  return {
    id: 'player-1',
    name: 'Player',
    stableName: 'Player Stable',
    fame,
    renown: 0,
    titles: 0,
  };
}

/** Shared promoter fixture for pipeline bout specs. */
export function makeBoutPromoter(): Promoter {
  return makePromoter({
    id: 'promoter-1' as import('@/types/shared.types').PromoterId,
    name: 'Test Promoter',
    age: 40,
    capacity: 5,
    biases: [],
  });
}

/**
 * Minimal week state carrying one signed bout: Fighter A (player roster) vs
 * Fighter D (rival roster), promoted by a Local Honorable promoter. Shared by
 * the bout-pipeline integration tests that need a bout to actually run.
 */
export function makeSignedBoutState(): GameState {
  const rng = new SeededRNG(1);

  const warriorA = makeWarrior({
    id: 'warrior-a' as import('@/types/shared.types').WarriorId,
    name: 'Fighter A',
    style: FightingStyle.StrikingAttack,
    attrs: { ST: 10, CN: 10, SZ: 10, WT: 10, WL: 10, SP: 10, DF: 10 },
    overrides: { fame: 10 },
    rng: rng,
  });

  const warriorD = makeWarrior({
    id: 'warrior-d' as import('@/types/shared.types').WarriorId,
    name: 'Fighter D',
    style: FightingStyle.BashingAttack,
    attrs: { ST: 12, CN: 12, SZ: 10, WT: 10, WL: 10, SP: 8, DF: 10 },
    overrides: { fame: 5 },
    rng: rng,
  });

  const promoter: Promoter = makePromoter({
    id: 'promoter-1' as import('@/types/shared.types').PromoterId,
    name: 'Test Promoter',
    age: 40,
    capacity: 5,
    biases: [],
  });

  const offer: BoutOffer = {
    id: 'offer-1' as import('@/types/shared.types').BoutOfferId,
    promoterId: 'promoter-1' as import('@/types/shared.types').PromoterId,
    warriorIds: [
      'warrior-a' as import('@/types/shared.types').WarriorId,
      'warrior-d' as import('@/types/shared.types').WarriorId,
    ],
    boutWeek: 1,
    expirationWeek: 2,
    purse: 500,
    hype: 100,
    status: 'Signed',
    responses: {
      ['warrior-a' as import('@/types/shared.types').WarriorId]: 'Accepted',
      ['warrior-d' as import('@/types/shared.types').WarriorId]: 'Accepted',
    },
  };

  return makeGameState({
    meta: { gameName: 'Stable Lords', version: '1.0', createdAt: '' },
    fame: 10,
    roster: [warriorA],
    rivals: [
      {
        id: 'rival-1',
        owner: {
          id: 'owner-d',
          name: 'Rival D',
          stableName: 'Rival Stable',
          fame: 0,
          renown: 0,
          titles: 0,
        },
        roster: [warriorD],
        treasury: 100,
        fame: 0,
      } as any,
    ],
    boutOffers: { ['offer-1' as import('@/types/shared.types').BoutOfferId]: offer as any },
    promoters: { ['promoter-1' as import('@/types/shared.types').PromoterId]: promoter as any },
    recruitPool: [],
    player: makeBoutPlayer() as any,
  });
}
