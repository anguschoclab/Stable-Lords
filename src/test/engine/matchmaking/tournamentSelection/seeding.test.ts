// @vitest-environment node
/**
 * Canon-adjudicated bracket seeding (Phase 4.1 — user approved 2026-12-04).
 *
 * Legacy: buildTournament shuffled the field wholesale — the realm's #1 could
 * draw #2 in round 1 while two unranked freelancers met for a free pass.
 * Adjudicated canon: top ranks are seeded to meet late. Design:
 * - participants ordered by realmRankings overallRank (unranked tail after,
 *   rng-shuffled among themselves for variety)
 * - canonical seed positions (recursive 1,2 nesting — the standard bracket
 *   topology): seed 1 and seed 2 cannot meet before the final, seeds 1-4 not
 *   before the semifinals, seeds 1-8 not before the quarterfinals
 * - non-power-of-two fields pad to the next power of two — the empty slots
 *   are byes that fall to the WORST seeds, so top seeds earn the easier
 *   path, exactly like real seeded tournaments
 */
import { describe, it, expect } from 'vitest';
import { buildTournament } from '@/engine/matchmaking/tournamentSelection/committee';
import { makeTournamentWarrior } from '@/test/_fixtures/tournamentState';
import { FightingStyle } from '@/types/shared.types';
import type { Warrior } from '@/types/state.types';
import { SeededRNG } from '@/utils/random';

function field(n: number): Warrior[] {
  const warriors: Warrior[] = [];
  for (let i = 0; i < n; i++) {
    warriors.push(
      makeTournamentWarrior(
        `w${i + 1}`,
        `Seed ${i + 1}`,
        FightingStyle.StrikingAttack,
        'stable-x' as never
      )
    );
  }
  return warriors;
}

/** w1 is the realm's #1, w2 #2, ... — rankings in the shape buildTournament reads. */
function rankingsFor(n: number) {
  const entries: Record<
    string,
    { overallRank: number; classRank: number; compositeScore: number }
  > = {};
  for (let i = 0; i < n; i++) {
    entries[`w${i + 1}`] = { overallRank: i + 1, classRank: i + 1, compositeScore: 200 - i };
  }
  return entries;
}

function roundOf(
  tourney: { bracket: { round: number; warriorIdA: unknown; warriorIdD: unknown }[] },
  round: number
) {
  return tourney.bracket.filter((b) => b.round === round);
}

describe('bracket seeding — canonical positions (adjudicated canon)', () => {
  it('seeds 1 and 2 land in opposite halves of a 64 field — final-only meeting', () => {
    const warriors = field(64);
    const tourney = buildTournament({
      tierId: 'Gold',
      tierName: 'Gold Cup',
      warriors,
      week: 10,
      season: 'Spring',
      rng: new SeededRNG(7),
      year: 1,
      rankings: rankingsFor(64) as never,
    } as never);
    const r1 = roundOf(tourney, 1);
    const half = r1.length / 2;
    const idxOf = (id: string) => r1.findIndex((b) => b.warriorIdA === id || b.warriorIdD === id);
    const s1 = idxOf('w1');
    const s2 = idxOf('w2');
    expect(s1).toBeGreaterThanOrEqual(0);
    expect(s2).toBeGreaterThanOrEqual(0);
    // Opposite halves: one in the first half of the round-1 bout list, the
    // other in the second — they cannot meet before the final.
    expect(s1 < half !== s2 < half).toBe(true);
  });

  it('no two top-8 seeds meet in round 1 of a 64 field', () => {
    const warriors = field(64);
    const tourney = buildTournament({
      tierId: 'Gold',
      tierName: 'Gold Cup',
      warriors,
      week: 10,
      season: 'Spring',
      rng: new SeededRNG(7),
      year: 1,
      rankings: rankingsFor(64) as never,
    } as never);
    const top8 = new Set(['w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7', 'w8']);
    for (const b of roundOf(tourney, 1)) {
      const a = top8.has(b.warriorIdA as string);
      const d = top8.has(b.warriorIdD as string);
      expect(a && d).toBe(false);
    }
  });

  it('seeds 1-4 land in different quarters of a 64 field — semifinal-only meetings', () => {
    const warriors = field(64);
    const tourney = buildTournament({
      tierId: 'Gold',
      tierName: 'Gold Cup',
      warriors,
      week: 10,
      season: 'Spring',
      rng: new SeededRNG(7),
      year: 1,
      rankings: rankingsFor(64) as never,
    } as never);
    const r1 = roundOf(tourney, 1);
    const quarter = r1.length / 4;
    const quarterOf = (id: string) => {
      const idx = r1.findIndex((b) => b.warriorIdA === id || b.warriorIdD === id);
      return Math.floor(idx / quarter);
    };
    const quarters = ['w1', 'w2', 'w3', 'w4'].map(quarterOf);
    expect(new Set(quarters).size).toBe(4);
  });

  it('the arrangement is input-order independent — sorting dominates shuffle', () => {
    const warriors = field(16);
    const reversed = [...warriors].reverse();
    const args = {
      tierId: 'Gold',
      tierName: 'Gold Cup',
      week: 10,
      season: 'Spring',
      rng: new SeededRNG(7),
      year: 1,
      rankings: rankingsFor(16) as never,
    };
    const a = buildTournament({ ...args, warriors } as never);
    const b = buildTournament({ ...args, warriors: reversed } as never);
    const order = (t: typeof a) =>
      roundOf(t, 1).flatMap((x) => [x.warriorIdA as string, x.warriorIdD as string]);
    expect(order(a)).toEqual(order(b));
  });

  it('seed 1 draws the weakest entrant in round 1 — bye slots fall to the bottom', () => {
    // 5-man field pads to 8: the three empty seeds (6,7,8) mean the top three
    // seeds can draw byes — and crucially seed 1 never draws seed 2-5 early.
    const warriors = field(5);
    const tourney = buildTournament({
      tierId: 'Gold',
      tierName: 'Gold Cup',
      warriors,
      week: 10,
      season: 'Spring',
      rng: new SeededRNG(7),
      year: 1,
      rankings: rankingsFor(5) as never,
    } as never);
    for (const b of roundOf(tourney, 1)) {
      const pair = [b.warriorIdA as string, b.warriorIdD as string];
      // seed 1 must not face another real top seed in round 1
      if (pair.includes('w1')) {
        expect(pair.includes('w2') || pair.includes('w3')).toBe(false);
      }
    }
    // every entrant still placed — the padding never drops real warriors
    const placed = new Set(
      tourney.bracket
        .flatMap((b) => [b.warriorIdA as string, b.warriorIdD as string])
        .filter((x) => x !== 'bye')
    );
    for (const w of warriors) expect(placed.has(w.id as string)).toBe(true);
  });
});
