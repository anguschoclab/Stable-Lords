/**
 * Stable Lords — Meta Drift System
 * Styles gain or lose effectiveness based on arena-wide outcomes.
 */
import { FightingStyle } from '@/types/shared.types';
import type { FightSummary } from '@/types/combat.types';
import { clamp } from '@/utils/math';

/**
 * Style meta type.
 */
export type StyleMeta = Record<FightingStyle, number>; // -10 to +10 drift

/**
 * Creates a default style meta object with all drifts set to 0.
 *
 * @returns A fresh StyleMeta object
 */
export function createDefaultMeta(): StyleMeta {
  const meta = {} as StyleMeta;
  for (const style of Object.values(FightingStyle)) {
    meta[style] = 0;
  }
  return meta;
}

/**
 * Recalculate style meta from fight history.
 * Winning styles drift positive, losing styles drift negative.
 */
export function computeMetaDrift(history: FightSummary[], window = 20): StyleMeta {
  return metaFromFights(history.slice(-window));
}

/**
 * Week-windowed meta (item 6c-window): accumulate every fight in the last
 * `weeks` weeks (inclusive of the current week), so the sample scales with
 * real arena volume instead of a fixed 20-bout tail. The tail is noise-
 * dominated — a fraction of one week's action — while the AI consumption
 * layers (6a draft, 6b planning) treat drift as signal. Week-bounded
 * accumulation smooths transients without lagging true trends by months.
 */
export function computeMetaDriftByWeeks(
  history: FightSummary[],
  weekNow: number,
  weeks = 3
): StyleMeta {
  const cutoff = weekNow - weeks + 1;
  return metaFromFights(
    history.filter((f) => ((f as { absoluteWeek?: number }).absoluteWeek ?? f.week) >= cutoff)
  );
}

/** Shared accumulation core — win/loss tally → normalized -10..+10 drift. */
function metaFromFights(recent: FightSummary[]): StyleMeta {
  const meta = createDefaultMeta();

  const wins: Record<string, number> = {};
  const losses: Record<string, number> = {};

  for (const f of recent) {
    if (f.winner === 'A') {
      wins[f.styleA] = (wins[f.styleA] ?? 0) + 1;
      losses[f.styleD] = (losses[f.styleD] ?? 0) + 1;
    } else if (f.winner === 'D') {
      wins[f.styleD] = (wins[f.styleD] ?? 0) + 1;
      losses[f.styleA] = (losses[f.styleA] ?? 0) + 1;
    }
  }

  for (const style of Object.values(FightingStyle)) {
    const w = wins[style] ?? 0;
    const l = losses[style] ?? 0;
    const total = w + l;
    if (total === 0) continue;
    // Drift = normalized win rate shifted to -10..+10
    const winRate = w / total;
    meta[style] = Math.round((winRate - 0.5) * 20);
    meta[style] = clamp(meta[style], -10, 10);
  }

  return meta;
}

/**
 * Lagged meta snapshots in a single pass over history (item 6b): lag N is
 * the meta as of N weeks before `weekNow`. Hoisted here so neither the bout
 * pipeline stage nor the pool sync path scans arenaHistory inside a loop —
 * one pass buckets the prefix fights, then each lag computes over its prefix.
 */
export function computeLaggedMetas(
  history: FightSummary[],
  weekNow: number,
  lags: readonly number[] = [1, 2]
): Record<number, StyleMeta> {
  const sorted = [...lags].sort((a, b) => b - a);
  const cutoffs = sorted.map((lag) => weekNow - lag);
  const buckets = cutoffs.map(() => [] as FightSummary[]);
  for (const f of history) {
    const fw = (f as { absoluteWeek?: number }).absoluteWeek ?? f.week;
    for (let i = 0; i < cutoffs.length; i++) {
      if (fw <= cutoffs[i]!) buckets[i]!.push(f);
    }
  }
  const out: Record<number, StyleMeta> = {};
  for (let i = 0; i < sorted.length; i++) {
    out[sorted[i]!] = computeMetaDrift(buckets[i]!);
  }
  return out;
}
