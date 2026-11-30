/**
 * Merged guard spec — union of the version-stamped sources listed below.
 *   - v22Canon.guard.test.ts
 *   - v23Canon.guard.test.ts
 * Purely mechanical rows moved to invariants.baseline.json; what remains
 * here needs code (dynamic imports, fixture imports, regex drains).
 */
import uiMeta from '@/data/narrative/uiMeta.json';
import { describe, it, expect } from 'vitest';
import { CANON_STYLE_PENALTIES, STATEMENT_MIN_SKILLS } from '@/engine/warrior/skillBreakpoints';
import { FightingStyle } from '@/types/shared.types';
import {
  LUCKFACTOR_RANGE,
  COORD_DISARM_MOD,
  COORD_RISE_FAIL_CHANCE,
  COORD_KD_SUSCEPT,
  QUICKDRAW_FUMBLE_CHANCE,
  JUMP_OE_COEFF,
  JUMP_DISPARITY,
  JUMP_CLASH_MAX,
  AMBI_PRIMARY_RIGHT_BIAS,
  AMBI_REVERSED_CHANCE,
  DUAL_VHC_SUM_MIN,
  DUAL_VHC_STAT_MIN,
} from '@/constants/combat';
import { STYLE_DESIGN_MINIMUMS, DA_WL_FLOOR, DA_ST_FLOOR } from '@/data/designDoctrine';

// ── from v22Canon.guard.test.ts ──

/**
 * V22 canon guards (live ratchet) — Noblish Island integration invariants.
 * Fails if persona categories regress, numeral leaks return, the canon
 * style-penalty table is dropped, or statement floors are deleted.
 */

type Persona = Record<string, Record<string, Record<string, { min: number; text: string }[]>>>;
const persona = uiMeta.persona as unknown as Persona;

describe('persona category completeness (live guard)', () => {
  const CATS = ['initiative', 'riposte', 'attack', 'parry', 'defense', 'endurance'];
  for (const side of ['good', 'bad'] as const) {
    for (const cat of CATS) {
      it(`${side}.${cat} exists with high+low lists`, () => {
        expect(persona[side]?.[cat]?.high?.length ?? 0).toBeGreaterThan(0);
        expect(persona[side]?.[cat]?.low?.length ?? 0).toBeGreaterThan(0);
      });
    }
  }
});

describe('persona text hygiene (live guard)', () => {
  it('no "(N)" numerals embedded in statement texts', () => {
    const leaks: string[] = [];
    const walk = (o: unknown) => {
      if (Array.isArray(o)) return o.forEach(walk);
      if (o && typeof o === 'object') {
        const r = o as Record<string, unknown>;
        if (typeof r.text === 'string' && /\(\d+\)/.test(r.text)) leaks.push(r.text);
        Object.values(r).forEach(walk);
      }
    };
    walk(persona);
    expect(leaks).toEqual([]);
  });
});

describe('canon tables preserved (live guard)', () => {
  it('CANON_STYLE_PENALTIES covers all ten styles with canon values', () => {
    const expected: Record<string, number[]> = {
      // [ATT,PAR,DEF,INI,RIP,DEC] — Terrablood/CIC originals
      [FightingStyle.AimedBlow]: [-17, -8, -12, -9, -7, 1],
      [FightingStyle.BashingAttack]: [-8, -8, -13, -3, -4, 1],
      [FightingStyle.LungingAttack]: [-6, -8, -10, -2, -4, 0],
      [FightingStyle.ParryLunge]: [-8, -6, -12, -4, -4, -1],
      [FightingStyle.ParryRiposte]: [-12, -6, -14, -5, 0, -1],
      [FightingStyle.ParryStrike]: [-12, -6, -12, -7, -4, -1],
      [FightingStyle.SlashingAttack]: [-8, -10, -12, 0, -4, 0],
      [FightingStyle.StrikingAttack]: [-12, -9, -12, -5, -4, 1],
      [FightingStyle.TotalParry]: [-14, -2, -12, -7, -4, -2],
      [FightingStyle.WallOfSteel]: [-8, -4, -12, -1, -4, -1],
    };
    for (const [style, row] of Object.entries(expected)) {
      expect(CANON_STYLE_PENALTIES[style as FightingStyle]).toEqual(row);
    }
  });

  it('STATEMENT_MIN_SKILLS carries the canon WT15 floors', () => {
    expect(STATEMENT_MIN_SKILLS).toEqual({ INI: 10, RIP: 10, ATT: 7, PAR: 6, DEF: 3, DEC: 9 });
  });
});

// ── from v23Canon.guard.test.ts ──

/**
 * V23 guard — ratchets the new canon constants and adjudicated data so a
 * later pass can't silently drift the table. Mirrors the V22 guard style:
 * assert the LOCKED values, not "a value exists".
 */

describe('V23 canon knobs — locked values', () => {
  it('luckfactor is a single shared constant (±4, all styles)', () => {
    expect(LUCKFACTOR_RANGE).toBe(4);
  });

  it('coordination effect tables only key clumsy tiers', () => {
    const clumsyKeys = new Set(['Clumsy', 'Slightly Uncoordinated']);
    for (const table of [
      COORD_DISARM_MOD,
      COORD_RISE_FAIL_CHANCE,
      COORD_KD_SUSCEPT,
      QUICKDRAW_FUMBLE_CHANCE,
    ]) {
      for (const k of Object.keys(table)) {
        expect(clumsyKeys.has(k), `unexpected tier key ${k}`).toBe(true);
      }
    }
    // The small speculative KD-suscept term stays small.
    expect(COORD_KD_SUSCEPT['Clumsy']).toBeLessThanOrEqual(0.1);
  });

  it('jump knobs: OE coefficient, disparity floor, bounded clash loop', () => {
    expect(JUMP_OE_COEFF).toBeGreaterThan(0);
    expect(JUMP_DISPARITY).toBeGreaterThan(0);
    expect(JUMP_CLASH_MAX).toBeGreaterThanOrEqual(1);
    expect(JUMP_CLASH_MAX).toBeLessThanOrEqual(6);
  });

  it('dual-wield VHC gate matches canon (SP+DF > 31, both > 14)', () => {
    expect(DUAL_VHC_SUM_MIN).toBe(32);
    expect(DUAL_VHC_STAT_MIN).toBe(15);
    expect(AMBI_PRIMARY_RIGHT_BIAS).toBeGreaterThan(0.5);
    expect(AMBI_PRIMARY_RIGHT_BIAS).toBeLessThan(1);
    expect(AMBI_REVERSED_CHANCE).toBeGreaterThan(0);
    expect(AMBI_REVERSED_CHANCE).toBeLessThan(0.5);
  });

  it('design minimums cover all ten styles; DA floors pinned', () => {
    expect(Object.keys(STYLE_DESIGN_MINIMUMS)).toHaveLength(Object.values(FightingStyle).length);
    expect(DA_WL_FLOOR).toBe(7);
    expect(DA_ST_FLOOR).toBe(7);
  });
});
