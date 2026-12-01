import { describe, it, expect, beforeEach } from 'vitest';
import { createFreshState } from '@/engine/factories/gameStateFactory';
import { populateTestState } from '@/test/_setup/testHelpers';
import { runRankingsPass } from '@/engine/pipeline/passes/RankingsPass';
import { runPromoterPass } from '@/engine/pipeline/passes/PromoterPass';
import { processWeekBouts } from '@/engine/bout/services/boutProcessorService';
import { respondToBoutOffer } from '@/engine/bout/mutations/contractMutations';
import { resolveImpacts } from '@/engine/impacts';
import { GameState, BoutOffer } from '@/types/state.types';
import type { BoutOfferId, WarriorId } from '@/types/shared.types';
import { makeWarrior, makeRival } from '@/test/_fixtures/factories';
import { FightingStyle } from '@/types/shared.types';

describe('Contract System Cycle', () => {
  let state: GameState;

  beforeEach(() => {
    state = createFreshState('test-seed');
    state = populateTestState(state);

    // Deterministic cross-stable world (1.1 fallout): the engine-factory
    // warriors populateTestState adds never stamp `status`, so isActive()
    // filters them out of every pool — pre-1.1 this test passed purely on
    // intra-player pairings, the spam the cross-stable rule removed. Fixture
    // warriors carry status 'Active'; makeRival auto-stamps stableId.
    const pw = [0, 1, 2, 3].map((i) =>
      makeWarrior({
        id: `pw${i}` as WarriorId,
        name: `Player ${i}`,
        style: FightingStyle.StrikingAttack,
        overrides: { fame: 80 + i * 10 },
      })
    );
    const rw = [0, 1, 2, 3].map((i) =>
      makeWarrior({
        id: `rw${i}` as WarriorId,
        name: `Rival ${i}`,
        style: FightingStyle.BashingAttack,
        overrides: { fame: 80 + i * 10 },
      })
    );
    state.roster = pw;
    state.rivals = [makeRival({ id: 'r1' as never, roster: rw })];

    // Pre-initialize rankings cache
    const rankingImpact = runRankingsPass(state);
    state = resolveImpacts(state, [rankingImpact]);
  });

  it('should generate bout offers in PromoterPass', () => {
    const promoterImpact = runPromoterPass(state);
    const offers = Object.values(promoterImpact.boutOffers || {}) as BoutOffer[];
    expect(offers.length).toBeGreaterThan(0);
    expect(offers[0]!.status).toBe('Proposed');
  });

  it("should transition offer to 'Signed' when accepted by player", () => {
    const promoterImpact = runPromoterPass(state);
    const stateWithOffers = resolveImpacts(state, [promoterImpact]);
    const offers = Object.values(stateWithOffers.boutOffers || {}) as BoutOffer[];

    // Find an offer for a player warrior
    const offer = offers.find((o) =>
      o.warriorIds.some((wId) => stateWithOffers.roster.some((pW) => pW.id === wId))
    );
    expect(offer).toBeDefined();
    if (!offer) throw new Error('Offer not found');
    const playerWarrior = stateWithOffers.roster.find((w) => offer.warriorIds.includes(w.id));
    if (!playerWarrior) throw new Error('Player warrior not found for offer');

    // Simulate accepting an offer — BOTH warriors must accept to reach
    // 'Signed' status.
    const w1 = offer.warriorIds[0]!;
    const w2 = offer.warriorIds[1]!;
    let impact = respondToBoutOffer(stateWithOffers, offer.id, w1, 'Accepted');
    let signedState = resolveImpacts(stateWithOffers, [impact]);
    impact = respondToBoutOffer(signedState, offer.id, w2, 'Accepted');
    signedState = resolveImpacts(signedState, [impact]);
    expect(signedState.boutOffers![offer.id as BoutOfferId]!.status).toBe('Signed');
  });

  it('should payout the purse upon bout resolution via processWeekBouts', () => {
    const promoterImpact = runPromoterPass(state);
    let s = resolveImpacts(state, [promoterImpact]);
    const offers = Object.values(s.boutOffers || {}) as BoutOffer[];
    const offer = offers.find((o) =>
      o.warriorIds.some((wId) => s.roster.some((pW) => pW.id === wId))
    );
    expect(offer).toBeDefined();
    if (!offer) throw new Error('Offer not found');
    const playerWarrior = s.roster.find((w) => offer.warriorIds.includes(w.id));
    if (!playerWarrior) throw new Error('Player warrior not found for offer in payout test');
    const initialGold = s.treasury;

    // Sign the first offer for both warriors
    const w1 = offer.warriorIds[0]!;
    const w2 = offer.warriorIds[1]!;
    let signImpact = respondToBoutOffer(s, offer.id, w1, 'Accepted');
    s = resolveImpacts(s, [signImpact]);
    signImpact = respondToBoutOffer(s, offer.id, w2, 'Accepted');
    s = resolveImpacts(s, [signImpact]);

    // Ensure the bout is scheduled for the CURRENT week so processWeekBouts picks it up
    s = resolveImpacts(s, [
      {
        boutOffers: {
          [offer.id as BoutOfferId]: {
            ...s.boutOffers![offer.id],
            boutWeek: s.week,
            status: 'Signed',
          },
        } as Record<BoutOfferId, BoutOffer>,
      },
    ]);

    // Run the week processing
    const processed = processWeekBouts(s);

    // Check results
    expect(processed.results.length).toBeGreaterThan(0);
    const ourBout = processed.results.find((r) => r.contractId === offer.id);
    expect(ourBout).toBeDefined();
    if (!ourBout) throw new Error('Bout not found');

    const resolvedState = resolveImpacts(s, [processed.impact]);

    // Gold should have increased (either by purse or show fee)
    expect(resolvedState.treasury).toBeGreaterThan(initialGold);

    // Contract should be cleared
  });
});
