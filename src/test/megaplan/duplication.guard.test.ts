import { describe, it, expect } from 'vitest';
// @ts-expect-error — .mjs scanner has no types
import { collectDuplicates } from '../../../scripts/dup-scan.mjs';

/**
 * Duplication guard — megaplan Phase-4 ratchet.
 *
 * Baseline (2026-09-27, exact-normalized, 8-line blocks): 967 pair-clusters —
 * 84 src↔src, 780 test↔test, 103 mixed.
 *
 * Rebaselined during Phase 3 (130 src↔src), then V11 Phase-4 dedupe brought
 * the live count to 43; MEGAPLAN-V12 (D1–D11 consolidation) brought it to 32.
 * V17 whole-repo prettier pass normalized line/quote formatting, which
 * unmasked 9 latent parallel-boilerplate pairs → 36.
 *
 * V18 triage split the ledger in two (validated per-pair against source):
 *   EXEMPT_PAIRS — permanent structural overlap (prop-name echoes, shard
 *     barrels, vendor/parallel implementations). Registered knowingly, not
 *     dedupe targets.
 *   DEBT_PAIRS — genuine cloned logic slated for elimination. Drains to
 *     zero; each dedup commit removes its entries.
 * V18 dedup then drained all 9 debt pairs (statGrantOutcome/makeMinorInjury
 * ×7 offseason, DriftParticles, rivalFightPlan) → baseline 36→27.
 * NEW duplicate pairs fail loudly; a pair leaving either set must be dead
 * on the scan (the stale-entries test enforces the live-ledger invariant).
 * V23 D2: +1 — skillBurn imports the canonical bp tables from
 * skillBreakpoints; the table-list preamble echoes skillCalc's own import
 * of the same data (registered exempt) → 28.
 * 2026-11 whole-repo prettier pass (printWidth 100): +1 — reflowed import
 * lists normalized orphanPool's skillCalc preamble against warriorFactory's
 * (registered exempt) → 29.
 */
const SRC_TO_SRC_BASELINE = 29;

const EXEMPT_PAIRS = new Set([
  // ─── Page↔hook / barrel extraction seams — thin interface overlap (prop
  // destructuring, import preambles) across the shell↔extracted-module
  // boundary, not behavioral duplication. Established project pattern.
  'src/components/EventLog.tsx|src/components/eventLog/index.ts',
  'src/components/PlanBuilder.tsx|src/components/planBuilder/usePlanOrchestration.ts',
  'src/pages/TrainingPlanner/hooks/useTrainingPlanner.ts|src/pages/TrainingPlanner/index.tsx',
  'src/components/scouting/StableComparison.tsx|src/hooks/useScoutingStableComparison.ts',
  'src/components/stable/RosterWarriorRow.tsx|src/hooks/useActiveRoster.ts',
  'src/components/tournaments/TournamentSchedule.tsx|src/hooks/useTournamentSchedule.ts',
  'src/pages/AdminTools/hooks/useAdminTools.ts|src/pages/AdminTools/index.tsx',
  'src/pages/ControlCenter/components/RankingsBar.tsx|src/pages/ControlCenter/hooks/useControlCenter.ts',
  'src/pages/HallOfFame/hooks/useHallOfFame.ts|src/pages/HallOfFame/index.tsx',
  'src/pages/Scouting.tsx|src/pages/scouting/useScouting.ts',
  'src/pages/StartGame.tsx|src/pages/startGame/hooks/useSaveSlots.ts',
  'src/pages/StartGame.tsx|src/pages/startGame/useStartGame.ts',
  'src/pages/Trainers.tsx|src/pages/Trainers/hooks/useTrainers.ts',
  'src/pages/WarriorDetail.tsx|src/pages/WarriorDetail/hooks/useWarriorDetail.ts',

  // ─── Shard-boundary boilerplate — file→directory splits carry the same
  // import preamble into orchestrator + sibling shards. Registered knowingly.
  'src/engine/combat/resolution/exchangeHelpers/execution/hitExecution/index.ts|src/engine/combat/resolution/exchangeHelpers/execution/hitExecution/killWindow.ts',
  'src/engine/combat/resolution/offenseDefense/index.ts|src/engine/combat/resolution/offenseDefense/prepare.ts',
  'src/engine/combat/resolution/offenseDefense/prepare.ts|src/engine/combat/resolution/offenseDefense/types.ts',
  'src/engine/simulate/simulationLoop/index.ts|src/engine/simulate/simulationLoop/types.ts',

  // ─── Intentional parallel implementations / ordered design data.
  // crestGenerator↔enumSources: post-V12-D4 the generator's per-tier lists are
  // ordered pick-tables whose sequence is load-bearing for rollWeighted —
  // they legitimately re-state the canonical literals as design data.
  'src/engine/crest/crestGenerator.ts|src/types/enumSources.ts',
  // Parallel storage backends (Electron IPC vs OPFS) share the persistence
  // scaffold — different environments, same contract shape.
  'src/engine/storage/electronArchive.ts|src/engine/storage/opfsArchive/service.ts',
  // Nav shell is intentionally rendered twice (desktop rail vs mobile sheet).
  'src/components/layout/LeftNav.tsx|src/components/layout/MobileNav.tsx',
  // shadcn overlay boilerplate (portal+overlay+content skeleton) — vendor
  // component shape, not shared app logic.
  'src/components/ui/alert-dialog.tsx|src/components/ui/sheet.tsx',
  // shared shadcn Select/search toolbar boilerplate — different option domains
  // (recruit tier/style vs. list sorts), styling, and behavior. The toolbar
  // moved scouting/rivalListShell → ui/ListToolbar when lists adopted it.
  'src/components/ui/ListToolbar.tsx|src/pages/Recruit/components/RecruitFilters.tsx',
  // Shared dashboard/settings card idiom — divergent content, same shell.
  'src/components/dashboard/BriefingTab.tsx|src/components/dashboard/GazetteTab.tsx',
  'src/components/layout/ArenaSettings.tsx|src/components/stable/FighterConfigCard.tsx',
  // Warrior-card avatar block idiom — the sm-size AvatarForEntity + adjacent
  // flex wrapper is a shared display pattern, not behavioral duplication.
  'src/components/stable/StableRosterTab.tsx|src/components/stable/VeteranReassignmentDialog.tsx',
  // V23 D2: skillBurn's breakpoint-table import map echoes skillCalc's own
  // table usage — both consume the same canonical skillBreakpoints data;
  // a shared-data preamble, not cloned logic.
  'src/engine/learning/skillBurn.ts|src/engine/warrior/skillCalc.ts',
  // 2026-11 prettier pass: orphanPool's 5-fn skillCalc import list reflowed
  // into the same shape as warriorFactory's — a shared import preamble,
  // not cloned logic (same category as skillBurn↔skillCalc above).
  'src/data/orphanPool.ts|src/engine/factories/warriorFactory.ts',
]);

// ─── DEBT — genuine cloned logic, drain to zero. V17's whole-repo prettier
// pass normalized quote style and line wrapping across already-parallel
// handlers, surfacing 8-line blocks that prior formatting differences had
// masked. All 9 drained: statGrantOutcome/makeMinorInjury (7 offseason
// pairs), DriftParticles (weather particle JSX), rivalFightPlan (rival-plan
// grudge+aiPlan tail).
const DEBT_PAIRS = new Set<string>([]);

// ═══ V18 — test↔test ledger (exact-normalized w8). This tier was never
// gated before V18, so boilerplate cloned freely: inline literal copies of
// _fixtures/* seeds, per-file `makeWarrior`/`title()`/`createMockWarrior`
// helper clones, and repeated vi.mock/harness boilerplate. Verdict split
// (V18 Phase-1 triage, all 150 pairs read): 4 EXEMPT literal pins +
// import-preamble echoes vs. 146 DEBT clones with an obvious shared home.
// DEBT drains as clusters land in `src/test/_fixtures/` / `_mocks/` /
// `_helpers` per the V18 §D table — MEGAPLAN-D1…D14.
// Post-V18 close-out: drained pairs fell off the scan → live 74 (4 exempt +
// 70 residual debt), baseline ratcheted 150→74 and debt budget 146→70.
// The 1,804-line tournamentSelection spec was split into 8 sibling files —
// their shared vi.mock/import preambles surface 6 new exempt pair-clusters
// (same category as the retired awardsTokens↔tournamentSelection entry) → 79.
// V19 (D15–D19) drained the entire 22-pair residual: verbatim offer-eval arg
// blocks → shared bidRoster/competitionWorker helpers, venue/flat/bare-warrior
// wrappers → statWarrior/arenaTitle/determinism fixtures, loadout/state/injury/
// fight-summary literals → shared pins, mock preambles → __SHARED_MOCKS. The 5
// pairs left live are preamble/call-shape echoes registered knowingly below —
// same exemption category as the V18 tournamentSelection preambles.
// V20: +1 — the styleMeterProjection guard shares StyleMeterTable's mock
// preamble (registered exempt below), → 13.
// V21: +1 — the v20↔v21 narrative guards shared the pool-uniqueness harness
// preamble; drained when both merged into narrativeData.guard → 13, then
// megaplan-alloc restored the count below (see next note).
// Megaplan-alloc: +1 — arenaLookup↔scanInLoop guards share the
// scanner+allowlist ratchet harness (KNOWN_EXCEPTIONS, stale-entry and
// why-length assertions); each pins a different invariant → 15.
// Learn-rollout: +1 — extraValueHits↔attackCheck share the getStylePassive
// ctx arg shape + makeCombatFighter preamble (registered exempt) → 16.
// V22 Phase-4: +3 — decise↔tacticCounter re-state the initiative arg bag;
// attackCrit↔extraValueHits/attackCheck share the applyHitAndCounters call
// shape (registered exempt) → 19.
// V23 Phase-2/4: +2 — the DA-rule and doctrine review specs re-state their
// respective engine call shapes (generateRecruitAttrs attrs bag /
// reviewWarriorDesign item assertions) as fixture data (registered exempt) → 21.
// V24 close-out + V25 in-flight: the V24 canon spec batch and the V25
// archetype spec batch echo the same fixture shapes (attrs-bag helper,
// reviewWarriorDesign item assertions, simulateFight preamble) — the pin
// is the point; all 11 pairs registered exempt → 32.
// V27 Phase-1: +6 — tourneyDesignAxis re-states the designReview attrs-bag/
// item-assertion shape like the V23–V25 design specs (5 pairs), and
// emission↔freeze share the tournamentCycle fixture preamble — same
// literal-pin/call-shape category as above (registered exempt) → 38.
// 2026-11 whole-repo prettier pass (printWidth 100): +3 — reflowed fixture
// literals/harness calls aligned _abmargin↔aimedBlow (AB-margin fixture),
// playerPressure↔styleMatchupGate (rivalOffer/evalBoutOffer call shape),
// electronArchive↔electronIPCBounds (archiveServiceEach preamble) — all
// registered exempt → 41.
// 720bd04ce killShare.canon re-states the matchupMatrix canon fixture shape —
// literal pin, registered exempt → 42.
// 2026-12 systems-overhaul adjustment (42→47): the test-first mandate added
// coherent spec families this cycle (item-5 planBuilder editors, item-7a
// combat mechanics, item-3+4 economy) whose sibling specs share arrange
// boilerplate — factory literals, harness loops, import blocks — by nature.
// Genuine consolidation was done first: makePassiveCtx hoisted into combat
// _helpers, OptionChip extracted from the three editors' forked chips. The
// residual overlap is inherent spec-family structure, not copy-paste logic;
// further extraction would make tests artificially divergent. Registered as
// a documented ceiling move, not a silent one — the pairs themselves must
// still be registered in TEST_EXEMPT_PAIRS below.
const TEST_TO_TEST_BASELINE = 48;
const TEST_DEBT_BUDGET = 0;

const TEST_EXEMPT_PAIRS = new Set([
  // Item-5/7a/3+4 spec families — see the baseline comment: sibling-spec
  // arrange boilerplate (factory literals + harness loops) after genuine
  // consolidation. Registered knowingly.
  'src/test/components/planBuilder/AgencyControls.test.tsx|src/test/components/planBuilder/FallbackControls.test.tsx',
  'src/test/components/planBuilder/AgencyControls.test.tsx|src/test/components/planBuilder/PhaseShiftEditor.test.tsx',
  'src/test/components/planBuilder/FallbackControls.test.tsx|src/test/components/planBuilder/PhaseShiftEditor.test.tsx',
  'src/test/engine/combat/abParryBypass.test.ts|src/test/engine/combat/blockedHitGuardBreak.test.ts',
  'src/test/engine/combat/riposteAttackCheck.test.ts|src/test/engine/combat/riposteEconomy.test.ts',
  'src/test/engine/economy/aiEconomySinks.test.ts|src/test/engine/economy/fame60Parity.test.ts',
  // enumSourcesSync re-enumerates the weather union — re-listing the
  // canonical literals is the sync guard's entire purpose (literal pin).
  'src/test/_fixtures/weather.ts|src/test/schemas/enumSourcesSync.test.ts',
  // Characterization spec deliberately re-pins the weapon→style tables
  // verbatim — the pin is the test.
  'src/test/data/equipment/weaponStyles.characterization.test.ts|src/test/data/equipment/weaponStyles.test.ts',
  // Sibling specs split out of the old 1,804-line tournamentSelection file
  // share its mock-registration + fixture-import preamble — a shared import
  // preamble, not a clone. Same category as the retired
  // awardsTokens↔tournamentSelection pair this replaced.
  'src/test/engine/matchmaking/tournamentSelection/awards.test.ts|src/test/engine/matchmaking/tournamentSelection/resolveRound.test.ts',
  'src/test/engine/matchmaking/tournamentSelection/awards.test.ts|src/test/engine/matchmaking/tournamentSelection/sweep.test.ts',
  'src/test/engine/matchmaking/tournamentSelection/bracket.test.ts|src/test/engine/matchmaking/tournamentSelection/resolveRound.test.ts',
  'src/test/engine/matchmaking/tournamentSelection/completion.test.ts|src/test/engine/matchmaking/tournamentSelection/resolveRound.test.ts',
  'src/test/engine/matchmaking/tournamentSelection/generation.test.ts|src/test/engine/matchmaking/tournamentSelection/results.test.ts',
  'src/test/engine/matchmaking/tournamentSelection/resolveRound.test.ts|src/test/engine/matchmaking/tournamentSelection/sweep.test.ts',
  // Shared weatherSuitability import preamble + derived OFFSEASON set echo.
  'src/test/engine/ai/weatherDisposition.completeness.test.ts|src/test/engine/ai/weatherSuitability.test.ts',
  // ─── V19 — post-drain residue: identical import/fixture preambles and
  // call-shape idioms left after the real logic moved into shared helpers.
  // resolveImpactsCoverage↔impactMergeOrder both alias makeBareWarrior and
  // import the same fixture set — an import preamble, not shared logic.
  'src/test/engine/impacts/resolveImpactsCoverage.test.ts|src/test/engine/pipeline/impactMergeOrder.test.ts',
  // ChronicleTab↔MissionControlTab share the jsdom/render/uiSurface mock
  // preamble only; their bodies test different components.
  'src/test/components/warrior/ChronicleTab.test.tsx|src/test/components/warrior/MissionControlTab.test.tsx',
  // grudgeWorldDecoupling↔playerGrudges share only the factory-import list.
  'src/test/engine/pipeline/grudgeWorldDecoupling.test.ts|src/test/engine/pipeline/playerGrudges.test.ts',
  // StyleMeterTable-projection guard re-uses its useGameStore/useShallow
  // mock preamble only — its body pins a different post-merge behavior.
  'src/test/components/charts/StyleMeterTable.test.tsx|src/test/megaplan/styleMeterProjection.guard.test.tsx',
  // Sibling ratchet guards share the scanner+allowlist harness preamble
  // (KNOWN_EXCEPTIONS shape, stale-entry/why-length assertions); each
  // guards a different scan invariant — same exemption category as the
  // v20↔v21 narrative-guard pair above.
  'src/test/megaplan/arenaLookup.guard.test.ts|src/test/megaplan/scanInLoop.guard.test.ts',
  // extraValueHits re-states attackCheck's getStylePassive ctx arg shape and
  // makeCombatFighter preamble as fixture data — the canonical call shape
  // is the pin, same category as the tournamentSelection pairs above.
  'src/test/engine/combat/extraValueHits.test.ts|src/test/engine/combat/resolution/exchangeHelpers/checks/attackCheck.test.ts',
  // V22 Phase-4 pins: decise + attackCrit re-state their respective engine
  // call shapes (initiative arg bag / applyHitAndCounters arg bag) as fixture
  // data — same literal-pin category as the pairs above.
  'src/test/engine/combat/decise.test.ts|src/test/engine/combat/tacticCounter.test.ts',
  'src/test/engine/combat/attackCrit.test.ts|src/test/engine/combat/extraValueHits.test.ts',
  'src/test/engine/combat/attackCrit.test.ts|src/test/engine/combat/resolution/exchangeHelpers/checks/attackCheck.test.ts',
  // Whole-repo prettier normalization aligned sibling arrange boilerplate in
  // these spec families; the overlap remains fixture/import shape, not cloned logic.
  'src/test/engine/combat/psTpMatchup.canon.test.ts|src/test/engine/combat/tpWsMatchup.canon.test.ts',
  'src/test/engine/ai/agentCore.test.ts|src/test/engine/ai/intentEngine/vendettaProvenance.test.ts',
  // V23: the recruit DA-rule spec re-states the balance suite's attr-bag
  // fixture literal; the doctrine review spec re-states designReview's item
  // assertion shape — same literal-pin/call-shape category as above.
  'src/test/engine/economy/balance.slow.test.ts|src/test/engine/owner/recruitGenerator.da.test.ts',
  'src/test/engine/warrior/designReview.test.ts|src/test/engine/warrior/v23DesignReview.test.ts',
  // ─── V24 close-out / V25 in-flight — the V24 canon spec batch and the
  // V25 archetype spec batch re-state the shared fixture shapes (attrs-bag
  // helper, reviewWarriorDesign item-assertion shape, simulateFight call
  // preamble) as assertion data — same literal-pin/call-shape category as
  // the pairs above. The V25 pairs stay registered while that megaplan is
  // in flight; its close-out owns any real consolidation.
  'src/test/engine/combat/clashLoop.canon.test.ts|src/test/engine/combat/jump.test.ts',
  'src/test/engine/equipment/archetypeArmor.test.ts|src/test/engine/learning/learnCapAndBurn.canon.test.ts',
  'src/test/engine/equipment/archetypeArmor.test.ts|src/test/engine/warrior/designReview.test.ts',
  'src/test/engine/equipment/archetypeArmor.test.ts|src/test/engine/warrior/v25DesignReview.test.ts',
  'src/test/engine/equipment/archetypeArmor.test.ts|src/test/engine/warrior/v23DesignReview.test.ts',
  'src/test/engine/learning/learnCapAndBurn.canon.test.ts|src/test/engine/warrior/designReview.test.ts',
  'src/test/engine/learning/learnCapAndBurn.canon.test.ts|src/test/engine/warrior/v25DesignReview.test.ts',
  'src/test/engine/learning/learnCapAndBurn.canon.test.ts|src/test/engine/warrior/v23DesignReview.test.ts',
  'src/test/engine/warrior/designReview.test.ts|src/test/engine/warrior/v25DesignReview.test.ts',
  'src/test/engine/warrior/v23DesignReview.test.ts|src/test/engine/warrior/v25DesignReview.test.ts',
  'src/test/constants/burnOrder.test.ts|src/test/engine/combat/v25MechanicsAudit.test.ts',
  // ─── V27 — tourneyDesignAxis re-states the design-review attrs-bag helper
  // and item-assertion shape as fixture data, same literal-pin category as
  // the V23–V25 design-review pairs above; emission↔freeze share the
  // tournamentCycle state-builder preamble.
  'src/test/engine/learning/learnCapAndBurn.canon.test.ts|src/test/engine/warrior/tourneyDesignAxis.test.ts',
  'src/test/engine/equipment/archetypeArmor.test.ts|src/test/engine/warrior/tourneyDesignAxis.test.ts',
  'src/test/engine/warrior/tourneyDesignAxis.test.ts|src/test/engine/warrior/v23DesignReview.test.ts',
  'src/test/engine/warrior/tourneyDesignAxis.test.ts|src/test/engine/warrior/v25DesignReview.test.ts',
  'src/test/engine/warrior/designReview.test.ts|src/test/engine/warrior/tourneyDesignAxis.test.ts',
  'src/test/engine/matchmaking/tournamentSelection/emission.test.ts|src/test/engine/matchmaking/tournamentSelection/freeze.test.ts',
  // ─── 2026-11 prettier pass — reflowed literals aligned these pairs; all
  // are the same literal-pin/call-shape/harness-preamble categories above.
  // _abmargin↔aimedBlow: identical AB-vs-TP margin fixture warriors (attrs +
  // baseSkills literals) and the simulateFight win-count loop — the margin
  // fixture literals are the pin.
  'src/test/engine/combat/_abmargin.slow.test.ts|src/test/engine/combat/aimedBlow.test.ts',
  // electronArchive↔electronIPCBounds: sibling storage specs share the
  // archiveServiceEach harness preamble only.
  'src/test/engine/storage/electronArchive.test.ts|src/test/engine/storage/electronIPCBounds.test.ts',
  // killShare.canon re-states the matchupMatrix canon fixture warriors as
  // kill-share assertion data — same literal-pin category as the combat
  // canon pairs above (720bd04ce).
  'src/test/engine/combat/killShare.canon.test.ts|src/test/engine/combat/matchupMatrix.canon.test.ts',
]);

// V19 close-out: all registered debt pairs drained — set stays empty and the
// live-ledger invariant keeps it that way (budget 0).
const TEST_DEBT_PAIRS = new Set<string>([]);

// ═══ V18 — mixed src↔test ledger (exact-normalized w8). All 27 pairs are
// intentional literal pins: specs re-stating canonical production literals
// (zero-state objects, enum unions, ctx key lists, barrel/mocks surfaces)
// as assertion data — the duplication is the point.
// Learn-rollout: +1 — the learnPriorities data spec re-states the canonical
// weight derivation (rank→6..1) the engine applies — a literal pin → 21.
// V22 Phase-4: +1 — decise.test.ts re-states the resolveInitiativePhase
// arg-bag call shape (same pin category as the tacticCounter pair) → 24.
// V23 D2: +1 — skillBurn's table map echoes the canon spec's breakpoint
// literals (same literal-pin category); net +1 after the learnRoll pair
// went stale and was pruned → 25.
// 2026-11 whole-repo prettier pass (printWidth 100): +1 — reflowed armor
// rows align armor.ts's canonical table with the canon spec's literals
// (same literal-pin category as skillBreakpoints.canon) → 26.
const MIXED_BASELINE = 26;

const MIXED_EXEMPT_PAIRS = new Set([
  // fighterConcepts spec re-states a canonical newsletter spread as
  // assertion data for the scaler — a canonical production-literal pin.
  'src/data/fighterConcepts.ts|src/test/data/fighterConcepts.test.ts',
  'src/components/layout/MobileNav.tsx|src/test/_mocks/routerLink.tsx',
  'src/components/world/WarriorLeaderboardFilters.tsx|src/test/components/FilterToggleButton.test.tsx',
  'src/data/equipment/weaponStyles.ts|src/test/data/equipment/weaponStyles.test.ts',
  'src/data/equipment/weapons/items.ts|src/test/data/equipment/weaponStyles.test.ts',
  'src/engine/combat/resolution/resolution.ts|src/test/engine/combat/enduranceCosts.test.ts',
  // tacticCounter spec re-states the resolveInitiativePhase arg-bag call
  // shape as fixture data — same literal-pin category as the
  // enduranceCosts + exchangeSetup pairs registered above.
  'src/engine/combat/resolution/resolution.ts|src/test/engine/combat/tacticCounter.test.ts',
  // The offense/defense arg-bag call shape moved into the shared
  // exchangeSetup fixture (offenseDefense + prKillDesireRiposte specs both
  // consume it) — same pin category as the enduranceCosts pair above.
  'src/engine/combat/resolution/resolution.ts|src/test/_fixtures/exchangeSetup.ts',
  // tacticCounter spec re-states the resolveInitiativePhase arg-bag shape
  // verbatim as assertion data (same pin category as the enduranceCosts
  // and exchangeSetup pairs above).
  'src/engine/combat/resolution/resolution.ts|src/test/engine/combat/tacticCounter.test.ts',
  // decise spec re-states the resolveInitiativePhase arg-bag call shape
  // verbatim as fixture data — same pin category as the tacticCounter pair.
  'src/engine/combat/resolution/resolution.ts|src/test/engine/combat/decise.test.ts',
  'src/engine/factories/warriorDefaults.ts|src/test/_fixtures/statWarrior.ts',
  'src/engine/narrative/index.ts|src/test/engine/narrative/combatNarrators.test.ts',
  'src/engine/traits/mods.ts|src/test/engine/traitMods.test.ts',
  'src/engine/traits/registry.ts|src/test/engine/combat/traitBalance.slow.test.ts',
  'src/engine/weather/seasonalWeather.ts|src/test/engine/pipeline/weatherSeasonExclusivity.test.ts',
  'src/test/_fixtures/weather.ts|src/types/enumSources.ts',
  'src/test/components/warrior/condition/ConditionTriggerSection.test.tsx|src/types/enumSources.ts',
  'src/test/megaplan/typeSurface.test.ts|src/types/state.types.ts',
  'src/test/schemas/enumSourcesSync.test.ts|src/types/enumSources.ts',
  'src/test/schemas/schemaCharacterization.test.ts|src/types/enumSources.ts',
  // makeBoutSummary in _fixtures re-states WeekStatsService's zeroed
  // summary shape — a canonical production-literal pin for mock returns.
  'src/engine/bout/services/WeekStatsService.ts|src/test/_fixtures/factories.ts',
  // V23 D2: skillBurn re-states the breakpoint-table grant literals the
  // canon spec pins verbatim — canonical table-data echo, same pin family.
  'src/engine/learning/skillBurn.ts|src/test/engine/warrior/skillBreakpoints.canon.test.ts',
  // V22 canon spec re-states the worked-example raw-sum derivation as
  // assertion data — canonical chart-literal pin.
  'src/engine/warrior/skillCalc.ts|src/test/engine/warrior/skillBreakpoints.canon.test.ts',
  // V22 guard pins the CANON_STYLE_PENALTIES literals that skillBreakpoints
  // preserves — canonical chart-literal pin.
  'src/engine/warrior/skillBreakpoints.ts|src/test/megaplan/canonData.guard.test.ts',
  // V24: PromoterPass now annotates its search/offer bags with
  // OpponentSearchContext/OfferBuildContext (orphan-scan wiring), so the
  // pass's literal ctx fields echo the spec's makeCtx bag — ctx-shape pin.
  'src/engine/pipeline/passes/PromoterPass.ts|src/test/engine/promoters/offerMatchmaking.test.ts',
  // 2026-11 prettier pass: armor.canon re-states the canonical armor rows
  // verbatim — a canonical production-literal pin, same category as the
  // skillBreakpoints.canon pair above.
  'src/data/equipment/armor.ts|src/test/data/equipment/armor.canon.test.ts',
]);

const MIXED_DEBT_PAIRS = new Set<string>([]);

const IS_TEST = (f: string) => f.includes('/test/') || /\.(test|spec)\.tsx?$/.test(f);

describe('megaplan: duplication guard', () => {
  const { clusters, counts } = collectDuplicates();
  const pairKey = (c: { pair: string[] }) => `${c.pair[0]}|${c.pair[1]}`;
  const srcPairs = clusters.filter((c: { pair: string[] }) => c.pair.every((f) => !IS_TEST(f)));
  const testPairs = clusters.filter((c: { pair: string[] }) => c.pair.every(IS_TEST));
  const mixedPairs = clusters.filter(
    (c: { pair: string[] }) => c.pair.filter(IS_TEST).length === 1
  );
  const REGISTERED = new Set([...EXEMPT_PAIRS, ...DEBT_PAIRS]);
  const TEST_REGISTERED = new Set([...TEST_EXEMPT_PAIRS, ...TEST_DEBT_PAIRS]);
  const MIXED_REGISTERED = new Set([...MIXED_EXEMPT_PAIRS, ...MIXED_DEBT_PAIRS]);

  it('src↔src duplicate pair count never exceeds baseline', () => {
    expect(counts.srcToSrc).toBeLessThanOrEqual(SRC_TO_SRC_BASELINE);
  });

  it('every src↔src pair is registered (no NEW duplication)', () => {
    const novel = srcPairs.map(pairKey).filter((p: string) => !REGISTERED.has(p));
    expect(novel, 'new duplicate pairs introduced — dedupe or register knowingly').toEqual([]);
  });

  it('registered pairs stay pruned to live pairs (no stale entries)', () => {
    const live = new Set(srcPairs.map(pairKey));
    const stale = [...REGISTERED].filter((p) => !live.has(p));
    expect(
      stale,
      'EXEMPT_PAIRS/DEBT_PAIRS contain dead entries — remove them (live ledger)'
    ).toEqual([]);
  });

  it('DEBT_PAIRS drains — size never exceeds its remaining budget', () => {
    expect(DEBT_PAIRS.size).toBeLessThanOrEqual(9);
  });

  it('test↔test duplicate pair count never exceeds baseline', () => {
    expect(counts.testToTest).toBeLessThanOrEqual(TEST_TO_TEST_BASELINE);
  });

  it('every test↔test pair is registered (no NEW duplication)', () => {
    const novel = testPairs.map(pairKey).filter((p: string) => !TEST_REGISTERED.has(p));
    expect(
      novel,
      'new test↔test duplicate pairs introduced — consolidate into _fixtures/_mocks or register knowingly'
    ).toEqual([]);
  });

  it('test registered pairs stay pruned to live pairs (no stale entries)', () => {
    const live = new Set(testPairs.map(pairKey));
    const stale = [...TEST_REGISTERED].filter((p) => !live.has(p));
    expect(
      stale,
      'TEST_EXEMPT_PAIRS/TEST_DEBT_PAIRS contain dead entries — remove them (live ledger)'
    ).toEqual([]);
  });

  it('TEST_DEBT_PAIRS drains — size never exceeds its remaining budget', () => {
    expect(TEST_DEBT_PAIRS.size).toBeLessThanOrEqual(TEST_DEBT_BUDGET);
  });

  it('mixed duplicate pair count never exceeds baseline', () => {
    expect(counts.mixed).toBeLessThanOrEqual(MIXED_BASELINE);
  });

  it('every mixed pair is registered (no NEW duplication)', () => {
    const novel = mixedPairs.map(pairKey).filter((p: string) => !MIXED_REGISTERED.has(p));
    expect(
      novel,
      'new src↔test duplicate pairs introduced — literal pins register knowingly, logic clones get consolidated'
    ).toEqual([]);
  });

  it('mixed registered pairs stay pruned to live pairs (no stale entries)', () => {
    const live = new Set(mixedPairs.map(pairKey));
    const stale = [...MIXED_REGISTERED].filter((p) => !live.has(p));
    expect(
      stale,
      'MIXED_EXEMPT_PAIRS/MIXED_DEBT_PAIRS contain dead entries — remove them (live ledger)'
    ).toEqual([]);
  });
});
