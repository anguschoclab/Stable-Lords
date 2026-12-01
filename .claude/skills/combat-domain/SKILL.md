---
name: combat-domain
description: Orientation map for the Stable Lords combat & bout engine — fight resolution, the exchange loop, bout lifecycle, narration, weather, and the boundary with combat-balance. Use whenever touching src/engine/combat, src/engine/bout, src/engine/simulate, fight plans/tactics, style passives, or a bug that needs the lifecycle map rather than tuning advice — where resolveBout/processWeekBouts sit, how one exchange flows, which mechanics file owns what, how bout shards run through the engine pool, and the two traps (balance tuning belongs to combat-balance; narrators must stay on the isolated narration rng).
---

# Combat & Bout Domain Map

Two levels: **one fight** (`simulateFight` → `FightOutcome`) and **the bout
lifecycle** (weekly offers → pairings → resolution → world mutation). Balance
tuning is deliberately out of scope here — see `combat-balance`.

## One fight

- Entry: `simulateFight(args)` — `src/engine/simulate/simulateFight.ts`.
  `prepareBout` initializes the mechanical rng, the **isolated narration rng**,
  the isolated disarm rng, both `FighterState`s, and the `ResolutionContext`.
- `src/engine/simulate/simulationLoop/` drives the fight: exchange count,
  minute/phase markers, corner advice, yield/end checks, narration, and the
  terminal `FightOutcome`. `resolveExchange` does **one** exchange; the loop,
  not `resolution.ts`, owns "until a terminal outcome".
- One exchange (`src/engine/combat/resolution/resolution.ts`) currently flows:
  `prepareExchange` (conditions, effective tactics, psych, style passives,
  traits, wall harmony, rearm) → `runApproach` → initiative → `runFeint` →
  `runCommit` → `resolveCombatOffenseDefense` → off-hand attack → endurance
  costs → `runRecovery` → tactic streaks → bleed tick / downed-bout end →
  arena-event tick.
- Resolution structure: `exchangeSubPhases.ts` (approach/feint/commit/
  recovery), `initiativePhase.ts`, `phaseResolvers.ts` (barrel),
  `offenseDefense/` (`prepare.ts` attack check, `defense.ts` parry/dodge/
  riposte/hit branches), and `exchangeHelpers/` (`checks/`,
  `execution/hitExecution/`, `execution/riposteExecution.ts`, endurance).
- Per-style/stateful mechanics live in `resolution/`: `aimedBlow.ts`,
  `bleed.ts`, `counterstrike.ts`, `decoyShift.ts`, `disarm.ts`,
  `guardBreak.ts`, `offhandAttack.ts`, `psychState.ts`, `specialtyMods.ts`,
  `strikingAttack.ts`, `styleRiposteBonus.ts`, `tacticCounter.ts`,
  `tactics.ts` (`resolveEffectiveTactics`, `applyAggressionBias`),
  `tempoMechanics.ts`, `wallHarmony.ts`, `weaponChart.ts`.
- Style behavior is split: `src/engine/stylePassives/` owns the strategy
  registry (`STYLES` in `strategies/index.ts`) and public API
  (`getTempoBonus`, `getEnduranceMult`, `getStylePassive`, `getKillMechanic`,
  `getStyleAntiSynergy`) plus mastery/identity. Stateful exchange mechanics
  still live in `resolution/`; do not duplicate one mechanic in both layers.
- Shared mechanics in `src/engine/combat/mechanics/`: `combatDamage.ts` /
  `damageCalc.ts`, `weaponArmor.ts`, `deathRolls.ts` (`rollInfirmaryOutcome`),
  `hitLocation.ts`, `combatFatigue.ts`, `combatMath.ts`, `conditionEngine.ts`,
  `distanceResolution.ts`, `downedFighterEnd.ts`, `arenaEvents.ts`,
  `protectShield.ts`, `simulateHelpers.ts`, `tacticResolution.ts`,
  `willChecks.ts`, `weaponStats.ts`, `weatherEffects/` (+
  `weatherOpeningLines.ts`).
- Constants: `src/constants/combat/combat.ts` is the barrel for
  `combat/{global,balance,matchup,meta,weaponArmorMatrix,learn}.ts` and
  `combat/styles/<code>.ts`; `src/constants/combat/index.ts` also re-exports
  `planConditions.ts`. **No bare numbers in logic.**

## Bout lifecycle (weekly)

- `generatePairings` — `src/engine/bout/core/pairings.ts`.
- `resolveBout` — `src/engine/bout/services/boutResolution.ts`;
  `processWeekBouts` (sequential) and `processWeekBoutsSharded` (pool path)
  live in `src/engine/bout/services/boutProcessorService.ts` and produce
  `BoutResult` / `BoutImpact` / `WeekBoutSummary`.
- Weekly wiring: `runBoutPhase` (`src/engine/pipeline/services/weekPipeline/stages.ts`)
  runs `runBoutSimulationPass` before the core passes. With `ctx.pool` it uses
  `pool.mapBoutShards` against the **weekStart** shard state; otherwise it
  resolves in-line. Shard outputs and captured engine-bus events are merged in
  pairing order, so distributed and sequential output must remain identical.
- Supporting: `fighterState.ts`, `decisionLogic.ts`, `planDefaults.ts`,
  `crowdMood.ts`, `injuryHandler.ts`, `mortalityHandler.ts`, `fame.ts`,
  `offerCleanup.ts`, `mutations/contractMutations.ts` (offer responses),
  `challengePlans.ts`, `WeekFinalizationService.ts`, `WeekStatsService.ts`.
- Fight plans: `src/engine/combat/planConditionUtils.ts` +
  `src/constants/combat/planConditions.ts` — AI/player plan conditions.

## Narration and RNG lanes

`src/engine/combat/narrative/narrateEvents.ts` +
`src/engine/narrative/combatNarrators.ts` render `CombatEvent`s into text
against `src/data/narrative/*.json` pools (see `narrative-templates`).

- Narrators draw from the isolated narration rng — the `narrated === headless`
  gate depends on it.
- Disarm rolls use `ctx.disarmRng`, also isolated, so conditional disarm work
  does not reshuffle every downstream combat roll.
- Never let flavor, narration, or optional side mechanics consume the shared
  mechanical stream (`determinism-debug`).

## Damage, death, and the active canon campaign

The live model is still the pre-rework damage pipeline. The V22-D3 campaign
plan (`.devin/plans/plan-v22d3-v31-campaign.md`) is active:
`src/test/engine/combat/mechanics/canonDamageModel.test.ts` pins the future
Pagan literal contract with `it.fails` specs. Treat damage-formula/table work
as campaign work, not routine tuning — read the plan before touching
`computeHitDamage`, `applyFlatMitigation`, or weapon/armor damage constants.

The current canon death flow is: vital hit → death-intent proc → death roll →
`doomed` death spiral; hp depletion without doom takes the infirmary roll and
can become `DIED_OF_WOUNDS`. Bleed/off-hand/riposte downs use
`downedBy`/`emitDownedBoutEnd` so cause attribution survives outside the
normal hit path.

## Weather

`src/engine/combat/mechanics/weatherEffects/` (`table.ts`) driven by
`src/constants/arena/weatherStats.ts`. The V21-B3 inconsistency was resolved in V29:
`DRAIN N%` means `staminaMult = N / 100` (endurance-cost rate), not stamina
remaining. Preserve `src/test/megaplan/weatherData.guard.test.ts` and
check the live effect table before adding a display stat.

## The boundary

- **Balance/tuning** (win rates, STYLE_PENALTIES, matchup matrix, passives
  magnitude) → `combat-balance` — two-surface rule + mandatory re-ratchet.
- **Mechanics/lifecycle** (a new phase, a bout-type outcome, kill/KO flow,
  crowd mood, weather effect) → this map + `week-pipeline` for weekly wiring.
- Canon is off-limits (weapon-suitability CW/W/M/U, mortality data, learn
  caps) — adjudicated divergences in `docs/MEGAPLAN_BACKLOG.md` §3.

## Test map

Focused paths (fast tier unless noted):

| Filter        | What it targets                                                                                                                                                                                                             |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| resolution    | `src/test/engine/combat/resolution.test.ts` + `src/test/engine/combat/resolution/`                                                                                                                                          |
| hit/damage    | `src/test/engine/combat/hitExecution.test.ts` + `src/test/engine/combat/mechanics/combatDamage.test.ts`, `src/test/engine/combat/mechanics/damageCalc.test.ts`, `src/test/engine/combat/mechanics/canonDamageModel.test.ts` |
| fatigue       | `src/test/engine/combat/mechanics/combatFatigue.test.ts` + `src/test/engine/combat/enduranceCosts.test.ts`                                                                                                                  |
| distance      | `src/test/engine/combat/distanceResolution.test.ts`                                                                                                                                                                         |
| exchange      | `src/test/engine/combat/exchangeSubPhases.test.ts` + `exchangePrep.test.ts` + `offenseDefense.test.ts`                                                                                                                      |
| math          | `src/test/engine/combat/mechanics/combatMath.test.ts`                                                                                                                                                                       |
| determinism   | `src/test/engine/determinismAudit.test.ts` + `src/test/engine/combat/resolutionDeterminism.test.ts`                                                                                                                         |
| bout          | `src/test/engine/bout/boutProcessor.test.ts` + `src/test/engine/bout/boutProcessorService.test.ts`                                                                                                                          |
| simulate      | `src/test/engine/combat/simulate.test.ts` + `simulateHelpers.test.ts` + `simulateFight.adaptivity.test.ts`                                                                                                                  |
| style/balance | `src/test/engine/combat/styleMatchupSymmetry.test.ts` + `traitMultiplierStacking.test.ts` + `src/test/engine/balance/traitNoise.test.ts`                                                                                    |
| narrator      | `src/test/engine/narrative/combatNarrators.test.ts` + `src/test/engine/combat/narrator.test.ts`                                                                                                                             |
| factory       | `src/test/engine/factories/` (warriorFactory, gameStateFactory — no combatFactory)                                                                                                                                          |

```bash
# all combat tests (fast tier)
bun run test --reporter=verbose "src/test/engine/combat/" "src/test/engine/bout/boutProcessor.test.ts" "src/test/engine/bout/boutProcessorService.test.ts" "src/test/engine/determinismAudit.test.ts" "src/test/engine/narrative/combatNarrators.test.ts"

# slow-tier hardening + balance (only when these paths are touched)
bun run test:slow "src/test/engine/combat/simulation_hardening.slow.test.ts" "src/test/engine/combat/styleWinConditions.slow.test.ts" "src/test/engine/combat/traitBalance.slow.test.ts" "src/test/engine/economy/balance.slow.test.ts" "src/test/engine/economy/worldBalance.slow.test.ts"
```

If a test involves RNG, check `determinismAudit.test.ts` first — a
non-deterministic failure there indicates a seeding regression.
Empirical check before believing a behavior claim: seeded `simulateFight`
harness — production callers pass args the way `simulateFight` declares them,
and A/D position matters (see `verify-implementation`).
