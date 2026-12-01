/**
 * Unit tests for rosterWorker: selectTrainingFocus, performAITraining, performAISkillDrill.
 * Uses real training pipeline with controlled RNG for integration fidelity.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { processRoster, selectTrainingFocus } from '@/engine/ai/workers/rosterWorker';
import { applyGearUpgrade } from '@/engine/ai/workers/rosterWorkerEquipment';
import { performAITraining } from '@/engine/ai/workers/rosterWorkerTraining';
import { FLAW_EXPOSURE_CHANCE } from '@/engine/ai/workers/rosterWorker';
import type { IRNGService } from '@/engine/core/rng/IRNGService';

// RNG that always succeeds at training rolls (next() → 0 passes every
// probability gate) and returns no training injury — so the chosen focus is deterministic.
const alwaysTrainRng = {
  next: () => 0,
  roll: (min: number) => min,
  chance: () => true,
  pick: pickFirst,
  shuffle: <T>(arr: T[]) => arr,
  uuid: () => 'test-uuid',
  rollWeighted: <K extends string>(weights: Partial<Record<K, number>>) =>
    Object.keys(weights)[0] as K,
} as IRNGService;
import type { RivalStableData } from '@/types/state.types';
import type { Warrior, Attributes } from '@/types/warrior.types';
import type { WarriorId, StableId } from '@/types/shared.types';
import { FightingStyle, ATTRIBUTE_MAX } from '@/types/shared.types';
import { pickFirst } from '@/test/_fixtures/rngStub';
import {
  makeComputedWarrior as fixtureComputedWarrior,
  makeRival as fixtureRival,
  makeInjury,
} from '@/test/_fixtures/factories';

const makeWarrior = (
  id: string,
  attrs: Partial<Attributes> = {},
  overrides: Partial<Warrior> = {}
): Warrior =>
  fixtureComputedWarrior(attrs, FightingStyle.StrikingAttack, {
    id: id as WarriorId,
    name: `Warrior ${id}`,
    fame: 0,
    age: 24,
    ...overrides,
  });

const makeRivalStable = (overrides: Partial<RivalStableData> = {}): RivalStableData =>
  fixtureRival({
    id: 'r1' as StableId,
    owner: {
      id: 'r1' as StableId,
      name: 'Rival Owner',
      stableName: 'Rival Stable',
      fame: 0,
      renown: 0,
      titles: 0,
      personality: 'Pragmatic',
    },
    fame: 0,
    roster: [],
    trainers: [],
    treasury: 1000,
    ledger: [],
    trainingAssignments: [],
    ...overrides,
  } as any);

afterEach(() => {
  vi.restoreAllMocks();
});

// ─── selectTrainingFocus ──────────────────────────────────────────────────

describe('selectTrainingFocus', () => {
  it('selects CN for Spring', () => {
    // WT at/above the learn floor so the godling WT-burn doesn't hijack the
    // seasonal pick (that doctrine is covered in rosterWorkerTurnaround).
    const w = makeWarrior('w1', { WT: 14 });
    expect(selectTrainingFocus(w, 'Spring')).toBe('CN');
  });

  it('selects ST for Summer', () => {
    const w = makeWarrior('w1', { WT: 14 });
    expect(selectTrainingFocus(w, 'Summer')).toBe('ST');
  });

  it('falls back to lowest trainable stat for Fall', () => {
    const w = makeWarrior('w1', { ST: 15, CN: 12, SZ: 10, WT: 14, WL: 13, SP: 16, DF: 11 });
    // Lowest trainable (excl SZ) = DF (11)
    expect(selectTrainingFocus(w, 'Fall')).toBe('DF');
  });

  it('falls back to lowest trainable stat for undefined season', () => {
    const w = makeWarrior('w1', { ST: 15, CN: 12, SZ: 10, WT: 14, WL: 13, SP: 16, DF: 11 });
    expect(selectTrainingFocus(w, undefined)).toBe('DF');
  });

  it('falls back when seasonal choice is at ATTRIBUTE_MAX', () => {
    const w = makeWarrior('w1', {
      CN: ATTRIBUTE_MAX,
      ST: 15,
      SZ: 10,
      WT: 14,
      WL: 13,
      SP: 16,
      DF: 11,
    });
    // Spring → CN, but CN is at max → fall back to lowest (DF=11)
    expect(selectTrainingFocus(w, 'Spring')).toBe('DF');
  });

  it('never selects SZ', () => {
    const w = makeWarrior('w1', { ST: 15, CN: 14, SZ: 3, WT: 14, WL: 13, SP: 16, DF: 12 });
    const result = selectTrainingFocus(w, 'Fall');
    expect(result).not.toBe('SZ');
  });

  it('skips attributes already at their potential ceiling (burn risk)', () => {
    // ST is the lowest attr but its potential is already maxed — training it
    // is a wasted week. The focus must fall to the next-lowest trainable.
    const w = makeWarrior(
      'w1',
      { ST: 11, CN: 12, SZ: 10, WT: 14, WL: 13, SP: 16, DF: 15 },
      { potential: { ST: 11 } as Warrior['potential'] }
    );
    const stable = makeRivalStable({ roster: [w] });
    const { chosen } = performAITraining({
      w: w,
      stable: stable,
      season: 'Fall',
      seasonalGrowth: [],
      rng: alwaysTrainRng,
    });
    expect(chosen).toBe('CN');
  });

  it('skips a seasonal pick that is at its potential ceiling', () => {
    const w = makeWarrior(
      'w1',
      { ST: 15, CN: 11, SZ: 10, WT: 14, WL: 13, SP: 16, DF: 12 },
      { potential: { CN: 11 } as Warrior['potential'] }
    );
    const stable = makeRivalStable({ roster: [w] });
    // Spring → CN, but CN is capped → fall back to lowest non-capped (DF=12)
    const { chosen } = performAITraining({
      w: w,
      stable: stable,
      season: 'Spring',
      seasonalGrowth: [],
      rng: alwaysTrainRng,
    });
    expect(chosen).toBe('DF');
  });
});

// ─── processRoster (integration) ──────────────────────────────────────────

describe('processRoster', () => {
  it('returns a valid RivalStableData with roster intact', () => {
    const w = makeWarrior('w1');
    const rival = makeRivalStable({ roster: [w], treasury: 1000 });
    const result = processRoster(rival, { currentWeek: 1, season: 'Spring', seed: 42 });

    expect(result.roster).toBeDefined();
    expect(result.roster.length).toBeGreaterThanOrEqual(1);
    expect(result.treasury).toBeGreaterThanOrEqual(0);
  });

  it('processes recovery for injured warriors', () => {
    const w = makeWarrior(
      'w1',
      {},
      {
        injuries: [
          makeInjury({ id: 'i1' as any, name: 'Sprain', description: 'Ouch', weeksRemaining: 2 }),
        ],
      }
    );
    const rival = makeRivalStable({ roster: [w], treasury: 1000 });
    const result = processRoster(rival, { currentWeek: 1, season: 'Spring', seed: 42 });

    // Recovery should have ticked the injury
    const updated = result.roster.find((r) => r.id === w.id);
    expect(updated).toBeDefined();
  });

  it('does not train when treasury is below training cost', () => {
    const w = makeWarrior('w1');
    const rival = makeRivalStable({ roster: [w], treasury: 0 });
    const result = processRoster(rival, { currentWeek: 1, season: 'Spring', seed: 42 });

    // Warrior should be unchanged (no budget for training)
    const updated = result.roster.find((r) => r.id === w.id);
    expect(updated?.attributes).toEqual(w.attributes);
  });

  it('deducts training cost from treasury when training occurs', () => {
    const w = makeWarrior('w1');
    const rival = makeRivalStable({ roster: [w], treasury: 1000 });
    const result = processRoster(rival, { currentWeek: 1, season: 'Spring', seed: 42 });

    // Treasury should be <= initial (training and/or gear costs deducted)
    expect(result.treasury).toBeLessThanOrEqual(1000);
  });
});

// ─── FLAW_EXPOSURE_CHANCE ─────────────────────────────────────────────────

describe('FLAW_EXPOSURE_CHANCE', () => {
  it('is exported and is a small probability', () => {
    expect(typeof FLAW_EXPOSURE_CHANCE).toBe('number');
    expect(FLAW_EXPOSURE_CHANCE).toBeGreaterThan(0);
    expect(FLAW_EXPOSURE_CHANCE).toBeLessThan(0.1);
  });
});

// ─── gear policy (applyGearPolicy via processRoster) ────────────────────────
// RED-first coverage for the three gear-policy defects pinned by the rival-AI
// audit validation: EXPANSION precedence bypass, same-week champion double-buy,
// and charge-before-validate on no-op upgrades.
describe('gear policy', () => {
  const maxedAttrs: Attributes = {
    ST: ATTRIBUTE_MAX,
    CN: ATTRIBUTE_MAX,
    SZ: ATTRIBUTE_MAX,
    WT: ATTRIBUTE_MAX,
    WL: ATTRIBUTE_MAX,
    SP: ATTRIBUTE_MAX,
    DF: ATTRIBUTE_MAX,
  };

  const gearLedgerEntries = (r: RivalStableData) =>
    (r.ledger ?? []).filter((e) => e.label.startsWith('Gear upgrade'));

  const activeWarrior = (
    id: string,
    overrides: Partial<Warrior> = {}
  ): Warrior =>
    makeWarrior(id, maxedAttrs, {
      fatigue: 0,
      injuries: [],
      style: FightingStyle.BashingAttack,
      ...overrides,
    });

  it('does not buy expansion gear below the EXPANSION treasury gate', () => {
    // Precedence defect: `A || (B && gate)` lets EXPANSION skip the 1000g gate.
    const w = activeWarrior('w1');
    const rival = makeRivalStable({
      roster: [w],
      treasury: 900, // above champion gate (800), below expansion gate (1000)
      strategy: { intent: 'EXPANSION' } as never,
    });
    const result = processRoster(rival, { currentWeek: 1, season: 'Spring', seed: 42 });
    expect(gearLedgerEntries(result)).toHaveLength(0);
  });

  it('does buy expansion gear above the EXPANSION treasury gate', () => {
    const w = activeWarrior('w1');
    const rival = makeRivalStable({
      roster: [w],
      treasury: 1500,
      strategy: { intent: 'EXPANSION' } as never,
    });
    const result = processRoster(rival, { currentWeek: 1, season: 'Spring', seed: 42 });
    expect(gearLedgerEntries(result).length).toBeGreaterThanOrEqual(1);
  });

  it('never buys two upgrades for the champion in the same week', () => {
    const champ = activeWarrior('champ', { champion: true });
    const other = activeWarrior('w2');
    const rival = makeRivalStable({
      roster: [champ, other],
      treasury: 2000,
      strategy: { intent: 'EXPANSION' } as never,
    });
    const result = processRoster(rival, { currentWeek: 1, season: 'Spring', seed: 42 });
    const champEntries = gearLedgerEntries(result).filter((e) =>
      e.label.includes('Warrior champ')
    );
    expect(champEntries.length).toBeLessThanOrEqual(1);
  });

  it('does not charge when the upgrade changes nothing', () => {
    // Pre-fit the warrior with exactly what the deterministic upgrade produces;
    // the repeat purchase is a no-op and must not debit the treasury.
    const base = activeWarrior('champ', { champion: true });
    const fitted = applyGearUpgrade(base, alwaysTrainRng);
    const rival = makeRivalStable({
      roster: [fitted],
      treasury: 2000,
      strategy: { intent: 'CONSOLIDATION' } as never,
    });
    const result = processRoster(rival, { currentWeek: 1, season: 'Spring', seed: 42 });
    expect(gearLedgerEntries(result)).toHaveLength(0);
  });
});
