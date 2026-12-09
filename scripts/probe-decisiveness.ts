/**
 * Decisiveness economics probe (direction-A baseline, plan 9d36).
 *
 * Measures how fights actually end in the current damage model:
 *   - damage per landed hit (post-mitigation) mean/median/p90/max
 *   - winner hits-to-win distribution (how many hits end a fight)
 *   - attack volume per fight per fighter
 *   - end-cause mix
 *   - per-style split for the heavy-hitter vs shell contrast
 *
 *   bun run scripts/probe-decisiveness.ts [snap.json]
 */
import { readFileSync } from 'fs';
import { simulateFight, defaultPlanForWarrior } from '@/engine/simulate';
import { aiPlanForWarrior } from '@/engine/ai/plan/coreGenerator';
import { computeWarriorStats } from '@/engine/warrior/skillCalc';
import { makeComputedWarrior } from '@/test/_fixtures/factories';
import { SeededRNG } from '@/utils/random';
import { FightingStyle } from '@/types/shared.types';

(globalThis as { __AI_DEBUG?: boolean }).__AI_DEBUG = true;
import type { Warrior } from '@/types/warrior.types';

type Row = {
  dmg: number[];
  winnerHits: number[];
  loserHits: number[];
  exchanges: number[];
  minutes: number[];
  by: Record<string, number>;
  fights: number;
  perStyleWinnerHits: Record<string, number[]>;
  perStyleDmg: Record<string, number[]>;
  hpSamples: Record<string, number>;
};

const row = (): Row => ({
  dmg: [],
  winnerHits: [],
  loserHits: [],
  exchanges: [],
  minutes: [],
  by: {},
  fights: 0,
  perStyleWinnerHits: {},
  perStyleDmg: {},
  hpSamples: {},
});

function harvest(
  t: Row,
  o: ReturnType<typeof simulateFight>,
  styleA: string,
  styleD: string,
  hpA: number,
  hpD: number
) {
  t.fights++;
  t.minutes.push(o.minutes);
  t.by[o.by ?? '?'] = (t.by[o.by ?? '?'] ?? 0) + 1;
  const log = o.exchangeLog ?? [];
  t.exchanges.push(log.length);
  for (const e of log) {
    if (e.damage == null || e.damage <= 0) continue;
    t.dmg.push(e.damage);
  }
  const hitsA = o.post?.hitsA ?? 0;
  const hitsD = o.post?.hitsD ?? 0;
  const wHits = o.winner === 'A' ? hitsA : o.winner === 'D' ? hitsD : 0;
  const lHits = o.winner === 'A' ? hitsD : o.winner === 'D' ? hitsA : 0;
  if (o.winner) {
    t.winnerHits.push(wHits);
    t.loserHits.push(lHits);
    const wStyle = o.winner === 'A' ? styleA : styleD;
    (t.perStyleWinnerHits[wStyle] ??= []).push(wHits);
  }
  t.hpSamples[styleA] = hpA;
  t.hpSamples[styleD] = hpD;
}

const pct = (xs: number[], p: number) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]!;
};
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

function report(name: string, t: Row) {
  console.log(`\n=== ${name} — ${t.fights} fights ===`);
  console.log(
    `damage/hit: mean ${mean(t.dmg).toFixed(1)} med ${pct(t.dmg, 50)} p90 ${pct(t.dmg, 90)} max ${pct(t.dmg, 100)}`
  );
  console.log(
    `winner hits-to-win: mean ${mean(t.winnerHits).toFixed(1)} med ${pct(t.winnerHits, 50)} p90 ${pct(t.winnerHits, 90)} | loser hits: mean ${mean(t.loserHits).toFixed(1)}`
  );
  console.log(
    `fight length: exchanges mean ${mean(t.exchanges).toFixed(1)} p90 ${pct(t.exchanges, 90)} | minutes mean ${mean(t.minutes).toFixed(1)}`
  );
  console.log(
    'end causes: ' +
      Object.entries(t.by)
        .sort((a, b) => b[1] - a[1])
        .map(([k, v]) => `${k} ${((100 * v) / t.fights).toFixed(1)}%`)
        .join('  ')
  );
  console.log('per-style winner hits-to-win (mean / n):');
  for (const s of Object.keys(t.perStyleWinnerHits).sort()) {
    const xs = t.perStyleWinnerHits[s]!;
    console.log(
      `  ${s.padEnd(16)} ${mean(xs).toFixed(1)}  n=${xs.length}  hp~${t.hpSamples[s] ?? '?'}`
    );
  }
}

// ── FLAT fixture ────────────────────────────────────────────────────────────
{
  const STD = { ST: 15, CN: 15, SZ: 15, WT: 15, WL: 15, SP: 15, DF: 15 };
  const mk = (style: FightingStyle, id: string) =>
    makeComputedWarrior(STD, style, { id: id as never, name: id, fame: 0, age: 20 });
  const t = row();
  const styles = Object.values(FightingStyle) as FightingStyle[];
  for (const [ia, a] of styles.entries())
    for (const [id, d] of styles.entries()) {
      const wA = mk(a, `A_${a}`);
      const wD = mk(d, `D_${d}`);
      for (let i = 0; i < 40; i++) {
        const o = simulateFight({
          planA: defaultPlanForWarrior(wA),
          planD: defaultPlanForWarrior(wD),
          warriorA: wA,
          warriorD: wD,
          providedRng: (ia * 10 + id) * 100000 + i * 7919 + 42,
          weather: 'Clear',
          headless: true,
        });
        harvest(t, o, a, d, wA.derivedStats?.hp ?? 0, wD.derivedStats?.hp ?? 0);
      }
    }
  report('FLAT fixture (all-15s)', t);
}

// ── SNAP world population ───────────────────────────────────────────────────
const files = process.argv.slice(2);
if (files.length) {
  type Entry = { w: Warrior; personality: string; philosophy: string };
  const pool: Entry[] = files.flatMap((f) => JSON.parse(readFileSync(f, 'utf8')) as Entry[]);
  for (const e of pool) Object.assign(e.w, computeWarriorStats(e.w.attributes, e.w.style));
  const N = Number(process.env.PROBE_FIGHTS ?? 12000);
  const rng = new SeededRNG(99);
  const t = row();
  for (let i = 0; i < N; i++) {
    const A = pool[Math.floor(rng.next() * pool.length)]!;
    const D = pool[Math.floor(rng.next() * pool.length)]!;
    if (A === D || A.w.stableId === D.w.stableId) continue;
    const pA = aiPlanForWarrior({
      w: A.w,
      personality: A.personality as never,
      philosophy: A.philosophy,
      opponentStyle: D.w.style,
    });
    const pD = aiPlanForWarrior({
      w: D.w,
      personality: D.personality as never,
      philosophy: D.philosophy,
      opponentStyle: A.w.style,
    });
    const o = simulateFight({
      planA: pA,
      planD: pD,
      warriorA: A.w,
      warriorD: D.w,
      providedRng: i * 7919 + 13,
      weather: 'Clear',
      headless: true,
    });
    harvest(t, o, A.w.style, D.w.style, A.w.derivedStats?.hp ?? 0, D.w.derivedStats?.hp ?? 0);
  }
  report('SNAP world population', t);
}
