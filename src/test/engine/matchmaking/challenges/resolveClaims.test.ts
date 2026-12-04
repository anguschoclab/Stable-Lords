// @vitest-environment node
/**
 * resolveChallengeClaims — canon M1 enforcement core (V24-F1 phase C3a).
 *
 * Canon ordering: bloodfeud → tournament-victor → normal(first) → normal(second)
 * → random fallback. Semantics pinned:
 * - competing claims on one target resolve by (class precedence, ordinal,
 *   week-rotated stable hash) — the hash rotates weekly so no stable is
 *   systematically favored, and resolution consumes no rng
 * - the winning claim books ONLY if a fulfiller exists: a bookable stablemate
 *   of the challenger, closest composite score to the target, no recent fight
 *   vs the target, not already consumed by an earlier booking
 * - losing/unfulfillable claims LAPSE — their warriors stay eligible for
 *   ordinary matchmaking (canon random fallback)
 * - targets that aren't bookable lapse every claim on them
 */
import { describe, it, expect } from 'vitest';
import { resolveChallengeClaims } from '@/engine/matchmaking/challenges/resolveClaims';
import type { ChallengeClaim } from '@/engine/matchmaking/challenges/types';
import type { WarriorId } from '@/types/shared.types';

const wid = (s: string) => s as WarriorId;

const claim = (over: Partial<ChallengeClaim>): ChallengeClaim => ({
  challengerStableId: 'stable-x',
  targetId: wid('target'),
  class: 'normal',
  ordinal: 1,
  weekIssued: 10,
  ...over,
});

/** Minimal world fixture: warriors keyed by id with stable + score. */
const world = (
  warriors: { id: string; stableId: string; score: number; bookable?: boolean }[],
  over: Record<string, unknown> = {}
) => ({
  week: 10,
  warriors: warriors.map((w) => ({
    id: wid(w.id),
    stableId: w.stableId,
    score: w.score,
    bookable: w.bookable ?? true,
  })),
  recentPairs: new Set<string>(),
  ...over,
});

describe('resolveChallengeClaims — single claims', () => {
  it('books the closest-score bookable stablemate against the target', () => {
    const w = world([
      { id: 'target', stableId: 'stable-t', score: 100 },
      { id: 'c1', stableId: 'stable-x', score: 90 },
      { id: 'c2', stableId: 'stable-x', score: 105 },
    ]);
    const out = resolveChallengeClaims({ claims: [claim({})], ...w } as never);
    expect(out.bookings).toHaveLength(1);
    // c2 at 105 is closer to the target's 100 than c1 at 90
    expect(out.bookings[0]).toMatchObject({ fulfillerId: wid('c2'), targetId: wid('target') });
  });

  it('lapses when every stablemate is unbookable — no booking, claim dies', () => {
    const w = world([
      { id: 'target', stableId: 'stable-t', score: 100 },
      { id: 'c1', stableId: 'stable-x', score: 100, bookable: false },
    ]);
    const out = resolveChallengeClaims({ claims: [claim({})], ...w } as never);
    expect(out.bookings).toHaveLength(0);
    expect(out.lapsed).toHaveLength(1);
  });

  it('lapses when the target itself is unbookable', () => {
    const w = world([
      { id: 'target', stableId: 'stable-t', score: 100, bookable: false },
      { id: 'c1', stableId: 'stable-x', score: 100 },
    ]);
    const out = resolveChallengeClaims({ claims: [claim({})], ...w } as never);
    expect(out.bookings).toHaveLength(0);
  });

  it('never books a stablemate with a recent fight against the target', () => {
    const w = world([
      { id: 'target', stableId: 'stable-t', score: 100 },
      { id: 'c1', stableId: 'stable-x', score: 100 },
    ]);
    w.recentPairs = new Set(['c1|target']);
    const out = resolveChallengeClaims({ claims: [claim({})], ...w } as never);
    expect(out.bookings).toHaveLength(0);
  });
});

describe('resolveChallengeClaims — canon precedence competition', () => {
  const contestedWorld = () =>
    world([
      { id: 'target', stableId: 'stable-t', score: 100 },
      { id: 'cx', stableId: 'stable-x', score: 100 },
      { id: 'cy', stableId: 'stable-y', score: 100 },
    ]);

  it('bloodfeud beats normal on the same target', () => {
    const claims = [
      claim({ challengerStableId: 'stable-x', class: 'normal' }),
      claim({ challengerStableId: 'stable-y', class: 'bloodfeud' }),
    ];
    const out = resolveChallengeClaims({ claims, ...contestedWorld() } as never);
    expect(out.bookings).toHaveLength(1);
    expect(out.bookings[0]!.claim.class).toBe('bloodfeud');
    expect(out.bookings[0]!.fulfillerId).toBe(wid('cy'));
    // the losing normal claim lapses — its warrior stays matchmaking-eligible
    expect(out.lapsed.some((c) => c.class === 'normal')).toBe(true);
  });

  it('first ordinal beats second ordinal across stables', () => {
    const claims = [
      claim({ challengerStableId: 'stable-x', ordinal: 2 }),
      claim({ challengerStableId: 'stable-y', ordinal: 1 }),
    ];
    const out = resolveChallengeClaims({ claims, ...contestedWorld() } as never);
    expect(out.bookings[0]!.fulfillerId).toBe(wid('cy'));
  });

  it('tournament-victor beats normal, loses to bloodfeud', () => {
    const claims = [
      claim({ challengerStableId: 'stable-x', class: 'normal' }),
      claim({ challengerStableId: 'stable-y', class: 'tournament-victor' }),
    ];
    const out = resolveChallengeClaims({ claims, ...contestedWorld() } as never);
    expect(out.bookings[0]!.fulfillerId).toBe(wid('cy'));

    const claims2 = [
      claim({ challengerStableId: 'stable-y', class: 'tournament-victor' }),
      claim({ challengerStableId: 'stable-x', class: 'bloodfeud' }),
    ];
    const out2 = resolveChallengeClaims({ claims: claims2, ...contestedWorld() } as never);
    expect(out2.bookings[0]!.fulfillerId).toBe(wid('cx'));
  });

  it('same-class competition is deterministic across claim-array order', () => {
    const a = claim({ challengerStableId: 'stable-a' });
    const b = claim({ challengerStableId: 'stable-b' });
    const w = contestedWorld();
    w.warriors.push({ id: wid('ca'), stableId: 'stable-a', score: 100, bookable: true });
    w.warriors.push({ id: wid('cb'), stableId: 'stable-b', score: 100, bookable: true });
    const out1 = resolveChallengeClaims({ claims: [a, b], ...w } as never);
    const out2 = resolveChallengeClaims({ claims: [b, a], ...w } as never);
    expect(out1.bookings[0]?.fulfillerId).toBe(out2.bookings[0]?.fulfillerId);
  });
});

describe('resolveChallengeClaims — resource consumption', () => {
  it('a fulfiller consumed by one booking cannot fulfill a second claim', () => {
    const w = world([
      { id: 'target1', stableId: 'stable-t', score: 100 },
      { id: 'target2', stableId: 'stable-t2', score: 100 },
      { id: 'cx', stableId: 'stable-x', score: 100 },
    ]);
    const claims = [
      claim({ targetId: wid('target1') }),
      claim({ targetId: wid('target2') }),
    ];
    const out = resolveChallengeClaims({ claims, ...w } as never);
    // one stablemate, two targets — only one booking happens
    expect(out.bookings).toHaveLength(1);
    expect(out.lapsed.length + out.bookings.length).toBe(2);
  });
});
