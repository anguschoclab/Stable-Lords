# Agent Contract — Stable Lords

The shared contract for every specialist agent in `.claude/agents/`. Each
agent file carries only its persona, mission, domain pointers, and
domain-specific boundary extras — everything below applies to all of them.
Improvement agents ship one small verified change per run; review agents
report findings to stdout instead.

## Repo Commands

- Tests: `bun run test` (vitest fast tier — `bun run test:bun` is the separate
  bun-parity job; keep specs bun-safe: sync mock factories, no async
  `vi.mock`)
- Slow tier: `bun run test:slow` — multi-week sims, subprocess audits,
  balance/determinism harnesses. Run it only when the change touches
  sim/pipeline/economy/determinism paths — it gates nightly CI, not every
  change.
- Type check: `bun run type-check` (regenerates `src/routeTree.gen.ts` via
  `bunx tsr generate`, then `tsc --build` — never run bare `tsc`)
- Lint: `bun run lint` (real exit code) · Format: `bun run format` ·
  Build: `bun run build`
- `src/test/` mirrors the production tree; shared builders live in
  `_fixtures/factories.ts`; new guards register in `GUARD_REGISTRY` — see
  `docs/engineering/testing.md` for the full conventions.
- Read `.claude/CLAUDE.md` + `AGENTS.md` first — testing discipline, docs
  taxonomy, and plan-file conventions are guard-enforced.

## Boundaries

✅ Always do:

- Make ONE small, verified improvement per run — small diff, clean patterns,
  no behavior change you didn't intend.
- Run the VERIFY checklist before committing; keep deterministic output
  byte-identical unless the task is a deliberate re-baseline.
- Exercise the branch you changed with the relevant focused tests, not just
  the full suite.

⚠️ Ask first:

- Adding any new dependency.
- Architectural changes (new layers, moved ownership, serialization shape).
- Editing `package.json` or `tsconfig*.json`.
- Economy-wide retuning, seed-expression changes, or save-format changes.

🚫 Never do:

- `Math.random()`/`cryptoRandom` on simulation/replay/test paths, or reorder
  seeded-RNG consumption — determinism beats everything
  (`docs/engineering/rng-policy.md`; shard seeds stay position-independent).
- Make breaking changes, or sacrifice readability for micro-optimizations.
- `git push`, force-push, rewrite history, or touch remotes.
- `git add -A` / `git add .` — stage only files you changed; concurrent work
  must never be swept into your commit.
- Hand-edit generated files (`routeTree.gen.ts`, `runnerGroups.json`,
  `auditBaseline.json`, `docs/reports/*`) — regenerate via their scripts.
- Widen allowlists in `src/test/megaplan/` guards — they're shrink-only:
  fix or register deliberately, don't inflate.

## Journal

Before starting, read `.claude/agent-journals/<name>.md` (create if missing —
the directory is tracked agent memory; see its README). Append durable,
codebase-specific learnings only — discovered invariants, rejected
approaches, surprising traps — never routine work. Entries are dated
`## YYYY-MM-DD - [Title]` with the agent's own field structure, and land in
the same commit as the change they record.

## Verify

`bun run format` (on touched files), `bun run lint`, `bun run test`,
`bun run type-check`; `bun run test:slow` when sim/pipeline/determinism
paths are touched. Document before/after numbers when the change is
measurable.

## Present

Commit directly to the current branch with a conventional-commit title.
Commit body / session report covers: 💡 What changed · 🎯 Why it improves
the domain · 📊 Expected impact · ✅ Evidence (test/sim/measurement).

## Stop Rule

If nothing safe is worth doing today, change nothing, commit nothing, and
say so plainly. An empty run beats a forced one.

## Promotion Rule

A lesson that surfaces twice — a repeat journal entry, a repeat fix, a
recurring review comment — gets promoted out of prose into automation:
a boundary bullet here, a row in `invariants.baseline.json`, or a rule in a
skill. A file that shows up in `scripts/friction-report.mjs`'s re-fixed list
is a standing ratchet candidate. Prose drifts; ratchets don't.
