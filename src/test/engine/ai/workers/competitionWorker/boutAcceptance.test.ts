import { describe, it, expect } from 'vitest';
import {
  verifyBoutAcceptance,
  venueCounterTarget,
} from '@/engine/ai/workers/competitionWorker/boutAcceptance';
import { FightingStyle } from '@/types/shared.types';
import { makeWarrior, makeRival, makeStrategy, makeBoutOffer } from '@/test/_fixtures/factories';
import type { AIIntent } from '@/types/state/game';
import { evalBoutOffer } from '@/test/_fixtures/competitionWorker';

/**
 * Characterization spec — pins the public surface of boutAcceptance.ts
 * before the split into boutAcceptance/ submodules. These assert
 * current behavior so the extraction must preserve every gate.
 */

const rivalWith = (intent: AIIntent, personality = 'Pragmatic', treasury = 5000) =>
  makeRival({
    strategy: makeStrategy({ intent }),
    treasury,
    owner: { personality } as never,
  });

describe('verifyBoutAcceptance (characterization)', () => {
  const w = () => makeWarrior({ fame: 100 });
  const killer = () => makeWarrior({ fame: 100, career: { kills: 2 } as never });

  it('RECOVERY intent refuses opponents with kills', () => {
    const r = verifyBoutAcceptance(rivalWith('RECOVERY'), w(), killer());
    expect(r.accepted).toBe(false);
    expect(r.reason).toMatch(/risk/i);
  });

  it('title bouts bypass the RECOVERY risk gate', () => {
    const r = verifyBoutAcceptance(rivalWith('RECOVERY'), w(), killer(), 'Clear', {
      isTitleBout: true,
    });
    expect(r.accepted).toBe(true);
  });

  it('SURVIVAL intent refuses a higher-fame opponent', () => {
    const r = verifyBoutAcceptance(rivalWith('SURVIVAL'), w(), makeWarrior({ fame: 500 }));
    expect(r.accepted).toBe(false);
  });

  it('Aggressive personality accepts a normal bout', () => {
    const r = verifyBoutAcceptance(rivalWith('CONSOLIDATION', 'Aggressive'), w(), w());
    expect(r.accepted).toBe(true);
  });

  it('Aggressive personality still refuses lethal heat for low-CN warriors', () => {
    const frail = makeWarrior({ fame: 100, attributes: { CN: 5 } as never });
    const r = verifyBoutAcceptance(
      rivalWith('CONSOLIDATION', 'Aggressive'),
      frail,
      w(),
      'Sweltering'
    );
    expect(r.accepted).toBe(false);
  });

  it('declines when the opponent outclasses by >300 fame', () => {
    const r = verifyBoutAcceptance(rivalWith('CONSOLIDATION'), w(), makeWarrior({ fame: 500 }));
    expect(r.accepted).toBe(false);
  });
});

describe('venueCounterTarget (characterization)', () => {
  it('returns undefined when the offer has no arenaId or is already countered', () => {
    const w = makeWarrior();
    const r = rivalWith('CONSOLIDATION');
    expect(venueCounterTarget(makeBoutOffer({ arenaId: undefined }), w, r)).toBeUndefined();
    expect(
      venueCounterTarget(makeBoutOffer({ arenaId: 'a1', conditions: ['COUNTERED_VENUE'] }), w, r)
    ).toBeUndefined();
  });

  it('returns undefined without venue history (below sample floor)', () => {
    const w = makeWarrior();
    const r = rivalWith('CONSOLIDATION');
    expect(venueCounterTarget(makeBoutOffer({ arenaId: 'a1' }), w, r)).toBeUndefined();
  });
});

describe('evaluateBoutOffer (characterization)', () => {
  it('declines on a blocking injury with the explain reason', () => {
    const explain: { reason?: string } = {};
    const w = makeWarrior({ injuries: [{ severity: 'Severe' }] as never });
    const v = evalBoutOffer({
      offer: makeBoutOffer(),
      rival: rivalWith('CONSOLIDATION'),
      warrior: w,
      currentWeek: 5,
      explain,
    });
    expect(v).toBe('Declined');
    expect(explain.reason).toBe('blocking-injury');
  });

  it('accepts when treasury is below the desperation floor', () => {
    const explain: { reason?: string } = {};
    const v = evalBoutOffer({
      offer: makeBoutOffer(),
      rival: rivalWith('CONSOLIDATION', 'Pragmatic', 100),
      warrior: makeWarrior(),
      currentWeek: 5,
      opponent: makeWarrior({ fame: 0 }),
      explain,
    });
    expect(v).toBe('Accepted');
    expect(explain.reason).toBe('desperate-for-purse');
  });
});

describe('canon doctrine refusal — PL rookies (Arena 93)', () => {
  it('a rookie parry-lunger refuses a lunger — canon "stay away" in the first few fights', () => {
    const pl = makeWarrior({ style: FightingStyle.ParryLunge, fame: 100 });
    const lu = makeWarrior({ style: FightingStyle.LungingAttack, fame: 100 });
    const r = verifyBoutAcceptance(rivalWith('CONSOLIDATION'), pl, lu);
    expect(r.accepted).toBe(false);
    expect(r.reason).toMatch(/style beats ours/i);
  });

  it('a veteran parry-lunger still evaluates the lunger — cautious, not hard-avoid', () => {
    const pl = makeWarrior({
      style: FightingStyle.ParryLunge,
      fame: 100,
      career: { wins: 10, losses: 5 } as never,
    });
    const lu = makeWarrior({ style: FightingStyle.LungingAttack, fame: 100 });
    const r = verifyBoutAcceptance(rivalWith('CONSOLIDATION'), pl, lu);
    expect(r.accepted).toBe(true);
  });
});

describe('canon doctrine — LU vs scum after item-8 reconciliation', () => {
  it('a lunger no longer refuses a total parry — the measured generic cell is LU-favored', () => {
    // Item 8: the plate-scum canon quote is armor-conditioned in a way the
    // generic table cannot express; at hard-avoid severity the AI refused
    // fights the post-opposed-checks matrix says it wins (54–45 fixture).
    const lu = makeWarrior({ style: FightingStyle.LungingAttack, fame: 100 });
    const tp = makeWarrior({ style: FightingStyle.TotalParry, fame: 100 });
    const r = verifyBoutAcceptance(rivalWith('CONSOLIDATION'), lu, tp);
    expect(r.accepted).toBe(true);
  });

  it('a lunger still takes the striker — canon best matchup', () => {
    const lu = makeWarrior({ style: FightingStyle.LungingAttack, fame: 100 });
    const st = makeWarrior({ style: FightingStyle.StrikingAttack, fame: 100 });
    const r = verifyBoutAcceptance(rivalWith('CONSOLIDATION'), lu, st);
    expect(r.accepted).toBe(true);
  });
});
