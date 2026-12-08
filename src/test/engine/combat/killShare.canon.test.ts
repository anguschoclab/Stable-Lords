/**
 * Per-style kill-share differentiation — canon pin.
 *
 * The overall kill rate is only half the invariant: Duel2's lethality is
 * style-typed. Total Parries almost never kill (walls don't try), while
 * the pure offensive styles convert wins to kills at several times the
 * rate. The 2026-11-22 world re-baseline measured kill-share-of-wins:
 *   AB 9.6 | SL 6.9 | ST 6.4 | LU 5.7 | BA 5.5 — offensive cluster
 *   PS 3.6 | WS 3.5 | PL 3.3 | PR 2.3 | TP 2.0 — defensive cluster
 * This spec pins the ordering on the fixture surface (all-15 warriors,
 * AI plans, balanced opponent rotation) so a mechanic change that
 * flattens style-typed lethality fails loudly — not silently inside an
 * aggregate band.
 */
import { describe, it, expect } from 'vitest';
import { simulateFight } from '@/engine/simulate';
import { aiPlanForWarrior } from '@/engine/ai/plan/coreGenerator';
import { makeComputedWarrior } from '@/test/_fixtures/factories';
import { FightingStyle } from '@/types/shared.types';
import type { Warrior } from '@/types/warrior.types';

const STYLES = Object.values(FightingStyle);
const OFFENSIVE = [
  FightingStyle.AimedBlow,
  FightingStyle.BashingAttack,
  FightingStyle.LungingAttack,
  FightingStyle.SlashingAttack,
  FightingStyle.StrikingAttack,
];
const STD = { ST: 15, CN: 15, SZ: 15, WT: 15, WL: 15, SP: 15, DF: 15 };
// 15 rounds left the canon pin hostage to binomial noise (7–14 kills per
// ~130-win style sample; adjacent style shares overlapped by <1pp). 50 rounds
// costs only ~2s in this headless harness and gives ~65–138 kills per
// ~400–500-win sample — enough for the ordering assertions below to measure
// style separation rather than seed artifacts.
const ROUNDS = 50;

/** Kills dealt / wins per style, every style seeing every other style ROUNDS times. */
function killShares() {
  const kills: Record<string, number> = {};
  const wins: Record<string, number> = {};
  let seed = 13;
  for (const x of STYLES)
    for (const y of STYLES)
      for (let r = 0; r < ROUNDS; r++) {
        if (x === y) continue;
        seed += 1;
        const wX = makeComputedWarrior(STD, x, {
          id: `X${seed}` as never,
          name: `X${seed}`,
          fame: 0,
          age: 20,
        });
        const wY = makeComputedWarrior(STD, y, {
          id: `Y${seed}` as never,
          name: `Y${seed}`,
          fame: 0,
          age: 20,
        });
        const pX = aiPlanForWarrior({
          w: wX,
          personality: 'Bold' as never,
          philosophy: '',
          opponentStyle: y,
        });
        const pY = aiPlanForWarrior({
          w: wY,
          personality: 'Bold' as never,
          philosophy: '',
          opponentStyle: x,
        });
        // A/D alternation keeps position effects balanced.
        const aIsX = (seed + r) % 2 === 0;
        const o = simulateFight({
          planA: aIsX ? pX : pY,
          planD: aIsX ? pY : pX,
          warriorA: (aIsX ? wX : wY) as Warrior,
          warriorD: (aIsX ? wY : wX) as Warrior,
          providedRng: seed * 7919,
          weather: 'Clear',
          headless: true,
        });
        const winnerStyle =
          o.winner === null ? null : o.winner === 'A' ? (aIsX ? x : y) : aIsX ? y : x;
        if (winnerStyle) {
          wins[winnerStyle] = (wins[winnerStyle] ?? 0) + 1;
          if (o.by === 'Kill') kills[winnerStyle] = (kills[winnerStyle] ?? 0) + 1;
        }
      }
  const share = Object.fromEntries(
    STYLES.map((s) => [s, (kills[s] ?? 0) / Math.max(1, wins[s] ?? 0)])
  ) as Record<FightingStyle, number>;
  return { share, kills, wins };
}

describe('per-style kill-share differentiation (canon lethality)', () => {
  const { share, wins, kills: killCounts } = killShares();

  it('every style produced enough wins to measure share on', () => {
    for (const s of STYLES) expect(wins[s] ?? 0, `${s} wins`).toBeGreaterThan(20);
  });

  it('both walls sit in the bottom half and below the offensive mean', () => {
    const sorted = [...STYLES].sort((a, b) => (share[a] ?? 0) - (share[b] ?? 0));
    // Noise-robust form: walls in the bottom half. Strict-bottom proved
    // unstable — post riposte-attack-check, PL's counter-driven kill power
    // (counters can miss now) reads below TP's attrition-window kills. The
    // 50-round sample keeps that ordering measurement out of the noise band.
    const bottomHalf = new Set(sorted.slice(0, 5));
    for (const wall of [FightingStyle.TotalParry, FightingStyle.WallOfSteel]) {
      expect(bottomHalf.has(wall), `${wall} in bottom half`).toBe(true);
    }
    const offMean = OFFENSIVE.reduce((a, s) => a + share[s], 0) / OFFENSIVE.length;
    for (const wall of [FightingStyle.TotalParry, FightingStyle.WallOfSteel]) {
      expect(
        share[wall],
        `${wall} ${(share[wall] * 100).toFixed(1)}% vs offensive mean ${(offMean * 100).toFixed(1)}%`
      ).toBeLessThan(offMean);
    }
  });

  // NB: PARRY-STRIKE reads ~20% on this fixture vs ~3.6% in the world —
  // a stylized-surface divergence (uniform all-15 builds reward its
  // riposte pattern), not a defect to flatten away. Two-surface rule:
  // the world is the truth surface; the fixture pins ordering only.

  it('offensive styles kill at a higher share than both walls (noise-robust form)', () => {
    // 2026-12 re-pin — noise-robust form of the strict ordering. The strict
    // every-offensive-above-both-walls form proved statistically unsupportable
    // at the old 15-round sample size: 7–14 kill counts on ~130-win samples
    // carried ±2–4pp noise, and the pin sat on a knife-edge that tripped on
    // TWO independent deliberate wall improvements (shell-absorb experiment,
    // TP+2-vs-WS matrix edge) at 0.7pp margins — deep inside noise. The canon
    // signal (walls don't kill; ordering preserved) is carried by the
    // bottom-half and below-offensive-mean assertions above; this form adds
    // the per-style check with a 2pp noise margin so real lethality
    // flattening still fails loudly.
    const walls = [FightingStyle.TotalParry, FightingStyle.WallOfSteel];
    const wallMax = Math.max(...walls.map((s) => share[s]));
    const NOISE_MARGIN = 0.02;
    for (const s of OFFENSIVE) {
      expect(
        share[s],
        `${s} ${(share[s] * 100).toFixed(1)}% vs wall max ${(wallMax * 100).toFixed(1)}% (noise margin 2pp)`
      ).toBeGreaterThan(wallMax - NOISE_MARGIN);
    }
  });

  it('offensive cluster out-kills the defensive cluster on average', () => {
    const defensive = STYLES.filter((s) => !OFFENSIVE.includes(s));
    const offMean = OFFENSIVE.reduce((a, s) => a + share[s], 0) / OFFENSIVE.length;
    const defMean = defensive.reduce((a, s) => a + share[s], 0) / defensive.length;
    expect(
      offMean,
      `off ${(offMean * 100).toFixed(1)}% vs def ${(defMean * 100).toFixed(1)}%`
    ).toBeGreaterThan(defMean);
  });

  it('aggregate fixture kill share sits in the raised lethality band', () => {
    // Plan item 2: the world kill rate measured 4.69% against an 8–15%
    // design band, and low lethality is the causal driver of the defensive
    // duopoly (survivorship accumulation — TP careers average 32 fights vs
    // 8 for ST). The fixture read was ~9.6% at KILL_WINDOW.BASE 0.012; the
    // retuned window must read ≥10.5% here. Upper bound guards overshoot
    // past fixture bloodbath territory.
    const totalKills = Object.values(killCounts).reduce((a, b) => a + b, 0);
    const totalWins = Object.values(wins).reduce((a, b) => a + b, 0);
    const aggregate = totalKills / Math.max(1, totalWins);
    expect(
      aggregate,
      `aggregate kill share ${(aggregate * 100).toFixed(1)}% (want 10.5–18%)`
    ).toBeGreaterThanOrEqual(0.105);
    // Ceiling is a regression ratchet, not a design target: the design band
    // (8–15%) applies to the WORLD surface (worldBalance.slow). The fixture
    // reads structurally hotter — mirror-matched all-15 builds drive each
    // other hp-critical constantly — so its ceiling is measurement-derived.
    // Re-baselined 0.18 -> 0.21 after the item-2 kill-chain raise (BASE
    // 0.024 / DEATH_ROLL 0.32 / INFIRMARY 0.14) measured 19.4% here while
    // the world read 9.78% — the intended outcome, not drift.
    // Re-baselined once more 0.21 -> 0.22 for the opposed-check landing:
    // attacker craft now subtracts from defense, so more hits land and more
    // kill windows open — the deliberate canon-correct direction (shells are
    // crackable). Measured 21.0%. Still a regression ratchet, not a target.
    expect(aggregate).toBeLessThanOrEqual(0.22);
  });
});
