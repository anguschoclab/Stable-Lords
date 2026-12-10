/**
 * Disarm mechanic — arm hits can knock the weapon loose; the fighter falls
 * back to a backup weapon, then fists, until a retrieve roll re-arms them.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import {
  rollDisarmChance,
  isArmLocation,
  tryDisarm,
  tryRearm,
} from '@/engine/combat/resolution/disarm';
import { isDisarmable } from '@/engine/combat/mechanics/weaponStats';
import {
  DISARM_BASE_CHANCE,
  DISARM_PER_ARMHIT,
  DISARM_DAMAGE_COEFF,
  DISARM_CRIT_BONUS,
  DISARM_CHANCE_CAP,
  DISARM_UNARMED_WEAPON_ID,
  DISARM_ARM_LOCATIONS,
} from '@/constants/combat';
import { makeFighterState } from '@/test/_fixtures/factories';
import type { CombatEvent } from '@/types/combat.types';
import type { FighterState } from '@/engine/combat/resolution/types';

const armed = (over: Partial<FighterState> = {}): FighterState =>
  makeFighterState({ label: 'D', weaponId: 'broadsword', ...over });

describe('rollDisarmChance', () => {
  it('returns the base chance with no arm hits, no damage, no crit', () => {
    expect(rollDisarmChance({ armHits: 0, damageRatio: 0, isCrit: false })).toBeCloseTo(
      DISARM_BASE_CHANCE
    );
  });

  it('ramps with cumulative arm hits and damage ratio', () => {
    expect(rollDisarmChance({ armHits: 3, damageRatio: 0.2, isCrit: false })).toBeCloseTo(
      DISARM_BASE_CHANCE + 3 * DISARM_PER_ARMHIT + 0.2 * DISARM_DAMAGE_COEFF
    );
  });

  it('adds the crit bonus on critical arm hits', () => {
    const noCrit = rollDisarmChance({ armHits: 1, damageRatio: 0.1, isCrit: false });
    const crit = rollDisarmChance({ armHits: 1, damageRatio: 0.1, isCrit: true });
    expect(crit - noCrit).toBeCloseTo(DISARM_CRIT_BONUS);
  });

  it('caps at DISARM_CHANCE_CAP', () => {
    expect(rollDisarmChance({ armHits: 50, damageRatio: 1, isCrit: true })).toBe(DISARM_CHANCE_CAP);
  });
});

describe('isArmLocation', () => {
  it('matches every entry in DISARM_ARM_LOCATIONS', () => {
    for (const loc of DISARM_ARM_LOCATIONS) expect(isArmLocation(loc)).toBe(true);
  });
  it('rejects non-arm locations', () => {
    for (const loc of ['head', 'chest', 'abdomen', 'right leg', 'left leg']) {
      expect(isArmLocation(loc)).toBe(false);
    }
  });
});

describe('isDisarmable', () => {
  it('bare fists and no weapon are never disarmable', () => {
    expect(isDisarmable(undefined)).toBe(false);
    expect(isDisarmable('fist')).toBe(false);
  });
  it('normal weapons and weapon-slot shields are disarmable', () => {
    expect(isDisarmable('broadsword')).toBe(true);
    expect(isDisarmable('medium_shield')).toBe(true);
    expect(isDisarmable('maul')).toBe(true);
  });
  it('unknown ids are not disarmable', () => {
    expect(isDisarmable('not_a_weapon')).toBe(false);
  });
});

describe('tryDisarm', () => {
  it('drops the weapon to fists on a successful roll', () => {
    const defender = armed({ hp: 80, armHits: 2 });
    const events: CombatEvent[] = [];
    const fired = tryDisarm({
      events: events,
      rng: () => 0,
      defender: defender,
      defLabel: 'D',
      hitLoc: 'right arm',
      damage: 10,
      isCrit: false,
    });
    expect(fired).toBe(true);
    expect(defender.weaponId).toBe(DISARM_UNARMED_WEAPON_ID);
    expect(defender.droppedWeaponId).toBe('broadsword');
    expect(events.at(-1)).toMatchObject({
      type: 'DISARM',
      actor: 'D',
      metadata: { weaponId: 'broadsword', toWeapon: 'fist', backup: false },
    });
  });

  it('draws the backup weapon instead of going to fists', () => {
    const defender = armed({ hp: 80, backupWeaponId: 'dagger' });
    const events: CombatEvent[] = [];
    tryDisarm({
      events: events,
      rng: () => 0,
      defender: defender,
      defLabel: 'D',
      hitLoc: 'right arm',
      damage: 10,
      isCrit: false,
    });
    expect(defender.weaponId).toBe('dagger');
    expect(defender.backupWeaponId).toBeUndefined();
    expect(defender.droppedWeaponId).toBe('broadsword');
    expect(events.at(-1)?.metadata).toMatchObject({ toWeapon: 'dagger', backup: true });
  });

  it('a second disarm on the backup drops to fists and tracks the last drop', () => {
    const defender = armed({
      hp: 80,
      weaponId: 'dagger',
      droppedWeaponId: 'broadsword',
      backupWeaponId: undefined,
    });
    const events: CombatEvent[] = [];
    tryDisarm({
      events: events,
      rng: () => 0,
      defender: defender,
      defLabel: 'D',
      hitLoc: 'right arm',
      damage: 10,
      isCrit: false,
    });
    expect(defender.weaponId).toBe('fist');
    expect(defender.droppedWeaponId).toBe('dagger');
  });

  it('does not fire on non-arm locations', () => {
    const defender = armed({ hp: 80 });
    const events: CombatEvent[] = [];
    const fired = tryDisarm({
      events: events,
      rng: () => 0,
      defender: defender,
      defLabel: 'D',
      hitLoc: 'head',
      damage: 20,
      isCrit: true,
    });
    expect(fired).toBe(false);
    expect(defender.weaponId).toBe('broadsword');
    expect(events).toHaveLength(0);
  });

  it('does not fire on a dead/incapacitated defender', () => {
    const defender = armed({ hp: 0 });
    const events: CombatEvent[] = [];
    expect(
      tryDisarm({
        events: events,
        rng: () => 0,
        defender: defender,
        defLabel: 'D',
        hitLoc: 'right arm',
        damage: 50,
        isCrit: false,
      })
    ).toBe(false);
  });

  it('does not fire on an already-unarmed or weaponless defender', () => {
    const events: CombatEvent[] = [];
    expect(
      tryDisarm({
        events: events,
        rng: () => 0,
        defender: armed({ hp: 80, weaponId: 'fist' }),
        defLabel: 'D',
        hitLoc: 'right arm',
        damage: 10,
        isCrit: false,
      })
    ).toBe(false);
    expect(
      tryDisarm({
        events: events,
        rng: () => 0,
        defender: armed({ hp: 80, weaponId: undefined }),
        defLabel: 'D',
        hitLoc: 'right arm',
        damage: 10,
        isCrit: false,
      })
    ).toBe(false);
  });

  it('respects the probability roll — high rng never disarms', () => {
    const defender = armed({ hp: 80, armHits: 0 });
    const events: CombatEvent[] = [];
    expect(
      tryDisarm({
        events: events,
        rng: () => 0.99,
        defender: defender,
        defLabel: 'D',
        hitLoc: 'right arm',
        damage: 1,
        isCrit: false,
      })
    ).toBe(false);
    expect(defender.weaponId).toBe('broadsword');
  });

  it('full disarmResist (1.0) can never be disarmed', () => {
    const defender = armed({ hp: 80, armHits: 5, disarmResist: 1 });
    const events: CombatEvent[] = [];
    expect(
      tryDisarm({
        events: events,
        rng: () => 0,
        defender: defender,
        defLabel: 'D',
        hitLoc: 'right arm',
        damage: 30,
        isCrit: true,
      })
    ).toBe(false);
    expect(defender.weaponId).toBe('broadsword');
    expect(events.some((e) => e.type === 'DISARM')).toBe(false);
  });

  it('partial disarmResist multiplies the chance down', () => {
    // armHits 9 + damage + crit → chance is at the 0.5 cap; a 0.4 resist
    // cuts it to 0.3. rng 0.35 passes unresisted, fails resisted.
    const unresisted = armed({ hp: 80, armHits: 9 });
    const resisted = armed({ hp: 80, armHits: 9, disarmResist: 0.4 });
    const ev1: CombatEvent[] = [];
    const ev2: CombatEvent[] = [];
    const roll = (defender: FighterState, events: CombatEvent[]) =>
      tryDisarm({
        events: events,
        rng: () => 0.35,
        defender: defender,
        defLabel: 'D',
        hitLoc: 'right arm',
        damage: 30,
        isCrit: true,
      });
    expect(roll(unresisted, ev1)).toBe(true);
    expect(roll(resisted, ev2)).toBe(false);
    expect(unresisted.weaponId).toBe(DISARM_UNARMED_WEAPON_ID);
    expect(resisted.weaponId).toBe('broadsword');
  });
});

describe('tryRearm', () => {
  it('no-ops when nothing was dropped', () => {
    const fighter = armed();
    const events: CombatEvent[] = [];
    expect(tryRearm({ events: events, rng: () => 0, fighter: fighter, label: 'D' })).toBe(false);
    expect(events).toHaveLength(0);
  });

  it('keeps the fighter unarmed on a failed roll', () => {
    const fighter = armed({ weaponId: 'fist', droppedWeaponId: 'broadsword' });
    const events: CombatEvent[] = [];
    expect(tryRearm({ events: events, rng: () => 0.99, fighter: fighter, label: 'D' })).toBe(false);
    expect(fighter.weaponId).toBe('fist');
    expect(fighter.droppedWeaponId).toBe('broadsword');
  });

  it('restores the dropped weapon on a successful roll', () => {
    const fighter = armed({ weaponId: 'fist', droppedWeaponId: 'broadsword' });
    const events: CombatEvent[] = [];
    expect(tryRearm({ events: events, rng: () => 0, fighter: fighter, label: 'D' })).toBe(true);
    expect(fighter.weaponId).toBe('broadsword');
    expect(fighter.droppedWeaponId).toBeUndefined();
    expect(events.at(-1)).toMatchObject({
      type: 'REARM',
      actor: 'D',
      metadata: { weaponId: 'broadsword' },
    });
  });

  it('sheathes a drawn backup when the primary is retrieved', () => {
    const fighter = armed({ weaponId: 'dagger', droppedWeaponId: 'broadsword' });
    const events: CombatEvent[] = [];
    tryRearm({ events: events, rng: () => 0, fighter: fighter, label: 'D' });
    expect(fighter.weaponId).toBe('broadsword');
    expect(fighter.backupWeaponId).toBe('dagger');
  });
});

// ── Integration: exchange-start rearm and narration ────────────────────────
import { prepareExchange } from '@/engine/combat/resolution/exchangePrep';
import { makeResolutionContext } from '@/test/_fixtures/factories';
import { narrateEvents } from '@/engine/combat/narrative/narrator';
import { makeNarrationContext } from '@/test/_fixtures/narrationContext';

describe('prepareExchange — rearm', () => {
  it('a disarmed fighter retrieves the dropped weapon at exchange start', () => {
    const fA = makeFighterState({ label: 'A', weaponId: 'broadsword' });
    const fD = makeFighterState({ label: 'D', weaponId: 'fist', droppedWeaponId: 'maul' });
    const events: CombatEvent[] = [];
    const ctx = makeResolutionContext({ rng: () => 0 });
    prepareExchange(ctx, fA, fD, events);
    expect(fD.weaponId).toBe('maul');
    expect(fD.droppedWeaponId).toBeUndefined();
    expect(events.some((e) => e.type === 'REARM' && e.actor === 'D')).toBe(true);
  });

  it('failed retrieve rolls leave the fighter unarmed with no event', () => {
    const fA = makeFighterState({ label: 'A', weaponId: 'broadsword' });
    const fD = makeFighterState({ label: 'D', weaponId: 'fist', droppedWeaponId: 'maul' });
    const events: CombatEvent[] = [];
    const ctx = makeResolutionContext({ rng: () => 0.99 });
    prepareExchange(ctx, fA, fD, events);
    expect(fD.weaponId).toBe('fist');
    expect(fD.droppedWeaponId).toBe('maul');
    expect(events.some((e) => e.type === 'REARM')).toBe(false);
  });
});

describe('narration — disarm/rearm', () => {
  it('DISARM and REARM events produce lines naming the fighter', () => {
    const ctx = makeNarrationContext();
    const { log } = narrateEvents(
      [
        {
          type: 'DISARM',
          actor: 'D',
          metadata: { weaponId: 'broadsword', toWeapon: 'fist', backup: false },
        },
        { type: 'REARM', actor: 'D', metadata: { weaponId: 'broadsword' } },
      ],
      ctx,
      1
    );
    expect(log.length).toBeGreaterThanOrEqual(2);
    for (const line of log) {
      expect(line.text).not.toContain('{{');
      expect(line.text).toContain('Lightning');
    }
  });

  it('a backup draw narrates a second beat', () => {
    const ctx = makeNarrationContext();
    const { log } = narrateEvents(
      [
        {
          type: 'DISARM',
          actor: 'A',
          metadata: { weaponId: 'broadsword', toWeapon: 'dagger', backup: true },
        },
      ],
      ctx,
      1
    );
    expect(log).toHaveLength(2);
    for (const line of log) expect(line.text).not.toContain('{{');
  });

  it('FUMBLE events narrate the botched draw naming the fighter', () => {
    const ctx = makeNarrationContext();
    const { log } = narrateEvents(
      [{ type: 'FUMBLE', actor: 'D', metadata: { weaponId: 'dagger' } }],
      ctx,
      1
    );
    expect(log).toHaveLength(1);
    expect(log[0]?.text).not.toContain('{{');
    expect(log[0]?.text).toContain('Lightning');
    expect(log[0]?.events).toContainEqual(expect.objectContaining({ type: 'FUMBLE' }));
  });

  it('WEAPON_BREAK narrates an emphatic beat plus the backup draw', () => {
    const ctx = makeNarrationContext();
    const { log } = narrateEvents(
      [
        {
          type: 'WEAPON_BREAK',
          actor: 'A',
          metadata: { weaponId: 'quarterstaff', toWeapon: 'dagger', backup: true },
        },
      ],
      ctx,
      1
    );
    expect(log).toHaveLength(2);
    expect(log[0]?.text).not.toContain('{{');
    expect(log[0]?.events).toContainEqual(expect.objectContaining({ type: 'WEAPON_BREAK' }));
  });
});

// ── Integration: full simulateFight pipeline ───────────────────────────────
import { simulateFight, defaultPlanForWarrior } from '@/engine/simulate';
import { loadCombatNarrative } from '@/data/narrative';
import { makeComputedWarrior } from '@/test/_fixtures/factories';
import { FightingStyle } from '@/types/game';

const STD_ATTRS = { ST: 15, CN: 15, SZ: 15, WT: 15, WL: 15, SP: 15, DF: 15 };
const stMirror = (overA: object = {}, overD: object = {}) => {
  const wA = makeComputedWarrior(STD_ATTRS, FightingStyle.StrikingAttack, {
    id: 'A_ST' as never,
    name: 'A_ST',
    fame: 0,
    age: 20,
    ...overA,
  });
  const wD = makeComputedWarrior(STD_ATTRS, FightingStyle.StrikingAttack, {
    id: 'D_ST' as never,
    name: 'D_ST',
    fame: 0,
    age: 20,
    ...overD,
  });
  return { wA, wD };
};
const runBout = (seed: number, overA: object = {}, overD: object = {}) => {
  const { wA, wD } = stMirror(overA, overD);
  return simulateFight({
    planA: defaultPlanForWarrior(wA),
    planD: defaultPlanForWarrior(wD),
    warriorA: wA,
    warriorD: wD,
    providedRng: seed,
    deathRateMult: 0,
  });
};

describe('simulateFight — disarm integration', () => {
  beforeAll(async () => {
    await loadCombatNarrative();
  });

  it('disarms surface in real bouts — projected into exchangeLog + reasonCodes', () => {
    // Seed 177 (ST mirror): A is disarmed and never re-arms. (Re-seeded for
    // V23/V24: weapon-side gating means only weapon-arm hits can disarm;
    // re-seeded again post-F2 for the corrected armor-type matrix; re-seeded
    // 609→656 after blocked-hit guard break, 656→903 after opposed
    // skill checks, 903→51 for the V22-D3 canon damage model re-roll,
    // 51→177 after V22-D3b location-aware soak re-rolled trajectories.)
    const out = runBout(177);
    const log = out.exchangeLog ?? [];
    const disarmEntry = log.find((e) => e.disarm);
    expect(disarmEntry?.disarm).toBe('A');
    expect(disarmEntry?.reasonCodes).toContain('DISARM');
    expect(log.some((e) => e.rearm === 'A')).toBe(false);
  });

  it('the swap is mechanical, not cosmetic — post-disarm attacks use the fist pool', () => {
    // Seed 19 (ST mirror): after the drop, A_ST's strikes come out of
    // pbp.attacks.fist (knuckles/haymakers/uppercuts) — only reachable via
    // weaponId === 'fist'. Re-seeded from 609 after RIPOSTE_DAMAGE_MULT
    // shortened the post-disarm bout (the downed fighter dropped before
    // throwing fist-pool strikes); 614→19 after V22-D3b location-aware
    // soak re-rolled trajectories.
    const out = runBout(19);
    const texts = (out.log ?? []).map((l) => l.text ?? '');
    expect(texts.some((t) => /fist|knuckle|haymaker|uppercut|punch/i.test(t))).toBe(true);
  });

  it('a fist-armed build can never be disarmed', () => {
    const FISTS = { weapon: 'fist', armor: 'APL', shield: 'none_shield', helm: 'leather_cap' };
    for (const seed of [113355, 50000, 50312, 7700042, 42, 7]) {
      const out = runBout(seed, { equipment: FISTS }, { equipment: FISTS });
      expect((out.exchangeLog ?? []).some((e) => e.disarm)).toBe(false);
      expect(
        (out.log ?? []).some((l) =>
          /disarm|clatters to the ground|skittering across|spins from nerveless/i.test(l.text ?? '')
        )
      ).toBe(false);
    }
  });
});

describe('weapon-linked mods unbake on swap', () => {
  it('dropping the weapon removes its skill contribution and refreshes ctx.weaponReq', () => {
    const ctx = makeResolutionContext();
    // SA + broadsword (classic +1, reqST 11 vs attrs-10 → attPenalty −2) → linked att −1.
    const defender = armed({
      hp: 80,
      armHits: 9,
      style: FightingStyle.StrikingAttack,
      weaponMods: { att: -1, par: 0, def: 0 },
    });
    ctx.weaponReqD = { endurancePenalty: 1.1, attPenalty: -2 };
    const attBefore = defender.skills.ATT;
    const events: CombatEvent[] = [];
    tryDisarm({
      events: events,
      rng: () => 0,
      defender: defender,
      defLabel: 'D',
      hitLoc: 'right arm',
      damage: 10,
      isCrit: false,
      ctx: ctx,
    });
    expect(defender.weaponId).toBe(DISARM_UNARMED_WEAPON_ID);
    // Fist has no linked mods — the −1 contribution lifts.
    expect(defender.skills.ATT).toBe(attBefore + 1);
    expect(defender.weaponMods).toEqual({ att: 0, par: 0, def: 0 });
    expect(ctx.weaponReqD).toEqual({ endurancePenalty: 1, attPenalty: 0 });
  });

  it('a weapon-slot shield stops protecting when dropped (TP honesty)', () => {
    const ctx = makeResolutionContext();
    // TP + medium_shield: classic +1 att, shieldParryBonus 2 → linked {1,2,2}.
    const defender = armed({
      hp: 80,
      armHits: 9,
      style: FightingStyle.TotalParry,
      weaponId: 'medium_shield',
      weaponMods: { att: 1, par: 2, def: 2 },
    });
    const { ATT, PAR, DEF } = { ...defender.skills };
    const events: CombatEvent[] = [];
    tryDisarm({
      events: events,
      rng: () => 0,
      defender: defender,
      defLabel: 'D',
      hitLoc: 'right arm',
      damage: 10,
      isCrit: false,
      ctx: ctx,
    });
    expect(defender.weaponId).toBe(DISARM_UNARMED_WEAPON_ID);
    expect(defender.skills.ATT).toBe(ATT - 1);
    expect(defender.skills.PAR).toBe(PAR - 2);
    expect(defender.skills.DEF).toBe(DEF - 2);
  });

  it('rearm restores the dropped weapon’s linked mods', () => {
    const ctx = makeResolutionContext();
    const fighter = armed({
      weaponId: DISARM_UNARMED_WEAPON_ID,
      droppedWeaponId: 'broadsword',
      style: FightingStyle.StrikingAttack,
      weaponMods: { att: 0, par: 0, def: 0 },
      label: 'A',
    });
    const attBefore = fighter.skills.ATT;
    const events: CombatEvent[] = [];
    tryRearm({ events: events, rng: () => 0, fighter: fighter, label: 'A', ctx: ctx });
    expect(fighter.weaponId).toBe('broadsword');
    // Recomputed from live data: classic +1, attPenalty −2 (attrs-10 vs reqST 11).
    expect(fighter.skills.ATT).toBe(attBefore - 1);
    expect(fighter.weaponMods?.att).toBe(-1);
    expect(ctx.weaponReqA.attPenalty).toBe(-2);
    expect(ctx.weaponReqA.endurancePenalty).toBeCloseTo(1.1);
  });

  it('a drawn backup takes on its own linked mods', () => {
    const ctx = makeResolutionContext();
    // BA fighter (classic war_hammer, not broadsword) with a dagger backup.
    const defender = armed({
      hp: 80,
      armHits: 9,
      style: FightingStyle.BashingAttack,
      backupWeaponId: 'dagger',
      weaponMods: { att: -2, par: 0, def: 0 },
    });
    const attBefore = defender.skills.ATT;
    const events: CombatEvent[] = [];
    tryDisarm({
      events: events,
      rng: () => 0,
      defender: defender,
      defLabel: 'D',
      hitLoc: 'right arm',
      damage: 10,
      isCrit: false,
      ctx: ctx,
    });
    expect(defender.weaponId).toBe('dagger');
    // Dagger: not classic for BA, reqST 3 met → linked att 0 → the −2 lifts.
    expect(defender.skills.ATT).toBe(attBefore + 2);
    expect(defender.weaponMods?.att).toBe(0);
  });
});
