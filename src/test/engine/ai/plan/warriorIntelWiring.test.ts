/**
 * Warrior-intel production wiring — the 3.3-VERIFY probes (RED 2026-12-01).
 *
 * The strategicLayer counters pinned in warriorIntelCounters.test.ts only
 * fire in production if the opponent WARRIOR id reaches the plan pipeline.
 * Static audit found every production seam drops it:
 *
 *  - `rivalFightPlan`'s `opponentId` opt is documented as the OWNER-namespace
 *    grudge fallback, yet gets forwarded into `aiPlanForWarrior.opponentId`
 *    — the warrior-intel key. Two namespaces, one slot: intel never hits.
 *  - `getNPCPlan` (bout resolution) names its param `opponentOwnerId` and
 *    the runBoutSimulation call sites pass `undefined` for it regardless.
 *  - `getAIPlan` (tournament) never passes any opponent identity.
 *  - `agentPlanForWarrior` (plan persistence) passes nothing either — even
 *    though `persistNPCPlans` resolves the full opponent warrior object.
 *
 * These specs drive the PRODUCTION seams (not the strategicLayer seam the
 * unit tests inject at) — written against the intended post-fix signatures;
 * vitest strips types so the excess-arg calls run and fail behaviorally RED.
 */
import { describe, it, expect } from 'vitest';
import { persistNPCPlans } from '@/engine/ai/plan/agentPlan';
import { getNPCPlan } from '@/engine/bout/services/boutResolution';
import { getAIPlan } from '@/engine/matchmaking/tournamentSelection/utils';
import { makeGameState, makeRival, makeWarrior, makeSignedOffer } from '@/test/_fixtures/factories';
import type { Warrior } from '@/types/warrior.types';
import type { RivalStableData } from '@/types/state.types';

/** Dossier on the opponent's stable carrying HEAVY+ST intel on `oppW`. */
function rivalWithIntel(
  npcW: Warrior,
  oppStableId: string,
  oppW: Warrior,
  withIntel: boolean
): RivalStableData {
  return makeRival({
    roster: [npcW],
    agentMemory: {
      lastTreasury: 100,
      burnRate: 0,
      metaAwareness: {},
      knownRivals: [],
      opponentDossiers: {
        [oppStableId]: {
          lastSeenWeek: 1,
          knownStyles: [],
          estimatedThreat: 0.5,
          recordVs: { w: 0, l: 0, k: 0 },
          ...(withIntel
            ? {
                warriorIntel: {
                  [oppW.id as string]: {
                    style: oppW.style,
                    topAttrs: ['ST', 'CN'],
                    encumbranceTier: 'HEAVY',
                    lastSeenWeek: 1,
                  },
                },
              }
            : {}),
        },
      },
    } as never,
  });
}

function seamFixture(withIntel: boolean) {
  const npcW = makeWarrior({ fame: 80 });
  const oppW = makeWarrior({ fame: 60 });
  const oppRival = makeRival({ roster: [oppW] });
  const rival = rivalWithIntel(npcW, oppRival.id as string, oppW, withIntel);
  const state = makeGameState({ rivals: [rival, oppRival] });
  return { npcW, oppW, rival, oppRival, state };
}

describe('warrior-intel production wiring (3.3-VERIFY)', () => {
  it('persistence seam: persistNPCPlans bakes intel counters into the committed plan', () => {
    const treatment = seamFixture(true);
    const control = seamFixture(false);

    const offerT = makeSignedOffer(
      treatment.rival.id as string,
      treatment.npcW.id as string,
      treatment.oppW.id as string
    );
    const offerC = makeSignedOffer(
      control.rival.id as string,
      control.npcW.id as string,
      control.oppW.id as string
    );

    const updatedT = persistNPCPlans(
      [treatment.rival, treatment.oppRival],
      [offerT],
      treatment.state
    );
    const updatedC = persistNPCPlans([control.rival, control.oppRival], [offerC], control.state);
    const planT = updatedT.find((r) => r.id === treatment.rival.id)!.roster[0]!.plan;
    const planC = updatedC.find((r) => r.id === control.rival.id)!.roster[0]!.plan;

    expect(planT).toBeDefined();
    expect(planC).toBeDefined();
    // HEAVY armor invites outlast posture AND visible ST dominance commands
    // defensive respect — the intel'd plan must sit above the blind control.
    expect(planT!.AL).toBeGreaterThan(planC!.AL ?? 0);
  });

  it('bout-resolution seam: getNPCPlan recompute applies intel when the warrior id is passed', () => {
    const treatment = seamFixture(true);
    const control = seamFixture(false);

    // Production NPC warriors carry stableId — use the stamped roster copies
    // (makeRival stamps copies; the makeWarrior template stays unstamped).
    const planT = getNPCPlan({
      state: treatment.state,
      w: treatment.rival.roster[0]!,
      opponentStyle: treatment.oppW.style,
      opponentStableId: treatment.oppRival.id as string,
      opponentWarriorId: treatment.oppW.id as string,
    });
    const planC = getNPCPlan({
      state: control.state,
      w: control.rival.roster[0]!,
      opponentStyle: control.oppW.style,
      opponentStableId: control.oppRival.id as string,
      opponentWarriorId: control.oppW.id as string,
    });
    expect(planT.AL).toBeGreaterThan(planC.AL ?? 0);
  });

  it('tournament seam: getAIPlan applies intel when the warrior id is passed', () => {
    const treatment = seamFixture(true);
    const control = seamFixture(false);

    const planT = getAIPlan(
      treatment.state,
      treatment.rival.roster[0]!,
      treatment.oppW.style,
      treatment.oppRival.id as string,
      treatment.oppW.id as string
    );
    const planC = getAIPlan(
      control.state,
      control.rival.roster[0]!,
      control.oppW.style,
      control.oppRival.id as string,
      control.oppW.id as string
    );
    expect(planT.AL).toBeGreaterThan(planC.AL ?? 0);
  });

  it('namespace guard: the owner-namespace grudge key alone must never key intel', () => {
    // Regression guard for the collision itself: if a caller passes ONLY the
    // owner-id grudge fallback (the pre-fix meaning of `opponentId`), intel
    // keyed by warrior id must not fire — the namespaces stay separate.
    const treatment = seamFixture(true);
    const plan = getNPCPlan({
      state: treatment.state,
      w: treatment.rival.roster[0]!,
      opponentStyle: treatment.oppW.style,
      opponentOwnerId: treatment.oppRival.owner.id as string, // grudge slot — not a warrior id
      opponentStableId: treatment.oppRival.id as string,
      // no warrior id passed
    });
    const control = seamFixture(false);
    const planC = getNPCPlan({
      state: control.state,
      w: control.rival.roster[0]!,
      opponentStyle: control.oppW.style,
      opponentOwnerId: control.oppRival.owner.id as string,
      opponentStableId: control.oppRival.id as string,
    });
    expect(plan.AL).toBe(planC.AL);
  });
});
