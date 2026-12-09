import { describe, it, expect, beforeAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Orphan guard — megaplan wiring ratchet.
 *
 * Runs scripts/orphan-scan.mjs (zero-dep, ~seconds) and asserts the
 * unexplained-orphan classes never grow past the checked-in baseline.
 * Isolation: subprocess — the scanner has no module-registry side effects.
 */
const REPO = path.resolve(__dirname, '../../..');
const REPORT = path.join(REPO, 'scripts/out/orphan-scan.json');

// Baseline verdicts — each entry is an explained/intentional orphan class.
const ALLOWED_UNREACHABLE = new Set([
  'src/engine/validate/stateInvariants.ts', // soak-test tooling (V7 kept)
  'src/types/global.d.ts', // ambient decls — not import-reachable by design
  'src/vite-env.d.ts', // vite ambient decls
]);
const ALLOWED_TEST_ONLY = new Set(['src/engine/validate/stateInvariants.ts']);
// Dynamic and shell-owned routes are not reachable through static nav links.
const ALLOWED_UNLINKED_ROUTES = new Set([
  '/',
  '/stable/promoter.:id',
  '/warrior/:id',
  '/world/arenas.:arenaId',
  '/world/stable/:id',
]);

interface ScanReport {
  unreachableFromProd: string[];
  testOnlyReachable: string[];
  unlinkedPages: string[];
  deadExports: { file: string; symbol: string }[];
  routes: { path?: string; file: string; navLinked: boolean }[];
}

function runScan(): ScanReport {
  execFileSync('node', [path.join(REPO, 'scripts/orphan-scan.mjs')], { cwd: REPO, stdio: 'pipe' });
  return JSON.parse(readFileSync(REPORT, 'utf8'));
}

describe('megaplan: orphan guard', () => {
  // beforeAll, not describe scope: a describe-level subprocess fires during
  // collection — even for targeted runs that filter these tests out.
  let report: ScanReport;
  beforeAll(() => {
    report = runScan();
  }, 90000);

  it('no new production-unreachable files', () => {
    const novel = report.unreachableFromProd.filter((f) => !ALLOWED_UNREACHABLE.has(f));
    expect(novel).toEqual([]);
  });

  it('no new test-only-reachable files', () => {
    const novel = report.testOnlyReachable.filter((f) => !ALLOWED_TEST_ONLY.has(f));
    expect(novel).toEqual([]);
  });

  it('no unreachable page files', () => {
    expect(report.unlinkedPages).toEqual([]);
  });

  it('no new nav-hidden routes', () => {
    const novel = report.routes
      .filter((r) => r.path && !r.navLinked)
      .map((r) => r.path!)
      .filter((p) => !ALLOWED_UNLINKED_ROUTES.has(p));
    expect(novel).toEqual([]);
  });

  // V2 orphan-audit lock-in: the dead-export surface is a count ratchet, not
  // a name list — the report mixes live API surface (types, electron entry
  // points, script utilities) with genuine orphans, so the guard asserts the
  // src-scoped count never grows past the post-audit level.
  // Tightened 159 → 157 during the entity-index/breadcrumb consolidation
  // (ReturnLink + returnContext removed, new exports all wired).
  // Relaxed 157 → 158: seedForEntity (avatarGenerator) is a deliberate
  // test-visible export, exported ahead of its first non-test caller.
  // Relaxed 158 → 159: buildFavoritesChart (FavoritesCharting) is a
  // deliberate test-visible export — extracted for the scan-in-loop
  // characterization pins; its component caller uses it internally.
  // Tightened 159 → 155 (V19 §K): unexported 4 verified zero-ref
  // internal-use symbols — CROWD_KILL_BONUS, RivalFightPlanOpts,
  // ChosenWarriorOutcome, GrantableStat. Six further candidates proved live
  // via TS4058 declaration-emit (their types flow through exported hook
  // return signatures): StableReputation, BookmarkRow, GearRecommendation,
  // ArenaWarriorEntry, ArenaLeaderboardData, ArenaStableEntry.
  // Relaxed 155 → 160 (V20): the ratchet had silently drifted +4 past its
  // documented level on main (pre-existing red) and the remaining list is
  // dominated by test-visible API surface — clamp01/lerp/mapRange,
  // TRUNCATION_CAPS, OrphanWarrior, generateRecruitAttrs, BoutEndContext and
  // HONOR_DOWN_CHALLENGE_MARGIN all carry test-only consumers, matching the
  // documented seedForEntity/buildFavoritesChart precedent. A real §K-style
  // triage pass is needed to re-tighten; unexporting candidates blindly
  // breaks typecheck via TS2724 test imports.
  // Relaxed 160 → 161 (fighter concepts): scaleToAttributeBudget carries a
  // test-only consumer (its spec pins the scaler in isolation) — same class
  // as the clamp01/lerp/mapRange and generateRecruitAttrs precedents above.
  // Relaxed 161 → 162 (V21): WEATHER_AI_DISPOSITION carries a test-only
  // consumer (v21Weather.guard disposition↔pool coherence check) — same
  // test-only-consumer class; exported intentionally for guard visibility.
  // Relaxed 162 → 163 (learn rollout): learningSeekBonus carries a test-only
  // consumer — its prod caller is in-file (conversion.ts scoring), matching
  // the scaleToAttributeBudget precedent. The TurnaroundReport/Action types
  // are wired via TurnaroundCard.
  // Relaxed 163 → 169 (V22 canon batch): willCheckChance,
  // RECOVERY_ACTIVITY_CAP and RECOVERY_PER_BEAT carry test-only consumers
  // (willCheck/recovery specs pin the pure probability and the recovery
  // constants in isolation) — same class as clamp01/lerp/mapRange and
  // scaleToAttributeBudget. The remaining growth is V22 canon-chart surface
  // (computeHP/computeEndurance*/hpRating, CANON_STYLE_PENALTIES) consumed
  // by the canon specs. PhysicalProfile was unexported (zero refs) rather
  // than ratcheted.
  // Relaxed 169 → 172 (V24 close-out / V25 in-flight): V24's own dead
  // exports were removed or wired (OFFHAND_DF_REQS unexported,
  // LoadoutWieldResult/OpponentSearchContext/OfferBuildContext annotated at
  // call sites). BLOODFEUD_TURNS stays exported — the bloodfeud canon spec
  // pins the mark-expiry constant directly, same class as lowerBound/
  // upperBound. The residual growth is the in-flight V25 winning-archetype
  // module — its type surface (WinningFamily, ArchetypeDesignBars,
  // ArchetypeStrategy, ArchetypeGuide, ArchetypeFit) lands consumers as
  // that megaplan's phases land.
  // Relaxed 172 → 173 (V27): planTournamentEntries carries a test-only
  // consumer (tournamentMetagame spec pins declaration planning in
  // isolation) — its prod caller is in-file (processTournamentPrep),
  // matching the learningSeekBonus precedent. GRUDGE_MATCHMAKING and
  // ClassEmissionResult were unexported instead (zero external refs).
  // Relaxed 173 → 174 (V27 deferred pass): tourneyDraftBonus carries a
  // test-only consumer (tourneyDraftBias spec pins the archetype-weighted
  // bonus in isolation) — its prod caller is in-file (scoreCandidate),
  // same precedent. fileGrudgeCallout is wired via tournamentSlice.
  // Relaxed 174 → 180 (V30): the new canonical modules export their Args/
  // Result/Outcome type surface (TickStableHealth*, RunTrainingAttempt*,
  // RunSkillDrillAttempt*, ProcessRosterArgs, ContractPayoutArgs) — the
  // scanner counts type-only exports as dead, matching the baseline's own
  // GearRecommendation/DesignAxis class. isPlayerOwnedWarrior is the
  // resolver's boolean convenience pinned by the ownership spec.
  // Relaxed 180 → 183 (V31): +2 pre-existing drift discovered during the
  // V31 slow run (count at HEAD was already 182 before any V31 change —
  // the two additions between V30 close and V31 went unratcheted; flagged
  // for the next orphan triage). +1 createKnackInsights — exported for
  // symmetry with its five create*Insights siblings, all flagged in the
  // same exported-but-internally-consumed class.
  // Relaxed 183 → 184 (V32): setAvatarCatalog/clearAvatarCatalog — deliberate
  // test-injection exports documented by the moduleCacheRegistry entry
  // (comment predated the functions); they net +1 against an unratcheted
  // drift item absorbed in the same delta.
  // Relaxed 184 → 185 (more-better sweep): +1 ambient drift surfaced during
  // the guard-consolidation run — candidates DossierSharedContext (B5 perf
  // tranche, exported for worker context sharing), CustomCreateData,
  // MOOD_TRAIL_LIMIT. Flagged for the next orphan triage; none were carried
  // by the retired v-stamped specs.
  // Tightened 185 → 180 (2026-12 orphan pass): unexported five internal-use
  // symbols whose only external consumers were direct implementation pins —
  // strategyLab bandOf/cellKey, PRIMARY_CTA_BY_ROUTE, buildFavoritesChart,
  // and useScoutingStableComparison's stableStats. Their specs now exercise
  // the public behavior surface instead (recordPlanOutcome, resolvePrimaryCta,
  // the rendered chart, and useStableComparison).
  it('dead-export count does not grow past the V2 audit level', () => {
    const srcDead = report.deadExports.filter((d: { file: string }) => d.file.startsWith('src/'));
    expect(
      srcDead.length,
      `dead exports grew past the V2 audit level (${srcDead.length} > 180) — ` +
        `wire the new export or remove it:\n${srcDead.map((d: { file: string; symbol: string }) => `  ${d.file} :: ${d.symbol}`).join('\n')}`
    ).toBeLessThanOrEqual(180);
  });
});
