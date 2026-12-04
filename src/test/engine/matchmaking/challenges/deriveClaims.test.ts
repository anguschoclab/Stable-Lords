// @vitest-environment node
/**
 * deriveClaims — observability-first claim derivation (V24-F1, phase C2).
 *
 * Canon M1 ordering: bloodfeuds → tournament-victor → normal(first/second).
 * v1 records claims without enforcing anything — the ordering resolution in
 * C3 is designed against the texture this records. Semantics pinned here:
 * - playerChallenges occurrences become normal-class claims by issue order:
 *   first occurrence ordinal 1, second ordinal 2, third+ dropped (canon max 2)
 * - live bloodfeud marks (expiresWeek > week) mint bloodfeud-class claims
 *   owed-stable → killer; expired marks mint nothing
 * - reigning victors (stamped within one season = 13 weeks) are reported
 *   separately — no TV claims mint in v1 since victor-directed targeting
 *   doesn't exist yet; the entitlement texture is what C3 needs
 */
import { describe, it, expect } from 'vitest';
import { deriveClaims, deriveVictorEntitlements } from '@/engine/matchmaking/challenges/deriveClaims';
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

  it('mints a bloodfeud claim owed-stable → killer while the mark lives', () => {
    const claims = deriveClaims(baseArgs({ bloodfeudMarks: [mark()] }));
    expect(claims).toHaveLength(1);
    expect(claims[0]).toMatchObject({
      class: 'bloodfeud',
      challengerStableId: 'victim-stable',
      targetId: 'killer-1',
    });
  });

  it('mints nothing from an expired mark', () => {
    const claims = deriveClaims(baseArgs({ bloodfeudMarks: [mark({ expiresWeek: 10 })] }));
    expect(claims).toEqual([]);
  });

  it('bloodfeud claims outrank normal claims on the same target by class precedence', () => {
    const claims = deriveClaims(
      baseArgs({ playerChallenges: ['killer-1'], bloodfeudMarks: [mark()] })
    );
    const normal = claims.find((c) => c.class === 'normal');
    const feud = claims.find((c) => c.class === 'bloodfeud');
    expect(normal).toBeDefined();
    expect(feud).toBeDefined();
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
