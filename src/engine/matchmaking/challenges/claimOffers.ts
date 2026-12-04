/**
 * Claim-booking offer construction (V24-F1 phase C3b).
 *
 * Canon M1: a resolved challenge goes through — the offer is born SIGNED
 * with both sides accepted, bypassing the decline gauntlet entirely. The
 * avoid system is the canon counterplay (sharpening registered in the
 * plan); v1 implements the literal reading.
 */
import type { BoutOffer } from '@/types/state/rankings';
import type { BoutOfferId } from '@/types/shared.types';
import type { PromoterId, WarriorId, StableId } from '@/types/shared.types';
import type { GameState } from '@/types/state.types';
import type { IRNGService } from '@/engine/core/rng/IRNGService';
import { displayWeek } from '@/engine/core/absoluteWeek';
import type { ClaimBooking } from './resolveClaims';

/** Virtual promoter for challenge-booked fights — parallel to BID_MATCHMAKING. */
export const CHALLENGE_MATCHMAKING_ID = 'CHALLENGE_MATCHMAKING' as PromoterId;

/**
 * Build the Signed bout offer for a resolved claim booking. Purse/hype are
 * fame-driven like the bid-matchmaking precedent — challenges are stable
 * business, not promoter inventory.
 */
export function buildClaimOffer(args: {
  booking: ClaimBooking;
  state: GameState;
  rng: IRNGService;
  arenaId: string | undefined;
  fameOf: (id: WarriorId) => number;
}): BoutOffer {
  const { booking, state, rng, arenaId, fameOf } = args;
  const { claim } = booking;
  const offerId = `chal_${rng.uuid()}` as BoutOfferId;
  const fameSum = fameOf(booking.fulfillerId) + fameOf(booking.targetId);
  // Canon texture: a challenge the crowd knows about draws — bloodfeuds most
  // of all. Modest flat bonuses over the bid formula baseline.
  const classHype = claim.class === 'bloodfeud' ? 30 : claim.class === 'tournament-victor' ? 20 : 10;
  return {
    id: offerId,
    promoterId: CHALLENGE_MATCHMAKING_ID,
    proposerStableId: claim.challengerStableId as StableId,
    warriorIds: [booking.fulfillerId, booking.targetId],
    boutWeek: displayWeek(state.absoluteWeek + 2),
    expirationWeek: displayWeek(state.absoluteWeek + 1),
    createdAbsoluteWeek: state.absoluteWeek,
    purse: Math.max(50, Math.floor(fameSum)),
    hype: Math.max(40, Math.floor(fameSum) + classHype),
    status: 'Signed',
    responses: {
      [booking.fulfillerId]: 'Accepted',
      [booking.targetId]: 'Accepted',
    },
    arenaId,
  };
}
