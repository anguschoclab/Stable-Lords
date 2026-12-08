// @vitest-environment node
/**
 * Vendetta targeting provenance (Phase 4.0c).
 *
 * The defect: vendettaApplies decides IF the feud triggers — grudge-driven or
 * dominance-driven — but the reason never reached resolveVendettaTarget, which
 * always preferred a live grudge, then dossier argmax (whoever beat them
 * most), player last. A dominance-triggered vendetta — the rival answering
 * the PLAYER's dominance — could spend its 6-week campaign hunting a stale
 * rival-on-rival grudge or a dossier nemesis instead of the player.
 *
 * Structural fact pinning the fix: season objectives never produce VENDETTA
 * (CROWN/TREASURY/REBUILD/TOURNAMENT only), so a vendetta with no live grudge
 * could only have been dominance-triggered — the dossier-argmax fallback was
 * never a coherent target. It dies here.
 */
import { describe, it, expect } from 'vitest';
import { resolveVendettaTarget } from '@/engine/ai/intentEngine/skepticism';
import { pickWeeklyIntent } from '@/engine/ai/intentEngine';
import { scriptRng } from '@/test/_fixtures/rngStub';
import { makeAiTestRival, makeAiTestState } from '@/test/_fixtures/aiTestState';
import type { GameState } from '@/types/state.types';

const PLAYER_ID = 'p1'; // makeAiTestState's player id

function stateWithGrudge(grudge: boolean): GameState {
  const state = makeAiTestState();
  if (grudge) {
    state.grudgeMap = new Map([
      [
        'owner-1|owner-2',
        {
          id: 'g1',
          ownerIdA: 'owner-1',
          ownerIdB: 'owner-2',
          intensity: 2,
          reason: 'blood',
          startWeek: 1,
          lastEscalation: 1,
        } as never,
      ],
    ]);
  }
  return state;
}

/** Rival whose dossiers scream that owner-9 is their nemesis — the argmax
 *  the defect-targeting used to chase. The rival owner's id is owner-1. */
function rivalWithNemesisDossier() {
  const rival = makeAiTestRival({ owner: { id: 'owner-1', personality: 'Aggressive' } as never });
  rival.agentMemory = {
    ...rival.agentMemory,
    opponentDossiers: {
      'owner-9': { recordVs: { w: 0, l: 4, k: 2 }, estimatedThreat: 8 } as never,
    },
  } as never;
  return rival;
}

describe('resolveVendettaTarget — provenance threading', () => {
  it('dominance-triggered vendetta targets the player, never the dossier nemesis', () => {
    // THE defect pin: dossiers say owner-9 beat them 0-4 with 2 kills — the
    // legacy argmax — but the trigger was the player's dominance, so the
    // campaign hunts the player.
    const rival = rivalWithNemesisDossier();
    expect(resolveVendettaTarget(rival, stateWithGrudge(false), 'dominance')).toBe(PLAYER_ID);
  });

  it('dominance-triggered vendetta targets the player even with a live grudge', () => {
    // Strict provenance: the grudge roll missed, the dominance roll fired —
    // the rival's attention is on the throne, not the older feud.
    const rival = rivalWithNemesisDossier();
    expect(resolveVendettaTarget(rival, stateWithGrudge(true), 'dominance')).toBe(PLAYER_ID);
  });

  it('grudge-triggered vendetta keeps the grudge target (continuity)', () => {
    const rival = rivalWithNemesisDossier();
    expect(resolveVendettaTarget(rival, stateWithGrudge(true), 'grudge')).toBe('owner-2');
  });

  it('no provenance + no live grudge still targets the player — structural rule', () => {
    // Renewal/continuation edge: the original trigger roll is lost to time,
    // but vendetta sans grudge could only ever have been dominance-driven.
    const rival = rivalWithNemesisDossier();
    expect(resolveVendettaTarget(rival, stateWithGrudge(false))).toBe(PLAYER_ID);
  });

  it('no provenance + live grudge keeps the grudge target', () => {
    const rival = rivalWithNemesisDossier();
    expect(resolveVendettaTarget(rival, stateWithGrudge(true))).toBe('owner-2');
  });
});

describe('pickWeeklyIntent — provenance capture wiring', () => {
  // The 3.3-VERIFY lesson: unit pins at the targeting seam cannot see whether
  // production plumbing delivers the provenance. These pins fire at the
  // picker seam with an injected rng — the only place the roll happens.
  function pickerCtx(grudge: boolean) {
    const rival = rivalWithNemesisDossier();
    const state = stateWithGrudge(grudge);
    return { rival, state };
  }

  it('reports dominance provenance when the dominance roll fires (no grudge)', () => {
    // No grudge → grudge roll skipped; rng 0.01 lands under any non-zero
    // dominance pressure. Score texture comes from the state fallback —
    // an unranked-thin state yields zero pressure, so this fixture needs a
    // genuinely dominant world: ranked #1 player with wins.
    const { rival, state } = pickerCtx(false);
    // Genuine dominance texture (composite = rank*0.5 + fame*0.3 + form*0.2):
    // #1 of 10, rich stable vs a modest rival field, recent wins.
    const entries: Record<string, unknown> = {
      w1: { overallRank: 1, classRank: 1, compositeScore: 100 },
    };
    for (let i = 2; i <= 10; i++)
      entries[`d${i}`] = { overallRank: i, classRank: i, compositeScore: 100 - i };
    state.realmRankings = entries as never;
    state.roster = [{ id: 'w1', status: 'Active' }] as never;
    state.rivals = [
      { id: 'rF0', fame: 100, roster: [], owner: { id: 'o0' } },
      { id: 'rF1', fame: 100, roster: [], owner: { id: 'o1' } },
    ] as never;
    state.arenaHistory = [4, 3, 2].map((week) => ({
      id: `pf_${week}`,
      week,
      absoluteWeek: week,
      warriorIdA: 'w1',
      warriorIdD: 'rw-x',
      stableIdA: 'p1',
      stableIdD: 'rF0',
      winner: 'A',
      by: 'KO',
    })) as never;
    state.fame = 400;
    const probe: { vendettaProvenance?: string } = {};
    const intent = pickWeeklyIntent(rival, state, {
      seed: 1,
      rng: scriptRng(0.01) as never,
      probe: probe as never,
    });
    expect(intent).toBe('VENDETTA');
    expect(probe.vendettaProvenance).toBe('dominance');
  });

  it('reports grudge provenance when the grudge roll fires first', () => {
    const { rival, state } = pickerCtx(true);
    const probe: { vendettaProvenance?: string } = {};
    const intent = pickWeeklyIntent(rival, state, {
      seed: 1,
      rng: scriptRng(0.01) as never,
      probe: probe as never,
    });
    expect(intent).toBe('VENDETTA');
    expect(probe.vendettaProvenance).toBe('grudge');
  });

  it('leaves the probe untouched when no vendetta fires', () => {
    const { rival, state } = pickerCtx(false);
    const probe: { vendettaProvenance?: string } = {};
    pickWeeklyIntent(rival, state, {
      seed: 1,
      rng: scriptRng(0.99) as never,
      probe: probe as never,
    });
    expect(probe.vendettaProvenance).toBeUndefined();
  });
});
