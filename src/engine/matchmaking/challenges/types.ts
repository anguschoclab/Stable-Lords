/**
 * V24-F1 challenge claims — canon M1 precedence ordering foundation.
 *
 * Canon (terrablood M1): challenge resolution ordering is
 * DA warriors → bloodfeuds → tournament-victor challenges →
 * normal challenges (first, then second) → random.
 *
 * v1 is OBSERVABILITY-ONLY: claims are derived and recorded, nothing is
 * enforced yet — the ordering resolution lands in C3 against observed
 * claim texture. Semantics documented here are therefore recording
 * semantics; they sharpen before enforcement, never after.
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
