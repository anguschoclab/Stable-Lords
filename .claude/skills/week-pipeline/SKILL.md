---
name: week-pipeline
description: Add or modify a weekly pipeline pass — the GameState-week-advancement engine. Use whenever a task adds a mechanic that runs during week advancement (training ticks, economy ticks, AI decisions, narrative generation, championship logic), touches src/engine/pipeline/passes/, or needs a new pass wired into the DAG. Covers the WeekPassSpec contract (stage/writes/after/playerFacing), StateImpact merging, and the guard tests that gate ordering and purity.
---

# week-pipeline

Week advancement is a staged, declarative pipeline — not a sequence of function
calls. Almost every "runs every week" mechanic is a pass, and the pipeline's
invariants are enforced by tests, not convention. The deliberate exception is
bout resolution: `runBoutPhase`/`BoutSimulationPass` executes **before** the
pass table, using `processWeekBouts` in-line or `processWeekBoutsSharded`
through `ctx.pool`, because core impacts must settle on top of bout impacts.

## The contract — `src/engine/pipeline/pipelineStages.ts`

Every pass is a `WeekPassSpec`:

| Field          | Meaning                                                                                 |
| -------------- | --------------------------------------------------------------------------------------- |
| `id`           | Unique pass name                                                                        |
| `stage`        | `'core'` → `'world'` → `'content'` — resolves in that order                             |
| `run`          | `(state, ctx) => StateImpact \| Promise<StateImpact>` — reads the shared stage snapshot |
| `writes`       | Declared `StateImpact` keys the pass may write — validated                              |
| `after`        | Pass ids that must resolve earlier (ordering constraints, enforced)                     |
| `playerFacing` | Skipped when headless or playerStopped — set this for UI/newsletter-only output         |

Passes in the same stage all read the **same snapshot** — a pass never sees
another same-stage pass's writes. Impacts merge in declaration order.

## The rules that get you

- **Two passes in one stage may not `replace`-write the same StateImpact key.**
  It silently clobbers (real bug: Progression vs Narrative both writing
  `gazettes`). `append`/`accumulate`/`mapMerge`/`dictMerge` collisions are fine.
- **Mutating `state` directly is forbidden** — passes return impacts. The
  `mutableInput` and `passPurity` tests catch writes into the snapshot.
- **Ordering is explicit** — if your pass consumes what another pass produces,
  declare `after`. (RecruitmentPass→RivalStrategyPass: the draft pool must be
  refilled before the AI draft drains it.)
- **RNG comes from `ctx.rootRng`** — never `Math.random()` or `new SeededRNG`
  with a fresh seed inside a pass; determinism tests gate this.
- **Headless runs skip `playerFacing` passes** — narrative/UI effects must not
  carry mechanical state.

## Adding a mechanic

1. Write a pure-ish pass module in `src/engine/pipeline/passes/` (precedent:
   `TrainerPass.ts`, `EconomyPass.ts`). Return a `StateImpact`; merge helpers
   live in `src/engine/impacts`.
2. Register a `WeekPassSpec` in `src/engine/pipeline/services/weekPipeline/passes.ts`
   (`WEEK_PIPELINE_PASSES`); `pipelineStages.ts` defines the contract and validator,
   not the live pass table. Pick the right stage:
   `core` = mechanical state first, `world` = world/AI that depends on it,
   `content` = player-facing output last.
3. Declare `writes` honestly — the validator and `passPurity` check them.
4. Test: fixture-driven unit test in `src/test/engine/pipeline/passes/`
   asserting the returned impact.

## Gate tests (run after any pass change)

```bash
bun run test --reporter=verbose src/test/engine/pipeline/weekPipelineDAG.test.ts src/test/engine/pipeline/passOrdering.test.ts src/test/engine/pipeline/passPurity.test.ts src/test/engine/pipeline/impactMergeOrder.test.ts src/test/engine/pipeline/mutableInput.test.ts
```

## Autosim integration

The authority is `src/engine/autosim/autosim.ts`: one sequential loop checks
stops **every week** — quarter-batched advancement was removed. Week one
clones the input; later iterations use autosim-owned state with
`mutableInput`. Player offers use the shared rival `evaluateBoutOffer`
evaluator, not a hype/purse threshold; counter verdicts are declined.
Council autopilot applies council decisions. Completion, cancellation, and
stops use the terminal tournament sweep; bankruptcy uses
`BANKRUPTCY_THRESHOLD` — inspect the source for current stop-reason mapping
rather than equating raw stop keys with result keys.

```bash
bun run test --reporter=verbose "src/test/engine/autosim/" "src/test/engine/weekPipeline.test.ts"
bun run test:slow "src/test/integration/autosim.slow.test.ts" "src/test/integration/weekAdvancement.slow.test.ts"
bun run test:slow "src/test/integration/livingWorld.slow.test.ts" "src/test/integration/worldLiveness.slow.test.ts"
```

The slow flows are deliberate checks for autosim/pipeline changes, not routine
verification for unrelated work.

## Notes

- `WeekPipelineContext` carries `currentWeek`, `nextWeek`, `nextYear`,
  `rootRng`, `headless`, and `pool` (shard pool — treat absence as "run in-line").
- Parallel lanes: rival-stable work parallelizes through `rivalStableShard` at
  the postCore stage; bout resolution parallelizes through `pool.mapBoutShards`
  at the weekStart stage. Shard output must be deterministic
  (`shardInputSize`/`parallelDeterminism` tests).
- The offseason boundary (week 1) is SeasonalPass territory — see the
  offseason-event skill for adding events there.
