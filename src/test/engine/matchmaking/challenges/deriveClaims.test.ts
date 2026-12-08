// @vitest-environment node
/**
 * deriveClaims — observability-first claim derivation (V24-F1, phase C2).
 *
 * Canon M1 ordering: bloodfeuds → tournament-victor → normal(first/second).
 * Semantics pinned here (REVISED 2026-12-04 after the organic probe):
 * - playerChallenges occurrences become claims by issue order: first
 *   occurrence ordinal 1, second ordinal 2, third+ dropped (canon max 2)
 * - ENTITLEMENT UPGRADE, not auto-generation: a bloodfeud mark never mints
 *   a claim by itself — canon feuds are entitlements, not obligations, and
 *   auto-booking would force unconsenting stables (including the player)
 *   into fights. Instead, when the player explicitly challenges a warrior
 *   their stable holds a live feud mark against, the claim upgrades to
 *   bloodfeud class (canon precedence). Rival feud expression stays in the
 *   bid channel (emitBloodfeudBid) — the v1 plan decision.
 * - reigning victors (stamped within one season = 13 weeks) are reported
 *   separately — no TV claims mint in v1 since victor-directed targeting
 *   doesn't exist yet; the entitlement texture is what C3 needs
 *
 * Probe evidence behind the revision: 500 kills/40wk auto-generated 1599
 * Signed bookings (~40/wk) — a feud-flood that consumed killers weekly and
 * would have forced player warriors into unchosen fights.
 */
import { describe, it, expect } from 'vitest';
import {
  deriveClaims,
  deriveVictorEntitlements,
} from '@/engine/matchmaking/challenges/deriveClaims';
import type { BloodfeudMark } from '@/types/state/gameState';
import type { WarriorId } from '@/types/shared.types';

const PLAYER = 'player-stable';

const baseArgs = (over: Record<string, unknown> = {}) => ({
  week: 10,
  playerStableId: PLAYER,
  playerChallenges: [] as string[],
  bloodfeudMarks: [] as BloodfeudMark[],
  ...over,
});

describe('deriveClaims — normal class from player marks', () => {
  it('first occurrence of a target is ordinal 1, second ordinal 2', () => {
    const claims = deriveClaims(baseArgs({ playerChallenges: ['t1', 't2', 't1'] }));
    const t1 = claims.filter((c) => c.targetId === 't1');
    expect(t1).toHaveLength(2);
    expect(t1[0]).toMatchObject({ class: 'normal', ordinal: 1, challengerStableId: PLAYER });
    expect(t1[1]).toMatchObject({ class: 'normal', ordinal: 2 });
    expect(claims.find((c) => c.targetId === 't2')).toMatchObject({ ordinal: 1 });
  });

  it('drops occurrences past the second — canon double-challenge is the ceiling', () => {
    const claims = deriveClaims(baseArgs({ playerChallenges: ['t1', 't1', 't1', 't1'] }));
    expect(claims.filter((c) => c.targetId === 't1')).toHaveLength(2);
  });

  it('an empty challenge list mints no normal claims', () => {
    expect(deriveClaims(baseArgs())).toEqual([]);
  });
});

describe('deriveClaims — bloodfeud class from live marks', () => {
  const mark = (over: Partial<BloodfeudMark> = {}): BloodfeudMark => ({
    killerWarriorId: 'killer-1' as WarriorId,
    killerStableId: 'killer-stable',
    owedStableId: 'victim-stable',
    expiresWeek: 13,
    ...over,
  });

  it('a mark alone mints NOTHING — entitlements are not obligations', () => {
    const claims = deriveClaims(baseArgs({ bloodfeudMarks: [mark({ owedStableId: PLAYER })] }));
    expect(claims).toEqual([]);
  });

  it('player challenge on the killer upgrades to bloodfeud class while the player-owed mark lives', () => {
    const claims = deriveClaims(
      baseArgs({
        playerChallenges: ['killer-1'],
        bloodfeudMarks: [mark({ owedStableId: PLAYER })],
      })
    );
    expect(claims).toHaveLength(1);
    expect(claims[0]).toMatchObject({
      class: 'bloodfeud',
      challengerStableId: PLAYER,
      targetId: 'killer-1',
      ordinal: 1,
    });
  });

  it('no upgrade when the feud mark is owed to a DIFFERENT stable', () => {
    const claims = deriveClaims(
      baseArgs({
        playerChallenges: ['killer-1'],
        bloodfeudMarks: [mark({ owedStableId: 'some-other-stable' })],
      })
    );
    expect(claims).toHaveLength(1);
    expect(claims[0]).toMatchObject({ class: 'normal' });
  });

  it('no upgrade from an expired mark', () => {
    const claims = deriveClaims(
      baseArgs({
        playerChallenges: ['killer-1'],
        bloodfeudMarks: [mark({ owedStableId: PLAYER, expiresWeek: 10 })],
      })
    );
    expect(claims[0]).toMatchObject({ class: 'normal' });
  });
});

describe('deriveVictorEntitlements — reigning tournament victors', () => {
  it('reports victors stamped within the last 13 weeks as reigning', () => {
    const warriors = [
      {
        id: 'w1',
        stableId: 'stable-a',
        tournamentVictorUntil: { tournamentId: 't-x', week: 3, year: 1 },
      },
    ];
    const ents = deriveVictorEntitlements({ warriors: warriors as never, week: 10, year: 1 });
    expect(ents).toHaveLength(1);
    expect(ents[0]).toMatchObject({ warriorId: 'w1', stableId: 'stable-a' });
  });

  it('a stamp older than a season no longer reigns', () => {
    const warriors = [
      {
        id: 'w1',
        stableId: 'stable-a',
        tournamentVictorUntil: { tournamentId: 't-x', week: 1, year: 1 },
      },
    ];
    // week 20, year 1 — 19 weeks later, past the 13-week season
    const ents = deriveVictorEntitlements({ warriors: warriors as never, week: 20, year: 1 });
    expect(ents).toEqual([]);
  });
});
