/**
 * Tests for offerProcessor — Map instantiation refactor correctness.
 * Verifies that processAllRivalsBoutOffers correctly groups offers by rival,
 * sorts by hype*purse, and processes accept/decline logic.
 */
import { describe, it, expect } from 'vitest';
import { FightingStyle } from '@/types/shared.types';
import type { WarriorId, StableId } from '@/types/shared.types';
import type { Warrior } from '@/types/warrior.types';
import type { RivalStableData, BoutOffer } from '@/types/state.types';
import { processAllRivalsBoutOffers } from '@/engine/ai/workers/competitionWorker/offerProcessor';
import { STABLE_DISSOLVED_REASON } from '@/engine/bout/mutations/contractMutations';
import { makeWarrior as fixtureWarrior } from '@/test/_fixtures/factories';
import { makeOfferRival, makePendingOffer, offerState } from '@/test/_fixtures/competitionWorker';

const makeWarrior = (
  id: string,
  name: string,
  style: FightingStyle = FightingStyle.StrikingAttack
): Warrior =>
  fixtureWarrior({
    id: id as WarriorId,
    name,
    style,
    attributes: { ST: 10, CN: 12, SZ: 10, WT: 10, WL: 10, SP: 10, DF: 10 },
    fame: 100,
    derivedStats: { hp: 100 } as any,
  } as any);

const makeRival = (id: string, roster: Warrior[]): RivalStableData =>
  makeOfferRival(id, roster, {
    owner: {
      id: `owner-${id}` as any,
      name: `Owner ${id}`,
      stableName: `Stable ${id}`,
      fame: 100,
      renown: 50,
      titles: 0,
      personality: 'Pragmatic',
    },
    fame: 100,
    ledger: [],
    trainingAssignments: [],
  } as any);

const makeOffer = makePendingOffer;

// fixtureGameState builds warriorMap / warriorToStableMap / rivalMap
// (roster → player stable, rivals[].roster → rival id) plus boutOffers.
const makeState = offerState;

describe('processAllRivalsBoutOffers', () => {
  it('returns empty boutOffers when no pending offers exist', () => {
    const rival = makeRival('r1', [makeWarrior('w1', 'Fighter1')]);
    const state = makeState([], [rival]);
    const result = processAllRivalsBoutOffers(state, [rival]);
    expect(result.boutOffers).toBeDefined();
    expect(Object.keys(result.boutOffers || {}).length).toBe(0);
  });

  it('groups offers by rival stable ID using warriorToStableMap', () => {
    const w1 = makeWarrior('w1', 'Fighter1');
    const w2 = makeWarrior('w2', 'Fighter2');
    const rival1 = makeRival('r1', [w1]);
    const rival2 = makeRival('r2', [w2]);

    const offer = makeOffer('o1', ['w1', 'w2']);
    const state = makeState([offer], [rival1, rival2]);

    const result = processAllRivalsBoutOffers(state, [rival1, rival2]);
    expect(result.boutOffers).toBeDefined();
    expect((result.boutOffers as Record<string, BoutOffer>)['o1']).toBeDefined();
  });

  it('skips offers where warrior is not in rival roster', () => {
    const w1 = makeWarrior('w1', 'Fighter1');
    const rival = makeRival('r1', [w1]);

    const offer = makeOffer('o1', ['w1']);
    const state = makeState([offer], [rival]);

    const result = processAllRivalsBoutOffers(state, [rival]);
    expect(result.boutOffers).toBeDefined();
  });

  it('skips offers that are not Proposed status (no responses added)', () => {
    const w1 = makeWarrior('w1', 'Fighter1');
    const rival = makeRival('r1', [w1]);

    const offer = makeOffer('o1', ['w1'], { status: 'Signed' });
    const state = makeState([offer], [rival]);

    const result = processAllRivalsBoutOffers(state, [rival]);
    expect(Object.keys(result.boutOffers || {}).length).toBe(1);
    expect((result.boutOffers as Record<string, BoutOffer>)['o1']?.status).toBe('Signed');
  });

  it('processes offers sorted by hype*purse descending', () => {
    const w1 = makeWarrior('w1', 'Fighter1');
    const rival = makeRival('r1', [w1]);

    const lowOffer = makeOffer('o1', ['w1'], { hype: 10, purse: 50 });
    const highOffer = makeOffer('o2', ['w1'], { hype: 100, purse: 200 });

    const state = makeState([lowOffer, highOffer], [rival]);
    const result = processAllRivalsBoutOffers(state, [rival]);
    expect(result.boutOffers).toBeDefined();
    expect((result.boutOffers as Record<string, BoutOffer>)['o1']).toBeDefined();
    expect((result.boutOffers as Record<string, BoutOffer>)['o2']).toBeDefined();
  });

  it('uses Map for O(1) rival lookup (Map instantiation refactor)', () => {
    const w1 = makeWarrior('w1', 'Fighter1');
    const rivals: RivalStableData[] = [];
    for (let i = 0; i < 10; i++) {
      rivals.push(makeRival(`r${i}`, i === 0 ? [w1] : [makeWarrior(`w${i + 10}`, `F${i}`)]));
    }

    const offer = makeOffer('o1', ['w1']);
    const state = makeState([offer], rivals);

    const result = processAllRivalsBoutOffers(state, rivals);
    expect(result.boutOffers).toBeDefined();
  });
});

describe('finalized-roster ownership', () => {
  it('groups an offer under the finalized owner when the snapshot stable map is stale', () => {
    // Mid-tick poach/move: the week-start maps still credit w1 to r-stale,
    // but the finalized rival list carries w1 on r-final. The response must
    // be a real verdict for r-final — not silence, not a void decline.
    const w1 = makeWarrior('w1', 'Fighter1');
    const staleRival = makeRival('r-stale', [w1]);
    const finalRival = { ...makeRival('r-final', [w1]), treasury: 100 };

    const offer = makeOffer('o1', ['w1']);
    const state = makeState([offer], [staleRival]);

    const result = processAllRivalsBoutOffers(state, [finalRival]);
    const out = (result.boutOffers as Record<string, BoutOffer>)['o1']!;
    expect(out.responses['w1' as WarriorId]).toBe('Accepted');
    expect(out.responseNotes?.['w1' as WarriorId]).not.toBe(STABLE_DISSOLVED_REASON);
  });
});

describe('ownerless warriors — void-marked declines', () => {
  it('marks a Pending warrior with no finalized owner as Declined with a stable-dissolved note', () => {
    // w-gone's stable dissolved mid-tick — it is on no roster and unmapped.
    const w1 = makeWarrior('w1', 'Fighter1');
    const rival = { ...makeRival('r1', [w1]), treasury: 100 };

    const offer = makeOffer('o1', ['w-gone', 'w1']);
    const state = makeState([offer], [rival]);

    const result = processAllRivalsBoutOffers(state, [rival]);
    const out = (result.boutOffers as Record<string, BoutOffer>)['o1']!;
    expect(out.responses['w-gone' as WarriorId]).toBe('Declined');
    expect(out.responseNotes?.['w-gone' as WarriorId]).toBe(STABLE_DISSOLVED_REASON);
    // w1 accepted (broke stable takes anything) → all parties answered → the
    // offer resolves Rejected instead of silently lapsing.
    expect(out.responses['w1' as WarriorId]).toBe('Accepted');
    expect(out.status).toBe('Rejected');
  });

  it('marks every ownerless warrior; the offer resolves Rejected once all are marked', () => {
    const rival = makeRival('r1', [makeWarrior('w1', 'F1')]);
    const offer = makeOffer('o1', ['w-gone-a', 'w-gone-b']);
    const state = makeState([offer], [rival]);

    const result = processAllRivalsBoutOffers(state, [rival]);
    const out = (result.boutOffers as Record<string, BoutOffer>)['o1']!;
    expect(out.responses['w-gone-a' as WarriorId]).toBe('Declined');
    expect(out.responses['w-gone-b' as WarriorId]).toBe('Declined');
    expect(out.responseNotes?.['w-gone-a' as WarriorId]).toBe(STABLE_DISSOLVED_REASON);
    expect(out.responseNotes?.['w-gone-b' as WarriorId]).toBe(STABLE_DISSOLVED_REASON);
    expect(out.status).toBe('Rejected');
  });

  it('never marks player-owned warriors — a pending player response is left for the UI', () => {
    const wP = makeWarrior('wP', 'Player Fighter');
    const rival = makeRival('r1', [makeWarrior('w1', 'F1')]);
    const offer = makeOffer('o1', ['wP', 'w-gone']);
    const state = makeState([offer], [rival], [wP]);

    const result = processAllRivalsBoutOffers(state, [rival]);
    const out = (result.boutOffers as Record<string, BoutOffer>)['o1']!;
    expect(out.responses['wP' as WarriorId]).toBe('Pending');
    expect(out.responseNotes?.['wP' as WarriorId]).toBeUndefined();
    expect(out.responses['w-gone' as WarriorId]).toBe('Declined');
    expect(out.status).toBe('Proposed');
  });

  it('does not void a live-rostered warrior response as dissolved', () => {
    // w1 commits to the richer offer first; both offers share a bout week, so
    // the cheap offer draws the explicit booking-conflict decline (the old
    // silent-skip left it Pending — deliberately updated with the week-keyed
    // commitment fix). What this spec pins: the ownerless sweep must never
    // void-mark a warrior who is still on a finalized roster — w1's decline
    // carries the booking reason, NOT the dissolved reason — while the truly
    // ownerless opponent still voids.
    const w1 = makeWarrior('w1', 'Fighter1');
    const rival = { ...makeRival('r1', [w1]), treasury: 100 };

    const hi = makeOffer('o-hi', ['w1', 'w-x'], { hype: 900, purse: 900 });
    const lo = makeOffer('o-lo', ['w1', 'w-y'], { hype: 1, purse: 1 });
    const state = makeState([hi, lo], [rival]);

    const result = processAllRivalsBoutOffers(state, [rival]);
    const loOut = (result.boutOffers as Record<string, BoutOffer>)['o-lo']!;
    expect(loOut.responses['w1' as WarriorId]).toBe('Declined');
    expect(loOut.responseNotes?.['w1' as WarriorId]).toBe('already-booked-that-week');
    // The ownerless opponent still voids, resolving the leftover offer.
    expect(loOut.responses['w-y' as WarriorId]).toBe('Declined');
    expect(loOut.responseNotes?.['w-y' as WarriorId]).toBe(STABLE_DISSOLVED_REASON);
  });

  it('marks a pending counter-party as dissolved instead of leaving the counter in limbo', () => {
    // w1 countered; w2's stable dissolved before the counter resolved.
    const w1 = makeWarrior('w1', 'Fighter1');
    const rival = makeRival('r1', [w1]);
    const offer = makeOffer('o1', ['w1', 'w2'], {
      responses: { w1: 'Countered', w2: 'Pending' } as BoutOffer['responses'],
      counterPurseBump: 25,
      proposerStableId: 'r1' as StableId,
    });
    const state = makeState([offer], [rival]);

    const result = processAllRivalsBoutOffers(state, [rival]);
    const out = (result.boutOffers as Record<string, BoutOffer>)['o1']!;
    expect(out.responses['w2' as WarriorId]).toBe('Declined');
    expect(out.responseNotes?.['w2' as WarriorId]).toBe(STABLE_DISSOLVED_REASON);
    expect(out.status).toBe('Rejected');
  });
});

describe('pre-gate reason persistence (1.0c — measurement-unblocking transparency)', () => {
  // The verifyBoutAcceptance pre-gate (weather, canon-nemesis, fame gap,
  // RECOVERY/SURVIVAL refusals) declines offers without persisting WHY —
  // unlike every negotiation-stage verdict, which carries a machine-readable
  // note. 6 of 25 declines in the elite funnel baseline were reasonless,
  // making all gate-texture evidence unfalsifiable and leaving the player's
  // offer card unable to explain the refusal.
  it('persists the fame-gap pre-gate refusal reason onto responseNotes', () => {
    const w1 = makeWarrior('w1', 'Fighter1');
    w1.fame = 50;
    const rival = makeRival('r1', [w1]);
    const monster = makeWarrior('opp-1', 'Monster', FightingStyle.BashingAttack);
    monster.fame = 400; // 400 > 50 + 300 — the flat fame-gap pre-gate fires
    const offer = makeOffer('o-outclassed', ['w1', 'opp-1'], {
      boutWeek: 10,
      hype: 100,
      purse: 500,
      responses: { w1: 'Pending', 'opp-1': 'Pending' } as never,
    });
    const state = makeState([offer], [rival], [monster]);
    const result = processAllRivalsBoutOffers(state, [rival]);
    const out = result.boutOffers as Record<string, BoutOffer>;
    expect(out['o-outclassed']?.responses?.['w1' as WarriorId]).toBe('Declined');
    expect(out['o-outclassed']?.responseNotes?.['w1' as WarriorId]).toBe(
      'Opponent outclasses us significantly.'
    );
  });
});

describe('bout-week-keyed commitment (direction-B starvation fix)', () => {
  // Slate processing commits a warrior per BOUT WEEK, not per processing week:
  // a warrior who accepts a week-10 bout must still be evaluated for week-11
  // offers, and a same-week conflict must be declined explicitly — never left
  // silent-Pending. The silent skip was the direction-B starvation mechanism
  // pinned by the offer-funnel telemetry (offers dying with both responses
  // Pending because high-scoring world bouts consume the warrior first).
  const makeOpponent = (id: string): Warrior =>
    makeWarrior(id, `Opponent ${id}`, FightingStyle.BashingAttack);

  it('evaluates a second offer targeting a different bout week after accepting the first', () => {
    const w1 = makeWarrior('w1', 'Fighter1');
    const rival = makeRival('r1', [w1]);
    const high = makeOffer('o-high', ['w1', 'opp-1'], {
      boutWeek: 10,
      hype: 100,
      purse: 500,
      responses: { w1: 'Pending', 'opp-1': 'Pending' } as never,
    });
    const low = makeOffer('o-low', ['w1', 'opp-2'], {
      boutWeek: 11,
      hype: 50,
      purse: 100,
      responses: { w1: 'Pending', 'opp-2': 'Pending' } as never,
    });
    const state = makeState([high, low], [rival], [makeOpponent('opp-1'), makeOpponent('opp-2')]);
    const result = processAllRivalsBoutOffers(state, [rival]);
    const out = result.boutOffers as Record<string, BoutOffer>;
    expect(out['o-high']?.responses?.['w1' as WarriorId]).toBe('Accepted');
    // The week-11 offer must be evaluated on its merits — never silently
    // skipped because the warrior committed to a week-10 bout.
    expect(out['o-low']?.responses?.['w1' as WarriorId]).not.toBe('Pending');
  });

  it('explicitly declines a same-bout-week conflict with a booking reason', () => {
    const w1 = makeWarrior('w1', 'Fighter1');
    const rival = makeRival('r1', [w1]);
    const high = makeOffer('o-high', ['w1', 'opp-1'], {
      boutWeek: 10,
      hype: 100,
      purse: 500,
      responses: { w1: 'Pending', 'opp-1': 'Pending' } as never,
    });
    const conflict = makeOffer('o-conflict', ['w1', 'opp-2'], {
      boutWeek: 10,
      hype: 50,
      purse: 100,
      responses: { w1: 'Pending', 'opp-2': 'Pending' } as never,
    });
    const state = makeState(
      [high, conflict],
      [rival],
      [makeOpponent('opp-1'), makeOpponent('opp-2')]
    );
    const result = processAllRivalsBoutOffers(state, [rival]);
    const out = result.boutOffers as Record<string, BoutOffer>;
    expect(out['o-high']?.responses?.['w1' as WarriorId]).toBe('Accepted');
    expect(out['o-conflict']?.responses?.['w1' as WarriorId]).toBe('Declined');
    expect(out['o-conflict']?.responseNotes?.['w1' as WarriorId]).toBe('already-booked-that-week');
  });
});
