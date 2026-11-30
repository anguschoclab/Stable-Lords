/**
 * Merged guard spec — union of the version-stamped sources listed below.
 *   - v12Dedup.guard.test.ts
 *   - v18Dedup.guard.test.ts
 *   - v19Dedup.guard.test.ts
 * Purely mechanical rows moved to invariants.baseline.json; what remains
 * here needs code (dynamic imports, fixture imports, regex drains).
 */
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { REPO, candidateExists, fileExists, fileText, occurrences } from './_probeHelpers';
import { ZERO_WARRIOR_FIELDS } from '@/test/_fixtures/statWarrior';

// ── from v12Dedup.guard.test.ts ──

/**
 * MEGAPLAN-V12 duplication-consolidation spec (authored test-first, live since Phase 4):
 *
 * Verdicted DEDUPE clusters from MEGAPLAN_V12_FINDINGS.md section A1 — each
 * asserts the shared abstraction exists and honors the contract that made the
 * duplicates identical. Behavioral asserts use dynamic import so failures are
 * clean assertion reds, not module-resolution crashes (v11Dedup precedent).
 */

describe('megaplan V12: duplicate consolidation', () => {
  it('D1: a shared fresh-warrior defaults helper exists and returns fresh objects (no aliasing)', async () => {
    const found = candidateExists([
      'src/engine/factories/warriorDefaults.ts',
      'src/engine/factories/newWarriorDefaults.ts',
      'src/engine/warrior/warriorDefaults.ts',
    ]);
    expect(found, 'no shared fresh-warrior defaults module found').toBe(true);

    for (const p of [
      'src/engine/factories/warriorDefaults.ts',
      'src/engine/factories/newWarriorDefaults.ts',
      'src/engine/warrior/warriorDefaults.ts',
    ]) {
      if (!fileExists(p)) continue;
      const mod = await import(path.join(REPO, p));
      const make = mod.newWarriorDefaults ?? mod.default;
      expect(typeof make, `${p} must export newWarriorDefaults()`).toBe('function');
      const a = make();
      const b = make();
      // Canonical zero-state contract (pinned by warriorFactory.test.ts).
      expect(a).toMatchObject(ZERO_WARRIOR_FIELDS);
      // Variation point: each call must mint fresh containers — a shared const
      // would alias mutable arrays across warriors.
      a.titles.push('x');
      a.career.wins = 9;
      expect(b.titles).toEqual([]);
      expect(b.career.wins).toBe(0);
    }
  });

  it('D2: PendingResolutionDataSchema has a single home consumed by gameStateSchema', () => {
    const fight = fileText('src/schemas/fightSchemas.ts');
    const game = fileText('src/schemas/gameStateSchema.ts');
    expect(
      /export const PendingResolutionDataSchema/.test(fight),
      'PendingResolutionDataSchema not exported from fightSchemas.ts'
    ).toBe(true);
    expect(
      /PendingResolutionDataSchema/.test(game),
      'gameStateSchema.ts does not consume the shared schema'
    ).toBe(true);
  });

  it('D3: a shared trainer-bonus→mods mapping exists with the canonical math', async () => {
    const candidates = [
      'src/engine/trainers/combatMods.ts',
      'src/engine/trainers/trainerMods.ts',
      'src/engine/trainers/trainers.ts',
    ];
    const found = candidates.find(fileExists);
    expect(found, 'no trainers-domain module found').toBeTruthy();
    const text = fileText(found!);
    expect(
      /export (function|const) trainerBonusToMods/.test(text) ||
        candidates.filter((p) => p !== found && fileText(p).includes('trainerBonusToMods')).length >
          0,
      'trainerBonusToMods not found in trainers domain'
    ).toBe(true);
  });

  it('D4: crestGenerator tier tables derive from (or stay inside) canonical FIELD_TYPES', async () => {
    const { FIELD_TYPES } = await import(path.join(REPO, 'src/types/enumSources.ts'));
    const gen = fileText('src/engine/crest/crestGenerator.ts');
    // Property guard (green now and post-refactor): every field-type literal
    // referenced by the generator must be a canonical FIELD_TYPES member.
    const literals = new Set(
      [...gen.matchAll(/'([a-z-]+)'/g)].flatMap((m) => (m[1] ? [m[1]] : []))
    );
    const fieldLike = [...literals].filter((l) =>
      [
        'solid',
        'fess',
        'pale',
        'bend',
        'bend-sinister',
        'chevron',
        'chevron-inverted',
        'cross',
        'saltire',
        'per-pale',
        'per-fess',
        'pale-environ',
        'gyronny',
        'quarterly',
      ].includes(l)
    );
    for (const l of fieldLike) {
      expect(
        (FIELD_TYPES as readonly string[]).includes(l),
        `crestGenerator references non-canonical field type '${l}'`
      ).toBe(true);
    }
    // The canonical member list is the single source: crest.types.ts must
    // derive FieldType from FIELD_TYPES (tier tables remain ordered design
    // data — weight-roll pick order is load-bearing).
    const crestTypes = fileText('src/types/crest.types.ts');
    expect(
      /typeof FIELD_TYPES/.test(crestTypes),
      'FieldType union must derive from canonical FIELD_TYPES'
    ).toBe(true);
  });

  it('D5: favoredName has a single home shared by both bout-viewer panels', () => {
    const found = candidateExists([
      'src/components/bout-viewer/favoredName.ts',
      'src/components/bout-viewer/utils.ts',
      'src/components/bout-viewer/favoredName.tsx',
    ]);
    expect(found, 'no shared favoredName module under components/bout-viewer/').toBe(true);
  });

  it('D6: a shared selectable-row/card primitive exists', () => {
    const found = candidateExists([
      'src/components/ui/SelectableRow.tsx',
      'src/components/ui/SelectableCard.tsx',
      'src/components/scouting/SelectableRow.tsx',
      'src/components/scouting/selectableRow.tsx',
    ]);
    expect(found, 'no shared selectable-row primitive found').toBe(true);
  });

  it('D7: a shared icon tab-strip primitive exists', () => {
    const found = candidateExists([
      'src/components/ui/IconTabStrip.tsx',
      'src/components/ui/TabStrip.tsx',
      'src/components/ui/iconTabStrip.tsx',
    ]);
    expect(found, 'no shared icon tab-strip primitive found').toBe(true);
  });

  it('D8: a shared JSON file-input reader exists (ImportExport/Mods scaffold)', () => {
    const text =
      fileText('src/lib/importExport.ts') +
      fileText('src/utils/importExport.ts') +
      fileText('src/utils/fileInput.ts') +
      fileText('src/utils/fileUtils.ts');
    expect(
      /export (function|const) (readJsonFileInput|readFileInput|readJsonUpload)/.test(text),
      'no shared file-input JSON reader found in lib/ or utils/'
    ).toBe(true);
  });

  it('D9: a shared tooltip-badge primitive exists', () => {
    const found = candidateExists([
      'src/components/ui/TooltipBadge.tsx',
      'src/components/stable/TooltipBadge.tsx',
      'src/components/ui/StatBadge.tsx',
    ]);
    expect(found, 'no shared tooltip-badge primitive found').toBe(true);
  });

  it('D10: expandable-bar toggle a11y is shared (hook or component)', () => {
    const found =
      candidateExists([
        'src/hooks/useToggleKeydown.ts',
        'src/hooks/useToggleBarKeydown.ts',
        'src/hooks/useToggleBarProps.ts',
        'src/components/ui/ExpandableBarHeader.tsx',
      ]) ||
      /useToggleKeydown|useToggleBarKeydown|useToggleBarProps|ExpandableBarHeader/.test(
        fileText('src/components/arena/MiniCombatLog.tsx')
      );
    expect(found, 'no shared expandable-bar toggle handling found').toBe(true);
  });
});

// ── from v18Dedup.guard.test.ts ──

/**
 * MEGAPLAN-V18 test-tier deduplication spec (authored test-first).
 *
 * Verdicted DEBT clusters from MEGAPLAN_V18_FINDINGS §D — each asserts the
 * shared abstraction exists and honors the contract that made the clones
 * identical (v12Dedup precedent: existence probes + file-text contracts;
 * dynamic import so failures are clean assertion reds).
 *
 * The live-ledger invariant in duplication.guard.test.ts is the per-pair
 * teeth: every DEBT pair must drain or be re-registered — these specs pin
 * the *shared homes* the pairs drain into.
 */

const CW = 'src/test/engine/ai/workers/competitionWorker';

describe('megaplan V18: test-tier deduplication', () => {
  it('D1: shared competitionWorker eval-harness + dominant-rankings fixture exist — MEGAPLAN-D1', async () => {
    const found = candidateExists([
      `${CW}/_helpers.ts`,
      `${CW}/helpers.ts`,
      'src/test/_fixtures/competitionWorker.ts',
    ]);
    expect(found, 'no shared competitionWorker eval harness found').toBe(true);
    const fixtureText =
      fileText('src/test/_fixtures/factories.ts') +
      fileText('src/test/_fixtures/rankings.ts') +
      fileText('src/test/_fixtures/competitionWorker.ts');
    expect(
      /makeDominantRankings|dominantRankings/.test(fixtureText),
      'no shared dominant-rankings fixture found'
    ).toBe(true);
    const mod = await import(path.join(REPO, 'src/test/_fixtures/factories.ts')).catch(() => null);
    expect(mod, 'factories module must import').not.toBeNull();
  });

  it('D2: warrior wrapper clones repointed — no per-file createMockWarrior/makeWarrior-wrap literals — MEGAPLAN-D2', () => {
    const offenders = [
      'src/test/hooks/useActiveRoster.test.ts',
      'src/test/hooks/useAtRiskWarriors.test.ts',
      'src/test/hooks/useCoachTip.test.ts',
      'src/test/hooks/useShallowMemoization.test.ts',
      'src/test/engine/bout/planDefaults.test.ts',
      'src/test/engine/pipeline/impactMergeOrder.test.ts',
      'src/test/engine/pipeline/rivalMapStaleness.test.ts',
      'src/test/components/warrior/WarriorHeroHeader.test.tsx',
      'src/test/pages/WarriorDetail.test.tsx',
      'src/test/components/WarriorDossier.test.tsx',
      'src/test/components/warrior/dossier/WarriorDossierHeader.test.tsx',
    ].filter((f) => /createMockWarrior|makeWarrior\s*=\s*\(overrides/.test(fileText(f)));
    expect(offenders, 'local warrior-factory wrappers still inline').toEqual([]);
  });

  it('D3: zero-state GameState literal tails repointed to makeGameState — MEGAPLAN-D3', () => {
    const re = /scoutReports:\s*\[\],\s*\n\s*restStates:\s*\[\]/g;
    const offenders = [
      'src/test/engine/core/warriorCollection.test.ts',
      'src/test/engine/training/training.test.ts',
      'src/test/hooks/useRivalries.test.ts',
      'src/test/engine/matchmaking/schedulingAssistant.test.ts',
    ].filter((f) => occurrences([f], re) > 0);
    expect(offenders, 'zero-state GameState literals still inline').toEqual([]);
  });

  it('D4: ArenaTitle literals + title() clones repointed to makeArenaTitle — MEGAPLAN-D4', () => {
    const re = /noContenderStreak:\s*0,\s*\n\s*declinedContenders:\s*\{\}/g;
    const offenders = [
      'src/test/engine/championship/championsTournament.test.ts',
      'src/test/engine/validate/stateInvariants.test.ts',
      'src/test/pages/ArenaCircuit.test.tsx',
      'src/test/engine/ai/intentEngine.crown.test.ts',
      'src/test/engine/aging.test.ts',
      'src/test/engine/ai/retirementTiming.test.ts',
      'src/test/engine/ai/rosterCulling.test.ts',
      'src/test/integration/autosimCouncil.crown.test.ts',
      'src/test/integration/championshipAdvanceWeek.slow.test.ts',
      'src/test/engine/stats/simulationMetrics.championship.test.ts',
    ].filter((f) => occurrences([f], re) > 0);
    expect(offenders, 'ArenaTitle literals still inline').toEqual([]);
  });

  it('D5: statWarrior-shaped warrior literals repointed — MEGAPLAN-D5', () => {
    const re =
      /career:\s*\{\s*wins:\s*0,\s*losses:\s*0,\s*kills:\s*0\s*\},\s*\n\s*champion:\s*false,\s*\n\s*status:\s*'Active'/g;
    const offenders = [
      'src/test/engine/strategyValidator.test.ts',
      'src/test/engine/bout/boutProcessorService.test.ts',
      'src/test/state/slices/rosterSlice.test.ts',
      'src/test/components/PlanBuilder.test.tsx',
      'src/test/megaplan/v12Dedup.guard.test.ts',
      'src/test/engine/aging/veteranCompensation.test.ts',
      'src/test/engine/economy/idleStipend.test.ts',
      'src/test/engine/economy/economy.test.ts',
      'src/test/engine/economy/economyScaling.test.ts',
      'src/test/engine/ai/bankruptcyService.test.ts',
      'src/test/engine/advisor/stableCouncilService.test.ts',
    ].filter((f) => occurrences([f], re) > 0);
    expect(offenders, 'statWarrior literals still inline').toEqual([]);
  });

  it('D6: inline react-router mocks repointed to _mocks/routerLink — MEGAPLAN-D6', () => {
    const offenders = [
      'src/test/components/dashboard/CouncilBriefingWidget.test.tsx',
      'src/test/pages/Advisor.test.tsx',
      'src/test/components/widgets/PreAdvanceChecklist.test.tsx',
      'src/test/components/layout/LeftNav.test.tsx',
      'src/test/routes/stable-routes.test.tsx',
      'src/test/routes/world-routes.test.tsx',
      'src/test/components/WarriorLeaderboardVirtualized.test.tsx',
      'src/test/components/WarriorLeaderboardVirtualizedBranch.test.tsx',
    ].filter((f) => {
      const t = fileText(f);
      const mocks = (t.match(/vi\.mock\('@tanstack\/react-router'/g) ?? []).length;
      const shared = (t.match(/__SHARED_MOCKS\.routerLink/g) ?? []).length;
      return mocks > shared; // a vi.mock factory not repointed to the shared module
    });
    expect(offenders, 'inline react-router mocks still inline').toEqual([]);
  });

  it('D7: shared component-mock entries exist in __SHARED_MOCKS and boilerplate sites repointed — MEGAPLAN-D7', () => {
    const sm = fileText('src/test/_setup/sharedMocks.ts');
    for (const key of ['uiBadge', 'paperDoll', 'sonner', 'workerProxy', 'orphanPool']) {
      expect(sm, `__SHARED_MOCKS missing ${key}`).toContain(key);
    }
  });

  it('D8: shared determinism harness exists (run-twice + compare) — MEGAPLAN-D8', () => {
    const text =
      fileText('src/test/_helpers/determinism.ts') +
      fileText('src/test/_fixtures/determinism.ts') +
      fileText('src/test/engine/combat/_helpers.ts');
    expect(
      /expectDeterministic|runDeterministically|simulateDeterministically/.test(text),
      'no shared determinism harness found'
    ).toBe(true);
  });

  it('D9: shared stubbed weather-roll helper exists — MEGAPLAN-D9', () => {
    const text =
      fileText('src/test/_fixtures/weather.ts') +
      fileText('src/test/_helpers/weather.ts') +
      fileText('src/test/engine/pipeline/_helpers.ts');
    expect(
      /rollStubbedWeather|rollWeatherWith|stubRngNext/.test(text),
      'no shared stubbed weather-roll helper found'
    ).toBe(true);
  });

  it('D10: offseason specs repointed to makeOffseasonCtx (verbatim ctx literals drained) — MEGAPLAN-D10', () => {
    const re =
      /rosterUpdates:\s*new Map(?:<[^>]*>)?\(\),\s*\n\s*newsletterItems:\s*\[\],\s*\n\s*ledgerEntries:\s*\[\]/g;
    const offenders = [
      'src/test/engine/pipeline/seasonalChaosWeaver.test.ts',
      'src/test/engine/pipeline/seasonalMonolithEvent.test.ts',
      'src/test/engine/pipeline/seasonalDreamweaversMist.test.ts',
      'src/test/engine/pipeline/seasonalPhantomSparring.test.ts',
      'src/test/engine/pipeline/bountifulHarvest.test.ts',
      'src/test/engine/pipeline/seasonalChaosWeaversProphecy.test.ts',
      'src/test/engine/pipeline/seasonalPrismaticGale.test.ts',
    ].filter((f) => occurrences([f], re) > 0);
    expect(offenders, 'verbatim offseason ctx literals still inline').toEqual([]);
  });

  it('D11: fight-summary literals repointed to makeFightSummary — MEGAPLAN-D11', () => {
    const offenders = [
      'src/test/components/awards/Awards.test.tsx',
      'src/test/components/eventLog/EventLog.test.tsx',
      'src/test/engine/impacts/resolveImpacts.test.ts',
      'src/test/engine/storage/truncationBounds.test.ts',
    ].filter(
      (f) =>
        !/makeFightSummary|makeAliceBobFight|makeCarolDaveFight|makeStubFight/.test(fileText(f))
    );
    expect(offenders, 'spec files not repointed to a shared fight-summary factory').toEqual([]);
  });

  it('D12: rival/rivalMap literals repointed to makeRival/makeOwner — MEGAPLAN-D12', () => {
    const re = /rivalMap:\s*new Map\(\[\s*\n?\s*\['rival-/g;
    const offenders = [
      'src/test/engine/ai/boutBidding.test.ts',
      'src/test/engine/ai/boutBiddingIntegration.test.ts',
      'src/test/engine/bout/aiPlanIntegration.test.ts',
      'src/test/engine/core/absoluteWeekRollover.test.ts',
    ].filter((f) => occurrences([f], re) > 0);
    expect(offenders, 'rivalMap literals still inline').toEqual([]);
  });

  it("D13: _fixtures echo clones repointed — Dragon's Hearth player literal drained — MEGAPLAN-D13", () => {
    const re = /stableName:\s*["']Dragon's Hearth["']/g;
    const offenders = [
      'src/test/components/RosterWallAnimation.test.tsx',
      'src/test/components/VirtualizedFallenGrid.test.tsx',
      'src/test/pages/TournamentsError.test.tsx',
      'src/test/pages/AdminTools/hooks/useAdminTools.test.ts',
      'src/test/state/saveSlots.test.ts',
    ].filter((f) => occurrences([f], re) > 0);
    expect(offenders, 'storeState player literals still inline').toEqual([]);
  });

  it('D14: misc cloned helpers extracted — walk crawler, comlink/worker mock, injury + tourney factories — MEGAPLAN-D14', () => {
    const helpers =
      fileText('src/test/_helpers/fsWalk.ts') + fileText('src/test/_fixtures/fsWalk.ts');
    expect(
      /function\* walk|walkTsFiles|listTsFiles/.test(helpers),
      'no shared fs-walk helper found (envSafety/moduleCacheRegistry)'
    ).toBe(true);
    const comlink =
      fileText('src/test/_mocks/workerProxy.ts') + fileText('src/test/_setup/sharedMocks.ts');
    expect(
      /mockWorkerCtor|comlink|Worker/.test(comlink),
      'no shared worker/comlink mock found'
    ).toBe(true);
    const re = /name:\s*'Test Injury'|name:\s*'Torn Muscle'/g;
    const offenders = [
      'src/test/engine/injuries.test.ts',
      'src/test/engine/warriorStatus.test.ts',
      'src/test/engine/advisor/campaignFocusEvaluator.test.ts',
      'src/test/engine/advisor/trainingAdvisor.test.ts',
    ].filter((f) => occurrences([f], re) > 0);
    expect(offenders, 'makeInjury literals still inline').toEqual([]);
  });
});

// ── from v19Dedup.guard.test.ts ──

/**
 * MEGAPLAN-V19 test-tier deduplication spec (authored test-first).
 *
 * Verdicted DEBT clusters from MEGAPLAN_V19_FINDINGS §D — the 70-pair
 * TEST_DEBT_PAIRS ledger drained in five harmonization families (plus a
 * preamble-idiom re-verdict). Each contract asserts the shared home exists
 * and the verbatim offender literals are gone (v18Dedup precedent).
 *
 * The live-ledger invariant in duplication.guard.test.ts is the per-pair
 * teeth: every drained pair must fall off the scan and out of
 * TEST_DEBT_PAIRS — or fail loudly as a stale registration.
 */

const CW_SPECS = [
  `${CW}/desperationGate.test.ts`,
  `${CW}/playerPressure.test.ts`,
  `${CW}/promoterAwareness.test.ts`,
  `${CW}/responseNotes.test.ts`,
  `${CW}/styleMatchupGate.test.ts`,
  `${CW}/venueCounter.test.ts`,
  `${CW}/offerProcessor.test.ts`,
];

describe('megaplan V19: test-tier deduplication', () => {
  it('D15: shared evalOffer harness exists + verbatim evaluateBoutOffer arg-blocks drained — MEGAPLAN-D15', () => {
    const fixture = fileText('src/test/_fixtures/competitionWorker.ts');
    expect(fixture, 'no shared competitionWorker eval harness found').toMatch(
      /export function evalBoutOffer/
    );
    // The cloned verbatim arg-shape (offer/rival/warrior/currentWeek:5/
    // weather:'Clear') drains into the wrapper — per-spec overrides remain.
    const re =
      /offer:\s*\w+,\s*\n\s*rival:\s*\w+,\s*\n\s*warrior:\s*\w+,\s*\n\s*currentWeek:\s*5,\s*\n\s*weather:\s*'Clear'/g;
    const offenders = [
      ...CW_SPECS,
      'src/test/engine/matchmaking/weatherAwareMatchmaking.test.ts',
    ].filter((f) => occurrences([f], re) > 0);
    expect(offenders, 'verbatim evaluateBoutOffer arg-blocks still inline').toEqual([]);
  });

  it('D16: fixture-literal echoes drained — specs repoint to fixture exports — MEGAPLAN-D16', () => {
    const offenders = [
      // bidRoster makeOwner literal tail
      ...[
        'src/test/engine/bout/aiPlanIntegration.test.ts',
        'src/test/engine/pipeline/passes/RivalStrategyPass.slow.test.ts',
      ].filter(
        (f) =>
          occurrences(
            [f],
            /stableName:\s*'Stable',\s*\n\s*fame:\s*100,\s*\n\s*renown:\s*50,\s*\n\s*titles:\s*0,\s*\n\s*personality:\s*'Pragmatic'/g
          ) > 0
      ),
      // ResolutionReveal i18n literal echo — shared i18n fixture instead
      ...['src/test/components/ResolutionReveal.selector.test.tsx'].filter(
        (f) => occurrences([f], /step_gazette:\s*'The Gazette'/g) > 0
      ),
    ];
    expect(offenders, 'fixture literal echoes still inline').toEqual([]);
  });

  it('D17: shared framer-motion mock + dashboard-tab state exist; boilerplate sites repointed — MEGAPLAN-D17', () => {
    expect(
      candidateExists(['src/test/_mocks/framerMotion.tsx', 'src/test/_mocks/framerMotion.ts']),
      'no shared framer-motion passthrough mock'
    ).toBe(true);
    const offenders = [
      'src/test/components/tournaments/TournamentComponents.test.tsx',
      'src/test/components/tournaments/TournamentsReadiness.test.tsx',
    ].filter(
      (f) =>
        occurrences([f], /vi\.mock\('framer-motion'/g) > 0 &&
        !fileText(f).includes('__SHARED_MOCKS.framerMotion')
    );
    expect(offenders, 'inline framer-motion mock factories still inline').toEqual([]);

    // mockStateRef dashboard-tab literal (Brutus/Cassius roster + Wolf Pack
    // rival + Dragon's Hearth player) — cloned across three specs.
    const dashState =
      fileText('src/test/_fixtures/dashboardTabState.ts') +
      fileText('src/test/_fixtures/dashboardTabs.ts');
    expect(dashState, 'no shared dashboard-tab mock state fixture').toMatch(
      /dashboardTab|mockTabState|makeTabState/
    );
    const stateOffenders = [
      'src/test/components/dashboard/BriefingTab.test.tsx',
      'src/test/components/dashboard/GazetteTab.test.tsx',
      'src/test/components/gazette/GazetteArticle.test.tsx',
    ].filter(
      (f) =>
        occurrences([f], /\{\s*id:\s*'w1',\s*name:\s*'Brutus'\s*\}/g) > 0 &&
        occurrences([f], /stableName:\s*'Wolf Pack'/g) > 0
    );
    expect(stateOffenders, 'dashboard-tab mockStateRef literals still inline').toEqual([]);
  });

  it('D18: shared makeVenueWarriorAt + makeFlatWarrior helpers exist; local clones drained — MEGAPLAN-D18', () => {
    const arenaTitle = fileText('src/test/_fixtures/arenaTitle.ts');
    expect(arenaTitle, 'arenaTitle fixture must export the venue-warrior builder').toMatch(
      /export function makeVenueWarrior/
    );
    const wrapperRe = /function\s+(warriorAtArena|venueWarrior)\s*\(/g;
    const wrapperOffenders = [
      'src/test/engine/championship/arenaChampionship.test.ts',
      'src/test/engine/championship/arenaChampionshipPass.test.ts',
      'src/test/engine/advisor/crownBidFocus.test.ts',
      'src/test/engine/advisor/rivalRoles.test.ts',
    ].filter((f) => occurrences([f], wrapperRe) > 0);
    expect(wrapperOffenders, 'local venue-warrior wrappers still inline').toEqual([]);

    const fixtureText =
      fileText('src/test/_fixtures/factories.ts') + fileText('src/test/_fixtures/determinism.ts');
    expect(fixtureText, 'fixtures must export makeFlatWarrior').toMatch(/makeFlatWarrior/);
    const flatRe =
      /attrs:\s*\{\s*ST:\s*15,\s*CN:\s*15,\s*SZ:\s*15,\s*WT:\s*15,\s*WL:\s*15,\s*SP:\s*15,\s*DF:\s*15\s*\}/g;
    const flatOffenders = [
      'src/test/engine/combat/aiIntentTelemetry.test.ts',
      'src/test/engine/narrative/narrationDeterminism.test.ts',
    ].filter((f) => occurrences([f], flatRe) > 1);
    expect(flatOffenders, 'flat-attrs warrior literals still inline').toEqual([]);
  });

  it('D19: shared equipment-loadout fixture exists; verbatim loadout literals drained — MEGAPLAN-D19', () => {
    expect(
      candidateExists([
        'src/test/_fixtures/equipmentLoadout.ts',
        'src/test/_fixtures/equipment.ts',
      ]),
      'no shared equipment-loadout fixture'
    ).toBe(true);
    const loadoutRe =
      /weapon:\s*'longsword',\s*\n\s*armor:\s*'APA',\s*\n\s*shield:\s*'large_shield'/g;
    const loadoutOffenders = [
      'src/test/components/equipment/EncumbranceBar.test.tsx',
      'src/test/engine/combat/equipmentIntegration.test.ts',
    ].filter((f) => occurrences([f], loadoutRe) > 0);
    expect(loadoutOffenders, 'loadout literals still inline').toEqual([]);
  });
});
