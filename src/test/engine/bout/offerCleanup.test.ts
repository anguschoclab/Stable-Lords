/**
 * Boundary contract for pruneBoutOffers — the single cleanup source of truth
 * shared by finalizeState and RivalStrategyPass. The expiration semantics are
 * load-bearing for direction-B offer processing: an unsigned offer must be
 * valid THROUGH its expiration week — rival evaluation in that week's
 * pipeline is the only response window promoter-born offers ever get (they
 * are created as mid-week impacts, invisible to same-week processing).
 */
import { describe, it, expect } from 'vitest';
import { pruneBoutOffers } from '@/engine/bout/offerCleanup';
import { makeBoutOffer } from '@/test/_fixtures/factories';
import type { BoutOfferId } from '@/types/shared.types';
import type { BoutOffer } from '@/types/state.types';

function pruneOne(offer: BoutOffer, justFinished: number): BoutOffer | undefined {
  const out = pruneBoutOffers({ [offer.id]: offer } as never, justFinished);
  return out[offer.id as BoutOfferId];
}

describe('pruneBoutOffers expiration boundary', () => {
  const base = {
    boutWeek: 5,
    expirationWeek: 3,
    createdAbsoluteWeek: 2,
    status: 'Proposed' as const,
  };

  it('keeps an unsigned offer whose expiration week is still in the future', () => {
    const offer = makeBoutOffer({ ...base, id: 'o1' as BoutOfferId });
    expect(pruneOne(offer, 2)).toBeDefined();
  });

  it('keeps an unsigned offer THROUGH its expiration week (boundary)', () => {
    // expiration resolves to absolute 3. During the week-3 pipeline
    // (justFinished = 3) the offer is still inside its response window — this
    // is the week rivals evaluate it. The off-by-one `<=` pruned it exactly
    // here, which is how promoter offers were born dead.
    const offer = makeBoutOffer({ ...base, id: 'o2' as BoutOfferId });
    expect(pruneOne(offer, 3)).toBeDefined();
  });

  it('drops an unsigned offer once its expiration week has passed', () => {
    const offer = makeBoutOffer({ ...base, id: 'o3' as BoutOfferId });
    expect(pruneOne(offer, 4)).toBeUndefined();
    expect(pruneOne(offer, 5)).toBeUndefined();
  });

  it('keeps signed offers past expiry but drops them after the bout week', () => {
    const offer = makeBoutOffer({ ...base, id: 'o4' as BoutOfferId, status: 'Signed' });
    expect(pruneOne(offer, 3)).toBeDefined();
    expect(pruneOne(offer, 5)).toBeUndefined();
  });
});
