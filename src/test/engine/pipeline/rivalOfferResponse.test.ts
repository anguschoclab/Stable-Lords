/**
 * Pipeline-level regression tests for direction-B offer processing: a Proposed
 * promoter offer must receive a response from every rival-side participant
 * within one week. Phase 0 funnel telemetry showed player-involving promoter
 * offers dying with both responses `Pending` through the real pipeline while
 * the isolated mechanics respond correctly — these tests pin the wiring.
 */
import { describe, it, expect } from 'vitest';
import { advanceWeek } from '@/engine/pipeline/services/weekPipelineService';
import type { GameState, BoutOffer, Promoter } from '@/types/state.types';
import { FightingStyle } from '@/types/shared.types';
import type { WarriorId, BoutOfferId, PromoterId } from '@/types/shared.types';
import { SeededRNG } from '@/utils/random';
import { makeGameState } from '@/test/_fixtures/factories';
import { makeBoutWarrior, makeBoutPromoter, makeBoutPlayer } from '@/test/_fixtures/signedBout';

function buildWarrior(id: string, name: string, fame: number, rng: SeededRNG) {
  return makeBoutWarrior(id, name, FightingStyle.StrikingAttack, fame, rng);
}

/** Real promoter-offer shape: expiration = created + 1, bout = created + 2. */
function proposedOffer(id: string, warriorA: WarriorId, warriorB: WarriorId): BoutOffer {
  return {
    id: id as BoutOfferId,
    promoterId: 'promoter-1' as PromoterId,
    warriorIds: [warriorA, warriorB],
    boutWeek: 3,
    expirationWeek: 2,
    createdAbsoluteWeek: 1,
    // NOTE: mirrors a promoter-born offer — created mid-week-1 as an impact,
    // invisible to week-1 processing; its FIRST possible processing window is
    /// the week-2 pipeline. expiration display week 2 resolves to absolute 2.
    purse: 200,
    hype: 60,
    status: 'Proposed',
    responses: { [warriorA]: 'Pending', [warriorB]: 'Pending' } as never,
  } as BoutOffer;
}

function baseState(overrides: Parameters<typeof makeGameState>[0]): GameState {
  const promoter: Promoter = makeBoutPromoter();
  return makeGameState({
    meta: { gameName: 'Stable Lords', version: '1.0', createdAt: '' },
    week: 2,
    absoluteWeek: 2,
    fame: 10,
    promoters: { ['promoter-1' as PromoterId]: promoter as never },
    recruitPool: [],
    player: makeBoutPlayer() as never,
    ...overrides,
  });
}

describe('direction-B rival responses through the pipeline', () => {
  it('control: rival-vs-rival promoter offer gets responses within one week', async () => {
    const rng = new SeededRNG(1);
    const warriorR1 = buildWarrior('warrior-r1', 'Rival One', 10, rng);
    const warriorR2 = buildWarrior('warrior-r2', 'Rival Two', 10, rng);
    const offer = proposedOffer('offer-rr', 'warrior-r1' as WarriorId, 'warrior-r2' as WarriorId);
    const state = baseState({
      roster: [],
      rivals: [
        {
          id: 'rival-1',
          owner: {
            id: 'owner-1',
            name: 'Owner One',
            stableName: 'S1',
            fame: 0,
            renown: 0,
            titles: 0,
          },
          roster: [warriorR1],
          treasury: 1000,
          fame: 0,
        } as never,
        {
          id: 'rival-2',
          owner: {
            id: 'owner-2',
            name: 'Owner Two',
            stableName: 'S2',
            fame: 0,
            renown: 0,
            titles: 0,
          },
          roster: [warriorR2],
          treasury: 1000,
          fame: 0,
        } as never,
      ],
      boutOffers: { ['offer-rr' as BoutOfferId]: offer },
    });

    const next = await advanceWeek(state);
    const out = next.boutOffers?.['offer-rr' as BoutOfferId];
    // Both rival stables evaluate their own warrior's participation weekly.
    // The offer may legitimately be pruned after a refusal cascade, but if it
    // survives in any form the responses must not both be silent.
    if (out) {
      const responses = Object.values(out.responses ?? {});
      expect(responses.some((r) => r !== 'Pending')).toBe(true);
    } else {
      // Pruned without any response is exactly the defect under test — fail
      // loudly rather than vacuously passing.
      throw new Error('offer pruned without any rival response');
    }
  });

  it('rival responds to a promoter offer pairing their warrior with a player warrior', async () => {
    const rng = new SeededRNG(1);
    const playerWarrior = buildWarrior('warrior-p', 'Player Star', 10, rng);
    const rivalWarrior = buildWarrior('warrior-r', 'Rival Challenger', 10, rng);
    const offer = proposedOffer('offer-pr', 'warrior-r' as WarriorId, 'warrior-p' as WarriorId);
    const state = baseState({
      roster: [playerWarrior],
      rivals: [
        {
          id: 'rival-1',
          owner: {
            id: 'owner-1',
            name: 'Owner One',
            stableName: 'S1',
            fame: 0,
            renown: 0,
            titles: 0,
          },
          roster: [rivalWarrior],
          treasury: 1000,
          fame: 0,
        } as never,
      ],
      boutOffers: { ['offer-pr' as BoutOfferId]: offer },
    });

    const next = await advanceWeek(state);
    const out = next.boutOffers?.['offer-pr' as BoutOfferId];
    expect(out, 'offer must survive its first week (expiration is week 2)').toBeDefined();
    expect(
      out!.responses?.['warrior-r' as WarriorId],
      'the rival stable must evaluate and answer for its own warrior'
    ).not.toBe('Pending');
  });
});
