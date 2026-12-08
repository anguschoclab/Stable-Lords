/**
 * Offer-funnel diagnostic — measures the flow of bout offers to the player
 * stable across dominance bands: which channel supplies them, whose gates
 * they survive, why rivals decline, how often opponents repeat, and how
 * newly minted rival stables' power compares to the living world.
 *
 * The instrument for the rival-AI remediation campaign (Phase 0). Runs the
 * council autopilot so the player stable develops realistically, in two
 * scenarios:
 *
 *   council — a natural autopilot player (baseline world)
 *   elite   — a forced-dominant player: the starting roster is overwritten
 *             with high-attribute veterans with winning career records, so
 *             the Dominant band is populated from the first weeks
 *
 *   bun run scripts/offer-funnel-diag.ts [weeks=200] [seed=12345] [scenario=elite|council|both]
 *
 * Writes scripts/out/offer-funnel-<scenario>-s<seed>.json and prints a
 * console summary. The reduction logic lives in
 * src/engine/analytics/offerFunnel.ts (unit-tested); this file is the driver.
 */
import { runSimulation } from './simulation-harness';
import { createFreshState } from '@/engine/factories/gameStateFactory';
import { populateInitialWorld } from '@/engine/core/worldSeeder';
import { applyCouncilDecisions } from '@/engine/advisor/applyCouncilPlan';
import { computeWarriorStats } from '@/engine/warrior/skillCalc';
import {
  createOfferFunnelTracker,
  type FunnelSummary,
  type DominanceBand,
} from '@/engine/analytics/offerFunnel';
import type { GameState, Warrior } from '@/types/state.types';
import { logger } from '@/utils/logger';

const WEEKS = Number(process.argv[2] ?? 200);
const SEED = Number(process.argv[3] ?? 12345);
const SCENARIO = process.argv[4] ?? 'elite';

/** Elite template per roster slot — strong but plausible veteran builds. */
const ELITE_ATTRS = [
  { ST: 21, CN: 13, SZ: 12, WT: 17, WL: 21, SP: 13, DF: 11 },
  { ST: 17, CN: 15, SZ: 10, WT: 19, WL: 19, SP: 15, DF: 15 },
  { ST: 19, CN: 17, SZ: 14, WT: 15, WL: 21, SP: 11, DF: 13 },
  { ST: 15, CN: 13, SZ: 9, WT: 21, WL: 17, SP: 17, DF: 17 },
];

/**
 * Overwrite the starting player roster with veteran elites: high attributes
 * (recomputed skills/derived stats), a winning career record, and enough
 * fame that acceptance gates and dominance banding engage immediately.
 */
function injectEliteRoster(state: GameState): GameState {
  const roster = state.roster.map((w: Warrior, i: number) => {
    const attrs = ELITE_ATTRS[i % ELITE_ATTRS.length]!;
    const { baseSkills, derivedStats } = computeWarriorStats(attrs, w.style);
    return {
      ...w,
      attributes: { ...attrs },
      baseSkills,
      derivedStats,
      fame: 120 + i * 30,
      career: {
        ...w.career,
        wins: 28 + i * 4,
        losses: 5,
        kills: 2,
      },
    };
  });
  return { ...state, roster, fame: Math.max(state.fame ?? 0, 200) };
}

function buildInitialState(scenario: string, seed: number): GameState {
  const world = populateInitialWorld(createFreshState(seed.toString()), seed);
  return scenario === 'elite' ? injectEliteRoster(world) : world;
}

function median(sorted: number[]): number {
  if (sorted.length === 0) return 0;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[mid] ?? 0)
    : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

function printSummary(scenario: string, seed: number, s: FunnelSummary): void {
  logger.log(`\n═══ OFFER FUNNEL — scenario=${scenario} seed=${seed} weeks=${s.totals.weeks} ═══`);
  for (const band of ['Dominant', 'Moderate', 'Neutral'] as DominanceBand[]) {
    const b = s.bands[band];
    if (b.weeks === 0) continue;
    logger.log(
      `\n[${band}] weeks=${b.weeks} offersCreated=${b.offersCreated} ` +
        `offers/week=${b.offersPerWeek.toFixed(2)} channels=${JSON.stringify(b.byChannel)}`
    );
    logger.log(
      `  outcomes=${JSON.stringify(b.outcomes)} rivalResponses=${JSON.stringify(b.rivalResponses)}` +
        `
  split: intra=${b.intraOffersCreated} cross=${b.crossOffersCreated} ` +
        `crossOutcomes=${JSON.stringify(b.crossOutcomes)} intraFights=${b.intraFights}`
    );
    const reasons = Object.entries(b.rivalReasons).sort((a, z) => z[1] - a[1]);
    if (reasons.length > 0) {
      logger.log(
        `  top decline reasons: ${reasons
          .slice(0, 6)
          .map(([r, n]) => `${r}×${n}`)
          .join(' ')}`
      );
    }
    const deltas = [...b.opponentFameDeltas].sort((a, z) => a - z);
    logger.log(
      `  opponent fame delta: median=${median(deltas).toFixed(0)} n=${deltas.length} ` +
        `| player fights=${b.playerFights} repeatRate=${(b.repeatRate * 100).toFixed(0)}% ` +
        `uniqueOpponents=${b.uniqueOpponents}`
    );
  }
  if (s.mints.length > 0) {
    logger.log(`\n[mints] ${s.mints.length} stables minted:`);
    for (const m of s.mints.slice(0, 12)) {
      const tops = [...m.warriorTots].sort((a, b) => b - a);
      logger.log(
        `  absW${m.absoluteWeek} (seasonal w${m.seasonalWeek}) ${m.stableId.slice(0, 10)}… ` +
          `maxTOT=${Math.max(...m.warriorTots)} meanTOT=${(m.warriorTots.reduce((x, y) => x + y, 0) / m.warriorTots.length).toFixed(0)} ` +
          `vs worldMedian=${m.worldMedianTot} spread=${tops.slice(0, 3).join('/')}`
      );
    }
  }
  const curve = s.powerCurve.filter((_, i) => i % 25 === 0);
  logger.log(
    `\n[power curve] world median attribute total: ` +
      curve.map((p) => `absW${p.absoluteWeek}/sw${p.seasonalWeek}=${p.medianTot}`).join(' ')
  );
  logger.log(
    `\nSUMMARY ${scenario} s${seed}: dominantWeeks=${s.bands.Dominant.weeks} ` +
      `dominantOffers/wk=${s.bands.Dominant.offersPerWeek.toFixed(2)} ` +
      `dominantRepeat=${(s.bands.Dominant.repeatRate * 100).toFixed(0)}% mints=${s.mints.length}`
  );
}

async function runScenario(scenario: string, seed: number): Promise<FunnelSummary> {
  const tracker = createOfferFunnelTracker();
  const initialState = buildInitialState(scenario, seed);
  await runSimulation({
    weeks: WEEKS,
    seed,
    logFrequency: 50,
    initialState,
    playerDecisions: applyCouncilDecisions,
    onWeek: (state) => tracker.observe(state),
  });
  const s = tracker.summary();
  printSummary(scenario, seed, s);

  const fs = await import('fs');
  const path = await import('path');
  const outDir = path.join(process.cwd(), 'scripts', 'out');
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, `offer-funnel-${scenario}-s${seed}.json`);
  fs.writeFileSync(
    outFile,
    JSON.stringify({ meta: { scenario, seed, weeks: WEEKS }, ...s }, null, 2)
  );
  logger.log(`\nwrote ${outFile}`);
  return s;
}

const scenarios = SCENARIO === 'both' ? ['council', 'elite'] : [SCENARIO];
for (const sc of scenarios) {
  const t0 = Date.now();
  await runScenario(sc, SEED);
  logger.log(`[${sc}] completed in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}
