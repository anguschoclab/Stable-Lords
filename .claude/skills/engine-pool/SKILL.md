---
name: engine-pool
description: Work on the engine shard pool and persistent shard-state sync — parallel bout-resolution and rival-stable chunk execution, stage-boundary state sync with hash-verified healing, and deterministic reduce. Use whenever touching src/engine/pool/, ctx.pool in a pipeline pass, worker/shard dispatch, parallel-bench results, or "pool>1" week advancement — covers the sync stage chain (none→input→weekStart→postCore→weekResult), weekStart bout shards vs postCore rival shards, the heal→broken→in-line fallback, and why shard output order must stay deterministic.
---

# Engine Pool & Shard Sync

The pool (`src/engine/pool/`) parallelizes eligible weekly work across worker
contexts while the pipeline stays logically sequential. It currently has **two**
shard lanes:

- **Bout resolution** — `pool.mapBoutShards(...)` from `processWeekBoutsSharded`,
  dispatched against the **weekStart** state before core impacts settle.
- **Rival-stable strategy** — `pool.mapRivalShards(...)` from
  `RivalStrategyPass`, dispatched against the **postCore** state.

Both lanes use contiguous, order-preserving chunks and concatenate results in
input order. Distributed and in-line output must be byte-identical.

## Architecture

- `enginePool.ts` — `EnginePool`, `WeekSyncLedger`, `SyncedShardWorkerApi`,
  `mapRivalShards` / `mapBoutShards`, in-line fallback, and the shared
  `runBoutShardChunk` executor. Pool exists only when configured size > 1;
  **passes must treat absent `ctx.pool` as "run in-line"**.
- `syncCoordinator.ts` — persistent shard-state sync. Each worker holds a
  replica positioned on the stage chain `none → input → weekStart → postCore →
weekResult`; dispatch replays only the transitions it needs (stage-granular
  deltas, not full-state clones).
- **Hash-verified healing** — stage boundary hashes are captured eagerly into
  the ledger (the state aliases keep mutating, so late hashing would pollute);
  a receipt mismatch heals by sending the full stage state once, and a worker
  that still mismatches is marked `broken` — its chunks fall back in-line.
- `syncedShardState.ts`, `shardWorker.ts`, `shardTypes.ts`, `stateHash.ts` —
  worker-side replica, dispatch surface, event capture, and hashing.
- `rivalStableShard/` under `src/engine/pipeline/passes/` — the rival-strategy
  shard payload. Bout shards instead call `resolveBout` through
  `runBoutShardChunk` in `enginePool.ts`.
- **Event boundary** — shard workers cannot emit on the main engine bus. Bout
  shard outputs capture events; `processWeekBoutsSharded` re-emits them
  centrally in pairing order.

## Sync stages and fallback behavior

- `weekStart` is captured after sweep/gazette/cache setup and before bout
  settlement; it is the state bout shards must see.
- `postCore` is captured after bout settlement plus core impacts; it is the
  state rival shards must see.
- `weekResult` lets a worker roll forward to the next week's pristine `input`.
- If no ledger/stage state is ready, the pool can still use the legacy
  per-chunk context transport; if workers cannot spawn or a worker is broken,
  the same shard functions run in-line. Never fork shard logic just for the
  fallback.

## The rules that get you

- **Reduce deterministically.** Shard output must not depend on completion
  order — merge in declared/chunk/input order. `parallelDeterminism` and
  `shardInputSize` tests gate this; `shardSync.slow.test.ts` pins sync behavior.
- **Never mutate the shared snapshot from a shard.** Same `mutableInput`/
  `passPurity` rules as in-line passes — emit impacts.
- **Hashing is the contract.** If you change what crosses the sync boundary,
  update what the ledger hashes at each stage; a stale hash silently heals
  every week and turns the pool into a clone tax.
- **Pool ≠ worker-proxy.** The `engineProxy` lane (main thread ↔ engine worker)
  is a different boundary governed by `add-player-action`/`entryPoints`;
  the pool lives _inside_ the engine worker's week advance.
- **Bout shards are read-only w.r.t. world state.** `resolveBout` is
  position-seeded and returns impacts; do not add shared-state writes or bus
  emissions inside shard workers.

## Verify

```bash
bun run test:slow "src/test/engine/pool/shardSync.slow.test.ts" "src/test/engine/pipeline/parallelDeterminism.slow.test.ts"
bun scripts/parallel-bench.mjs   # pool=1 vs pool=N perf gate — idle machine only
```

`week-pipeline` owns the pass contract; `determinism-debug` owns seed/order
regressions; `perf-audit` owns measurement discipline (never compare
contaminated runs).
