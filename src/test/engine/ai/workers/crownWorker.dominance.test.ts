/**
 * Dominant-player pressure.
 * When the player stable dominates the realm rankings, rival crown campaigns
 * preferentially target the thrones the PLAYER holds — dethroning the top
 * stable is worth more than taking an easier rival crown.
 */
// @vitest-environment node
import { describe, it, expect, beforeEach } from 'vitest';
import { assessCrownOpportunity } from '@/engine/ai/workers/crownWorker';
import { dethroneBonus } from '@/engine/ai/workers/crownWorker';
import { makeRival, makeWarrior, makeGameState, resetFixtureIds } from '@/test/_fixtures/factories';
import { makeVenueWarrior, makeArenaTitle } from '@/test/_fixtures/arenaTitle';
import { dominantRankings } from '@/test/_fixtures/competitionWorker';
import type { ArenaTitle, GameState } from '@/types/state.types';
import type { WarriorId } from '@/types/shared.types';

beforeEach(() => resetFixtureIds());

function venueWarrior(id: string, arenaId: string, wins: number, losses: number) {
  return makeVenueWarrior(id, { wins, losses, arenaId });
}

function titleAt(championId: string): ArenaTitle {
  return makeArenaTitle(championId, { defenses: 2 });
}

/**
 * The contender is a modest climber at the player's arena (worse venue record
 * than the player champion → 'crown climb') but clearly outclasses the rival
 * champion at arena_b → 'winnable throne'. Neutral threat must pick arena_b;
 * only the dethrone bonus can flip the campaign to arena_a.
 */
function climber() {
  return makeWarrior({
    id: 'climber' as WarriorId,
    career: {
      wins: 6,
      losses: 5,
      kills: 0,
      byArena: {
        arena_a: { wins: 3, losses: 3, kills: 0 },
        arena_b: { wins: 3, losses: 1, kills: 0 },
      },
    },
  });
}

describe('dominant-player crown pressure', () => {
  const playerChamp = venueWarrior('player-champ', 'arena_a', 8, 2);
  const rivalChamp = venueWarrior('rival-champ', 'arena_b', 5, 10);

  function world(over: Partial<GameState> = {}): GameState {
    const championing = makeRival({ roster: [rivalChamp] });
    return makeGameState({
      week: 5,
      absoluteWeek: 5,
      roster: [playerChamp],
      rivals: [championing],
      arenaChampions: {
        arena_a: titleAt('player-champ'),
        arena_b: titleAt('rival-champ'),
      },
      ...over,
    });
  }

  it('prefers the player-held throne when the player is dominant', () => {
    const rival = makeRival({ roster: [climber()], treasury: 2000 });
    const championing = makeRival({ roster: [rivalChamp] });
    // MIGRATED 2026-12-01 (Phase 4): genuine dominance under the continuous
    // score composes rank + fame share + recent form — enrich all three axes.
    const winFight = (week: number) =>
      ({
        id: `pf_${week}`,
        week,
        absoluteWeek: week,
        warriorIdA: 'player-champ',
        warriorIdD: 'rw-x',
        stableIdA: 'p1',
        stableIdD: 'rF0',
        winner: 'A',
        by: 'KO',
      }) as never;
    const state = {
      ...world({
        rivals: [rival, championing],
        realmRankings: dominantRankings('player-champ'),
        arenaHistory: [winFight(4), winFight(3), winFight(2)],
      }),
      fame: 400,
    };
    const assessment = assessCrownOpportunity(rival, state);
    expect(assessment?.arenaId).toBe('arena_a');
  });

  it('does not favor the player throne when the player is unranked (neutral threat)', () => {
    const rival = makeRival({ roster: [climber()], treasury: 2000 });
    const championing = makeRival({ roster: [rivalChamp] });
    const state = world({ rivals: [rival, championing], realmRankings: {} });
    const assessment = assessCrownOpportunity(rival, state);
    expect(assessment?.arenaId).toBe('arena_b');
  });
});

describe('dethroneBonus — continuous interpolation (Phase 4.0b)', () => {
  // Legacy: flat tiered bonus (Moderate 1 / Dominant 3) snapped at the band
  // edges. Migrated: 3 * dominancePressure(score) — zero at/below 0.2, exactly
  // 3 at the Dominant threshold 0.6 (legacy continuity), capped there.
  it('is zero at or below score 0.2', () => {
    expect(dethroneBonus(0)).toBe(0);
    expect(dethroneBonus(0.2)).toBe(0);
  });

  it('ramps linearly through the Moderate band', () => {
    // score 0.4 → pressure (0.4-0.2)/0.4 = 0.5 → bonus 1.5 — the flat legacy
    // Moderate tier (1) never saw fractions; interpolation is the migration.
    expect(dethroneBonus(0.4)).toBeCloseTo(1.5, 10);
    expect(dethroneBonus(0.3)).toBeCloseTo(0.75, 10);
  });

  it('saturates at exactly the legacy Dominant bonus from score 0.6 up', () => {
    expect(dethroneBonus(0.6)).toBeCloseTo(3, 10);
    expect(dethroneBonus(1.0)).toBeCloseTo(3, 10);
  });

  it('is monotone non-decreasing across the unit interval', () => {
    let prev = -Infinity;
    for (let x = 0; x <= 1.0001; x += 0.05) {
      const v = dethroneBonus(x);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
  });
});
