---
name: stable-management
description: Work on stable management systems — treasury/ledger, roster, trainers & facilities, promoters & bout offers, scouting/draft recruitment, rival stables. Use whenever changing anything that affects a stable's money, roster size, fame/reputation, facilities, or staffing — maps every subsystem, the slice vs pipeline-vs-worker split, the constants files, and the traps (weekly money flow lives in pipeline passes not the economy slice; bankruptcy/rescue rules in engine constants).
---

# Stable Management Domain

The player's stable is split across **store slices** (synchronous state the UI
mutates) and **engine subsystems** (the weekly economy the pipeline ticks).
Changing a money/roster mechanic means knowing which side owns it.

## State & money flow

- **Slice side:** `economySlice` (`src/state/slices/economySlice.ts`) holds
  `treasury`, `ledger[]`, `fame`, `popularity`, `promoters`, `boutOffers`,
  `realmRankings`, `awards`, `rosterBonus`. `addFunds`/`deductFunds` are the
  only canonical ledger writes — `deductFunds` refuses via `canTransact`
  (`src/engine/economy/utils.ts`) so overdrafts bounce instead of corrupting.
- **Engine side:** `src/engine/economy/` — `weeklyBreakdown.ts` computes the
  income/expense breakdown (UI must bind to it, never hand-sum), `utils.ts`
  transaction guards.
- **Weekly tick:** money actually moves in pipeline passes — `EconomyPass` and
  friends under `src/engine/pipeline/passes/` (see `week-pipeline`). The slice
  records results; the passes _decide_ them. New "every week" economy logic is
  a pass, not a slice action.
- **Constants:** `src/constants/economy/economy.ts` — `STARTING_TREASURY` (500),
  `FIGHT_PURSE`, `WIN_BONUS`, `FAME_DIVIDEND`, `WARRIOR_UPKEEP_BASE`,
  `FAME_UPKEEP_MULTIPLIER`, `TRAINING_COST`, `SCOUT_COST`,
  `BANKRUPTCY_THRESHOLD` (−500), `BANKRUPTCY_GRACE_WEEKS` (13),
  `MIN_BANKRUPTCY_ROSTER`, `DEBT_FLOOR`. Plus `roster.ts` sibling.

## Subsystems

| Domain                 | Lives in                                                                                                                                                                                                                                     | Notes                                                                                                                |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Roster & warriors      | `rosterSlice` (`src/state/slices/rosterSlice/`); `src/engine/warrior/` (`skillCalc`, `potential`, `progression`, `retirement`, `health`, `warriorValue`)                                                                                     | roster moves are slice actions; lifecycle rules are engine                                                           |
| Stable identity        | `src/engine/stable/stableReputation.ts`                                                                                                                                                                                                      | reputation math                                                                                                      |
| Trainers & facilities  | `src/engine/trainers/` (`trainers.ts`, `trainerSpecialties.ts`, `trainerAging.ts`), `src/engine/training/facilityUpkeep.ts`, `src/engine/training/coachLogic.ts`                                                                             | upkeep scales with facility level + trainer count; `src/constants/training/`                                         |
| Promoters & offers     | `src/engine/promoters/` (`offerMatchmaking`, `hypeCalculator`, `promoterGenerator`, `promoterHistory`, `warriorFilters`), `src/engine/pipeline/passes/PromoterPass.ts`                                                                       | offer lifecycle → `bout/mutations/contractMutations.ts` (accept/decline/counter; void-decline tags)                  |
| Recruitment & scouting | `src/engine/recruitment/` (`draftService.ts`, `signWarrior.ts`, `recruitScouting.ts`), `src/engine/scouting/`                                                                                                                                | pool cap 36, weekly partial refresh, meta-aware style bias, legacy bloodlines, `src/constants/recruitment/`          |
| Rivals & AI            | `src/engine/rivals/` (`rivalStableFactory`, `rivalWarriorFactory`, `rivalTrainerFactory`), `src/engine/ai/` (`intentEngine/`, `workers/`, `stableManager.ts`, `bankruptcyService.ts`, `expansionService.ts`, `seasonalRetirementService.ts`) | skeptical memory + worker delegation — full map in `rival-ai`; `src/constants/world.ts` rival population floors/caps |
| Owner flavor           | `src/engine/owner/` (grudges, philosophy, narrative, roster)                                                                                                                                                                                 | owner persona feeding AI decisions                                                                                   |

## Player actions touching this domain

Slice actions per `add-player-action`: offer responses (`respondToBoutOffer`),
challenge/avoid marks (`playerActions`), naming. Anything that must resolve
_every week_ belongs in a pipeline pass, not an action.

## Test map

Economy:

```bash
bun run test --reporter=verbose "src/test/engine/economy/" "src/test/engine/metaDrift.test.ts"
bun run test:slow "src/test/engine/economy/balance.slow.test.ts" "src/test/engine/economy/worldBalance.slow.test.ts"
bun run oracle:daily
```

Recruitment/scouting/draft:

```bash
bun run test --reporter=verbose "src/test/engine/recruitment.test.ts" "src/test/engine/recruitment/" "src/test/engine/scouting.test.ts" "src/test/engine/scouting/" "src/test/engine/recruitScouting.test.ts" "src/test/engine/draftService.test.ts" "src/test/engine/potential.test.ts"
bun run test --reporter=verbose "src/test/engine/ai/recruitMaterialization.parity.test.ts" "src/test/engine/owner/recruitmentUnification.test.ts"
```

- `bun run oracle:daily` — the 1000-week economy/balance report
  (`docs/reports/daily-balance-report.md`) tracks treasury inflation,
  bankruptcy churn, upkeep drift. Watch the floors: treasury >100k inflating →
  raise `WARRIOR_UPKEEP_BASE` or lower `FIGHT_PURSE`. The oracle runs **1,000
  weeks**, not 100 or 50, and overwrites the report — a shorter run uses the
  `sim-diagnostics` harnesses, not an unsupported `quick` keyword. Read
  current constants and the backlog before proposing economy or lethality
  changes; a report recommendation is not permission to alter canon.
- Tier weights come from `rollPotentialTier` in
  `src/engine/warrior/potential.ts` (Common 50%, Promising 30%, Exceptional
  15%, Prodigy 5%), not the former percentages that totaled only 60%.
  Generation flows through `src/engine/recruitment/recruitment/generate.ts`;
  signing must preserve recruit identity, lineage, favorites, traits, and
  avatar metadata rather than rerolling a different warrior. Seeded
  name/style draws are order-sensitive. Compare player/AI materialization,
  not just pool creation.
- Tiered recruit-potential scouting lives in `recruitScouting.ts`:
  `revealRecruitPotential` produces a `PotentialScoutReport`; Basic/Detailed/
  Expert reveal 1/2/3 ceilings with quality-dependent variance, deterministic
  by week + recruit id, clamped so revealed ceilings never go below current
  attributes. Do not merge this with opponent scouting in `src/engine/scouting/`
  — they are separate report surfaces.
- Intentional AI/player asymmetries (league subsidy, prestige tax,
  competence jitter etc.) are adjudicated house rules —
  `docs/MEGAPLAN_BACKLOG.md` §3; don't "fix" them.
