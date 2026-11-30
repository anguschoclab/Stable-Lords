---
name: combat-domain
description: Orientation map for the Stable Lords combat & bout engine — fight resolution, the exchange loop, bout lifecycle, narration, weather, and the boundary with combat-balance. Use whenever touching src/engine/combat, src/engine/bout, src/engine/simulate, fight plans/tactics, or a bug that needs the lifecycle map rather than tuning advice — where resolveBout/processWeekBouts sit, how an exchange flows (approach→feint→commit→recovery), which mechanics file owns what, and the two traps (balance tuning belongs to combat-balance; narrators must stay on the isolated narration rng).
---

# Combat & Bout Domain Map

Two levels: **one fight** (`simulateFight` → `FightOutcome`) and **the bout
lifecycle** (weekly offers → pairings → resolution → world mutation). Balance
tuning is deliberately out of scope here — see `combat-balance`.

## One fight

- Entry: `simulateFight(args)` — `src/engine/simulate/simulateFight.ts`.
  `prepareBout` builds `FighterState`s + `ResolutionContext`, then the
  **exchange loop** in `src/engine/combat/resolution/resolution.ts` runs
  phases until a terminal outcome. Siblings: `simulationLoop/` driver,
  `initialization.ts`, `narrative.ts`, `postFight.ts`.
- Exchange sub-phases (`resolution/exchangeSubPhases.ts`):
  `runApproach → runFeint → runCommit → runRecovery`, orchestrated by
  `resolution.ts` with `phaseResolvers.ts` (initiative + offense/defense
  resolution), `exchangePrep.ts` (setup), `offenseDefense/` and
  `exchangeHelpers/` (endurance costs).
- Per-style mechanics live one-per-file in `resolution/`: `guardBreak.ts`,
  `bleed.ts`, `counterstrike.ts`, `disarm.ts`, `strikingAttack.ts`,
  `styleRiposteBonus.ts`, `tacticCounter.ts`, `decoyShift.ts`,
  `offhandAttack.ts`, `aimedBlow.ts`, `psychState.ts`, `specialtyMods.ts`,
  `tactics.ts` (`resolveEffectiveTactics`, `applyAggressionBias`).
  Style passives: `src/engine/stylePassives/` (`STYLES` registry in
  `index.ts`, one `strategies/<style>.ts` per style).
- Shared mechanics in `src/engine/combat/mechanics/`: `damageCalc.ts`,
  `weaponArmor.ts`, `deathRolls.ts` (`rollInfirmaryOutcome`), `hitLocation.ts`,
  `combatFatigue.ts`, `conditionEngine.ts`, `distanceResolution.ts`,
  `downedFighterEnd.ts`, `arenaEvents.ts` (mid-bout arena event ticks),
  `tacticResolution.ts`, `willChecks.ts`, `weaponStats.ts`,
  `weatherEffects/` (+ `weatherOpeningLines.ts`).
- Constants: `src/constants/combat/` — barrel `combat.ts` re-exports
  `combat/{global,balance,matchup,meta}.ts` + `styles/<code>.ts` per-style
  knobs and `planConditions.ts`. **No bare numbers in logic.**

## Bout lifecycle (weekly)

- `generatePairings` — `src/engine/bout/core/pairings.ts`.
- `resolveBout` / `processWeekBouts` (→ `BoutResult`, `BoutImpact`,
  `WeekBoutSummary`) — `src/engine/bout/services/boutProcessorService.ts`
  (+ `boutResolution.ts`, `WeekFinalizationService.ts`, `WeekStatsService.ts`).
- Supporting: `fighterState.ts`, `decisionLogic.ts`, `planDefaults.ts`,
  `crowdMood.ts`, `injuryHandler.ts`, `mortalityHandler.ts`, `fame.ts`,
  `offerCleanup.ts`, `mutations/contractMutations.ts` (offer responses),
  `challengePlans.ts`.
- Fight plans: `src/engine/combat/planConditionUtils.ts` +
  `src/constants/combat/planConditions.ts` — AI/player plan conditions.

## Narration

`src/engine/combat/narrative/narrateEvents.ts` +
`src/engine/narrative/combatNarrators.ts` render `CombatEvent`s into text
against `src/data/narrative/*.json` pools (see `narrative-templates`).
**Narrators draw from an isolated narration rng** — the
`narrated === headless` gate depends on it; never let narration consume the
mechanical stream (`determinism-debug` §4).

## Weather

`src/engine/combat/mechanics/weatherEffects/` (`table.ts`) driven by
`src/constants/arena/weatherStats.ts`. The V21-B3 inconsistency was resolved in V29:
`DRAIN N%` means `staminaMult = N / 100` (endurance-cost rate), not stamina
remaining. Preserve `src/test/megaplan/v29WeatherStamina.guard.test.ts` and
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

| Filter      | What it targets                                                                                                                               |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| resolution  | `src/test/engine/combat/resolution.test.ts` + `resolution/` dir                                                                               |
| damage      | `src/test/engine/combat/mechanics/combatDamage.test.ts` + `damageCalc.test.ts`                                                                |
| fatigue     | `src/test/engine/combat/mechanics/combatFatigue.test.ts`                                                                                      |
| distance    | `src/test/engine/combat/distanceResolution.test.ts`                                                                                           |
| exchange    | `src/test/engine/combat/exchangeSubPhases.test.ts`                                                                                            |
| math        | `src/test/engine/combat/mechanics/combatMath.test.ts`                                                                                         |
| determinism | `src/test/engine/determinismAudit.test.ts` + `combat/resolutionDeterminism.test.ts`                                                           |
| bout        | `src/test/engine/bout/boutProcessor.test.ts` + `boutProcessorService.test.ts`                                                                 |
| simulate    | `src/test/engine/combat/simulate.test.ts` (+ `simulate/` dir, `simulateHelpers`)                                                              |
| balance     | `src/test/engine/balance/traitNoise.test.ts` + `constants/balanceConstantBounds.test.ts` + `styleMatchupSymmetry` + `traitMultiplierStacking` |
| narrator    | `src/test/engine/narrative/combatNarrators.test.ts` + `combat/narrator.test.ts`                                                               |
| factory     | `src/test/engine/factories/` (warriorFactory, gameStateFactory — no combatFactory)                                                            |

```bash
# all combat tests (fast tier)
bun run test --reporter=verbose src/test/engine/combat/ src/test/engine/bout/boutProcessor.test.ts src/test/engine/bout/boutProcessorService.test.ts src/test/engine/determinismAudit.test.ts src/test/engine/narrative/combatNarrators.test.ts

# slow-tier hardening + balance (nightly CI gate)
bun run test:slow src/test/engine/combat/simulation_hardening.slow.test.ts src/test/engine/combat/styleWinConditions.slow.test.ts src/test/engine/combat/traitBalance.slow.test.ts src/test/engine/economy/balance.slow.test.ts
```

If a test involves RNG, check `determinismAudit.test.ts` first — a
non-deterministic failure there indicates a seeding regression.
Empirical check before believing a behavior claim: seeded `simulateFight`
harness — production callers pass args the way `simulateFight` declares them,
and A/D position matters (see `verify-implementation`).
