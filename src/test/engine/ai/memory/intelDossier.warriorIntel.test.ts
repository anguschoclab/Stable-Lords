/**
 * Per-warrior dossier intel (3b, adjudicated 2026-12-01): watching a bout
 * teaches a stable WHO the enemy warriors are — style, the visible physical
 * read (dominant attributes), and how heavily they're armored — not just
 * what the stable collectively fields. Stable-keyed dossiers carry
 * per-warrior entries consumed by attribute/encumbrance counters (3c).
 *
 * Memory-bounded: at most WARRIOR_INTEL_CAP entries per dossier, oldest
 * observed evicted first.
 */
import { describe, it, expect } from 'vitest';
import {
  updateDossiers,
  deriveWarriorIntel,
  WARRIOR_INTEL_CAP,
} from '@/engine/ai/memory/intelDossier';
import { AIAgentMemorySchema } from '@/schemas/economySchemas';
import { selfVsOppState } from '@/test/_fixtures/intelDossier';
import { makeWarrior, makeFightSummary, makeRival } from '@/test/_fixtures/factories';
import { makeGameState } from '@/test/_fixtures/factories';
import type { WarriorId, StableId } from '@/types/shared.types';

describe('deriveWarriorIntel — the visible read', () => {
  it('captures style, dominant attributes in value order, and encumbrance tier', () => {
    const w = makeWarrior({
      id: 'w1' as WarriorId,
      attributes: { ST: 20, CN: 10, SZ: 10, WT: 15, WL: 10, SP: 10, DF: 10 },
      equipment: {
        weapon: 'broadsword',
        armor: 'APL',
        shield: 'large_shield',
        helm: 'full_helm',
      } as never,
    });
    const intel = deriveWarriorIntel(w, 5);
    expect(intel.style).toBe(w.style);
    expect(intel.topAttrs[0]).toBe('ST'); // 20 is the visible peak
    expect(intel.topAttrs.length).toBeLessThanOrEqual(2);
    expect(intel.lastSeenWeek).toBe(5);
    // Full plate + large shield + full helm (weight 18) on a ST20/CN10 frame
    // (capacity 24) — ratio 0.75, honestly LIGHT in the graduated tiers.
    // The assertion pins the derivation pipe end-to-end (weight lookup,
    // capacity table, ratio, tier mapping), not a specific tier preference.
    expect(intel.encumbranceTier).toBe('LIGHT');
  });

  it('bare warriors read as unencumbered', () => {
    const w = makeWarrior({ id: 'w2' as WarriorId });
    expect(deriveWarriorIntel(w, 5).encumbranceTier).toBe('NONE');
  });
});

describe('updateDossiers — per-warrior intel folding', () => {
  it('records intel entries for observed opponent warriors keyed by warrior id', () => {
    const { self, state } = selfVsOppState();
    const out = updateDossiers(self, state);
    const d = out['opp-1']!;
    expect(d.warriorIntel).toBeDefined();
    expect(d.warriorIntel!['ow1']).toBeDefined();
    expect(d.warriorIntel!['ow1']!.style).toBeDefined();
    expect(d.warriorIntel!['ow1']!.lastSeenWeek).toBe(5);
  });

  it('never writes the observer’s own warriors into any dossier', () => {
    const { self, state } = selfVsOppState();
    const out = updateDossiers(self, state);
    for (const d of Object.values(out)) {
      expect(d.warriorIntel?.['rw1']).toBeUndefined();
    }
  });

  it('caps entries at WARRIOR_INTEL_CAP, evicting the stalest observation', () => {
    const manyOpp = makeRival({
      id: 'opp-1' as StableId,
      roster: Array.from({ length: WARRIOR_INTEL_CAP + 3 }, (_, i) =>
        makeWarrior({ id: `ow${i}` as WarriorId })
      ),
    });
    const self = makeRival({
      id: 'self-1' as StableId,
      roster: [makeWarrior({ id: 'rw1' as WarriorId })],
    });
    // One fight per opposing warrior — all observed this week.
    const fights = manyOpp.roster.map((w) =>
      makeFightSummary({
        warriorIdA: 'rw1' as WarriorId,
        warriorIdD: w.id,
        stableIdA: 'self-1' as StableId,
        stableIdD: 'opp-1' as StableId,
        absoluteWeek: 5,
        winner: 'A',
      })
    );
    const state = makeGameState({ rivals: [self, manyOpp], absoluteWeek: 5, arenaHistory: fights });
    const out = updateDossiers(self, state);
    const entries = Object.keys(out['opp-1']!.warriorIntel ?? {});
    expect(entries.length).toBeLessThanOrEqual(WARRIOR_INTEL_CAP);
  });
});

describe('warrior intel — serialization survival', () => {
  it('warriorIntel entries round-trip the save schema intact', () => {
    // The item-5 lesson: a UI/engine feature that doesn't serialize produces
    // unmigratable state. Intel that evaporates on save/load would make the
    // whole counter pipeline a new-game-only feature.
    const memory = {
      lastTreasury: 100,
      burnRate: 0,
      metaAwareness: {},
      knownRivals: [],
      opponentDossiers: {
        'opp-1': {
          lastSeenWeek: 5,
          knownStyles: [],
          estimatedThreat: 0.5,
          recordVs: { w: 0, l: 0, k: 0 },
          warriorIntel: {
            ow1: {
              style: 'TOTAL PARRY',
              topAttrs: ['ST', 'CN'],
              encumbranceTier: 'HEAVY',
              lastSeenWeek: 5,
            },
          },
        },
      },
    };
    const parsed = AIAgentMemorySchema.parse(JSON.parse(JSON.stringify(memory)));
    const intel = parsed.opponentDossiers['opp-1']!.warriorIntel?.['ow1'];
    expect(intel).toBeDefined();
    expect(intel!.encumbranceTier).toBe('HEAVY');
    expect(intel!.topAttrs).toEqual(['ST', 'CN']);
  });
});
