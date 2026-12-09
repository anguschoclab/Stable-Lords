/**
 * V24-F1 challenge claims — canon M1 precedence ordering foundation.
 *
 * Canon (terrablood M1): challenge resolution ordering is
 * DA warriors → bloodfeuds → tournament-victor challenges →
 * normal challenges (first, then second) → random.
 *
 * v1 enforcement covers player normal/bloodfeud claims through
 * `resolveChallengeClaims` + `PromoterPass`. Tournament-victor persistence
 * exists, but victor-directed targeting does not yet mint claims; DA stays
 * vacuous until an arena-champion anchor exists.
 */
import type { WarriorId } from '@/types/shared.types';

/**
 * Canon precedence bucket for a challenge claim.
 */
type ChallengeClass = 'da' | 'bloodfeud' | 'tournament-victor' | 'normal';

/**
 * Stable-level claim on a target warrior, carrying the metadata needed for canon precedence ordering.
 */
export interface ChallengeClaim {
  /** Stable-level challenger — matches the existing UX where the player
   *  marks targets for the stable rather than warrior-to-warrior pairing. */
  challengerStableId: string;
  targetId: WarriorId;
  class: ChallengeClass;
  /** Canon ordering within the normal class: the first weekly challenge on
   *  a target outranks the second. Occurrences past the second are dropped. */
  ordinal: 1 | 2;
  weekIssued: number;
}

/** Canon precedence — lower number wins. DA is vacuous in v1 (no
 *  arena-champion concept exists in engine) but slotted so the ordering
 *  is correct when it lands. */
export const CHALLENGE_CLASS_PRECEDENCE: Record<ChallengeClass, number> = {
  da: 0,
  bloodfeud: 1,
  'tournament-victor': 2,
  normal: 3,
};
