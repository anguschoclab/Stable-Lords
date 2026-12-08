// @vitest-environment jsdom
/**
 * Slashing flurry parry-bypass — duopoly proof-of-concept (plan item:
 * per-style penetration channels, direction B).
 *
 * Mechanism evidence: shells parry/dodge 45-55% of world attacks; SL
 * lands 1.45 hits/fight and loses to TP 77.5% / PR 71.1% in the world
 * matrix. AB is the control case — the one intrinsic bypass style is the
 * one aggressive style that beats shells. Canon hook: the flurry
 * overwhelms the guard — the multi-angle sequence cannot be tracked.
 * INI-scaled: the overwhelming quality is tempo, and SL's INI floor
 * guarantees the channel is live in the world. Conditional on the shell
 * gap (defender PAR exceeds attacker ATT) so non-shell matchups are
 * untouched — the AB-proven surgical shape.
 */
import { describe, it, expect } from 'vitest';
import { slashingFlurryBypass } from '@/engine/combat/resolution/slashingFlurry';
import {
  SL_FLURRY_BYPASS_MAX,
  SL_FLURRY_BYPASS_INI_DIVISOR,
} from '@/constants/combat/combat';
import type { FighterState } from '@/engine/combat/resolution/types';
import { FightingStyle } from '@/types/shared.types';

const SL = FightingStyle.SlashingAttack;
const TP = FightingStyle.TotalParry;
const BA = FightingStyle.BashingAttack;

const fighter = (over: Partial<FighterState>): FighterState =>
  ({
    style: SL,
    skills: { ATT: 5, PAR: 5, DEF: 5, INI: 5, RIP: 5, DEC: 5 },
    attributes: { ST: 10, CN: 10, SZ: 10, WT: 10, WL: 10, SP: 10, DF: 10 },
    ...over,
  }) as FighterState;

describe('slashingFlurryBypass', () => {
  it('returns 0 for non-SL attackers — the channel is style-intrinsic', () => {
    const att = fighter({ style: BA });
    const def = fighter({ skills: { ATT: 5, PAR: 12, DEF: 5, INI: 5, RIP: 5, DEC: 5 } });
    expect(slashingFlurryBypass(att, def)).toBe(0);
  });

  it('returns 0 when no shell exists — parity defenses are untouched', () => {
    const att = fighter({ skills: { ATT: 10, PAR: 5, DEF: 5, INI: 15, RIP: 5, DEC: 5 } });
    const def = fighter({ skills: { ATT: 5, PAR: 9, DEF: 5, INI: 5, RIP: 5, DEC: 5 } });
    expect(slashingFlurryBypass(att, def)).toBe(0);
  });

  it('scales with the shell gap and attacker INI — the flurry tempo', () => {
    const att = fighter({ skills: { ATT: 8, PAR: 5, DEF: 5, INI: 18, RIP: 5, DEC: 5 } });
    const thin = fighter({ skills: { ATT: 5, PAR: 9, DEF: 5, INI: 5, RIP: 5, DEC: 5 } });
    const shell = fighter({ skills: { ATT: 5, PAR: 14, DEF: 5, INI: 5, RIP: 5, DEC: 5 } });
    const small = slashingFlurryBypass(att, thin);
    const large = slashingFlurryBypass(att, shell);
    expect(large).toBeGreaterThan(small);
    // exact shape: ceil(gap × INI / divisor / 2) — gap 6 × INI 18 / 12 / 2 = 4.5 → 5, capped 4
    expect(large).toBe(Math.min(SL_FLURRY_BYPASS_MAX, Math.ceil((6 * 18) / SL_FLURRY_BYPASS_INI_DIVISOR / 2)));
  });

  it('caps at SL_FLURRY_BYPASS_MAX against extreme shells', () => {
    const att = fighter({ skills: { ATT: 4, PAR: 5, DEF: 5, INI: 20, RIP: 5, DEC: 5 } });
    const wall = fighter({ skills: { ATT: 5, PAR: 20, DEF: 5, INI: 5, RIP: 5, DEC: 5 } });
    expect(slashingFlurryBypass(att, wall)).toBe(SL_FLURRY_BYPASS_MAX);
  });

  it('zero INI means no bypass — the flurry is tempo, not brute force', () => {
    const att = fighter({ skills: { ATT: 8, PAR: 5, DEF: 5, INI: 0, RIP: 5, DEC: 5 } });
    const def = fighter({ skills: { ATT: 5, PAR: 14, DEF: 5, INI: 5, RIP: 5, DEC: 5 } });
    expect(slashingFlurryBypass(att, def)).toBe(0);
  });
});
