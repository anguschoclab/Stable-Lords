// @vitest-environment jsdom
/**
 * Item 10 (b) — twilight warning: exit UX for the retirement window.
 *
 * The probabilistic retirement window (ages 26–32) is, by design, uncertain
 * — but uncertainty without warning reads as theft when a cornerstone
 * warrior vanishes overnight. Canon exit UX: the player should KNOW a
 * warrior has entered the twilight of their career, so the eventual exit
 * lands as the end of a story, not a rug-pull.
 *
 * The warning fires exactly once per warrior: at the age-tick where the
 * warrior crosses into FORCED_RETIREMENT_MIN — never before, never after
 * (a warrior already in the window does not re-warn annually; warriors
 * generated past the window edge are a documented no-warn edge case).
 */
import { describe, it, expect } from 'vitest';
import { computeAgingImpact } from '@/engine/aging';
import { WARRIOR_AGING } from '@/constants/aging/aging';
import { WEEKS_PER_YEAR } from '@/constants/core/core';
import { SeededRNG } from '@/utils/random';
import {
  makeGameState as fixtureGameState,
  makeComputedWarrior as fixtureComputedWarrior,
} from '@/test/_fixtures/factories';
import {
  FightingStyle,
  type Warrior,
  type Attributes,
  type WarriorId,
  type GameState,
} from '@/types/game';

const makeWarrior = (id: string, age: number, attrs: Partial<Attributes> = {}): Warrior =>
  fixtureComputedWarrior(attrs, FightingStyle.StrikingAttack, {
    id: id as WarriorId,
    name: `Warrior ${id}`,
    fame: 0,
    age,
  });

const makeState = (week: number, roster: Warrior[]): GameState =>
  fixtureGameState({
    player: { id: 'p1', name: 'Player', stableName: 'Stable', fame: 0, renown: 0, titles: 0 },
    treasury: 0,
    week,
    roster,
    rivals: [],
    recruitPool: [],
  } as never);

const MIN = WARRIOR_AGING.FORCED_RETIREMENT_MIN;
const TICK = WEEKS_PER_YEAR * 2; // an exact age-tick week

function agingReportItems(state: GameState): string[] {
  const impact = computeAgingImpact(state, new SeededRNG(42));
  return (impact.newsletterItems ?? []).flatMap((n) => n.items);
}

describe('twilight warning (item 10)', () => {
  it('warns when a warrior crosses into the retirement window', () => {
    const items = agingReportItems(makeState(TICK, [makeWarrior('vet', MIN - 1)]));
    expect(items.some((s) => /twilight|retire|hang up/i.test(s) && s.includes('Warrior vet'))).toBe(
      true
    );
  });

  it('does not warn before the window', () => {
    const items = agingReportItems(makeState(TICK, [makeWarrior('young', MIN - 2)]));
    expect(items.some((s) => s.includes('Warrior young') && /twilight|retire/i.test(s))).toBe(
      false
    );
  });

  it('does not warn on a non-tick week', () => {
    const items = agingReportItems(makeState(TICK + 1, [makeWarrior('vet', MIN - 1)]));
    expect(items.some((s) => s.includes('Warrior vet') && /twilight/i.test(s))).toBe(false);
  });

  it('fires once per lifetime — a warrior already inside the window is not re-warned', () => {
    // Age MIN at the tick means the crossing happened a year ago — no fresh warning.
    const items = agingReportItems(makeState(TICK, [makeWarrior('oldvet', MIN)]));
    expect(items.some((s) => s.includes('Warrior oldvet') && /twilight/i.test(s))).toBe(false);
  });
});
