/**
 * deriveClaims — observability-first claim derivation (V24-F1 phase C2).
 *
 * Pure: reads the existing challenge/feud/victor state shapes and produces
 * the canon M1 claim records consumed by `PromoterPass` enforcement.
 * Victor entitlements remain recording-only until victor-directed targeting exists.
 */
import type { BloodfeudMark } from '@/types/state/gameState';
import type { WarriorId } from '@/types/shared.types';
import type { ChallengeClaim } from './types';
import { deriveAbsoluteWeek } from '@/engine/core/absoluteWeek';

/** One season in weeks — the v1 victor-reign window (adjudicable, see plan). */
const VICTOR_REIGN_WEEKS = 13;

/**
 * Inputs needed to derive one week of player challenge claims.
 */
interface DeriveClaimsArgs {
  week: number;
  playerStableId: string;
  playerChallenges: string[];
  bloodfeudMarks?: BloodfeudMark[];
}

/**
 * Derive this week's challenge claims — entitlement-upgrade semantics
 * (revised 2026-12-04 after the organic probe showed auto-generation
 * produces a feud-flood and violates player agency):
 * - playerChallenges occurrences → claims, ordinal by occurrence order
 *   (first 1, second 2, third+ dropped — canon double-challenge cap)
 * - bloodfeud marks NEVER mint claims by themselves: canon feuds are
 *   entitlements, not obligations. Instead a player explicit challenge on a
 *   warrior the player stable holds a live feud mark against upgrades to
 *   bloodfeud class (canon precedence). Rival feud expression stays in the
 *   bid channel — the v1 plan decision.
 * No TV claims in v1: victor-directed targeting doesn't exist yet — the
 * entitlement texture is reported separately by deriveVictorEntitlements.
 */
export function deriveClaims(args: DeriveClaimsArgs): ChallengeClaim[] {
  const claims: ChallengeClaim[] = [];

  const livePlayerFeudTargets = new Set<string>(
    (args.bloodfeudMarks ?? [])
      .filter((m) => m.owedStableId === args.playerStableId && m.expiresWeek > args.week)
      .map((m) => String(m.killerWarriorId))
  );

  const occurrences = new Map<string, number>();
  for (const targetId of args.playerChallenges) {
    const n = (occurrences.get(targetId) ?? 0) + 1;
    occurrences.set(targetId, n);
    if (n > 2) continue; // canon double-challenge ceiling
    claims.push({
      challengerStableId: args.playerStableId,
      targetId: targetId as WarriorId,
      class: livePlayerFeudTargets.has(targetId) ? 'bloodfeud' : 'normal',
      ordinal: n as 1 | 2,
      weekIssued: args.week,
    });
  }

  return claims;
}

/**
 * Recorded entitlement texture for a warrior still inside their tournament-victor reign.
 */
interface VictorEntitlement {
  warriorId: string;
  stableId: string | undefined;
  tournamentId: string;
}

/**
 * Reigning tournament victors — a victor reigns for VICTOR_REIGN_WEEKS from
 * their win (v1 recording window, adjudicable). Reported separately from
 * claims because victor-DIRECTED targeting doesn't exist yet; C3 needs the
 * texture of how often victors even exist before deciding what their
 * precedence is worth.
 */
export function deriveVictorEntitlements(args: {
  warriors: {
    id: string;
    stableId?: string;
    tournamentVictorUntil?: { tournamentId: string; week: number; year: number };
  }[];
  week: number;
  year: number;
}): VictorEntitlement[] {
  const out: VictorEntitlement[] = [];
  const nowAbsolute = deriveAbsoluteWeek(args.year, args.week);
  for (const w of args.warriors) {
    const stamp = w.tournamentVictorUntil;
    if (!stamp) continue;
    const stampAbsolute = deriveAbsoluteWeek(stamp.year, stamp.week);
    if (nowAbsolute - stampAbsolute < VICTOR_REIGN_WEEKS) {
      out.push({ warriorId: w.id, stableId: w.stableId, tournamentId: stamp.tournamentId });
    }
  }
  return out;
}
