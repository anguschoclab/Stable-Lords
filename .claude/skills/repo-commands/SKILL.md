---
name: repo-commands
description: >-
  The repo's command map — test tiers, lint/format/type-check/build, coverage
  floors, Electron packaging lanes, Playwright e2e matrix, and headless sim
  diagnostics. Use whenever you need to run or cite a verification command,
  pick the right test tier, or point an agent/doc at how a command behaves.
  Replaces the former per-command runner skills; domain skills carry their own
  test-map sections for focused paths.
---

# Repo Commands

Every command below runs from the repository root with `bun run` (bun only —
never npm/yarn/pnpm). This is the single source for command behavior; docs and
agents point here rather than restating it.

## Test tiers

| Command                 | Suite                                                                                                   | When                                                 |
| ----------------------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `bun run test`          | fast vitest tier — `bun x vitest run` over `src/test/**` excluding `*.slow.test.*`                      | every change — the standard gate                     |
| `bun run test:slow`     | slow tier (`vitest.config.slow.ts`) — multi-week sims, subprocess audits, balance/determinism harnesses | when touching sim/pipeline/economy paths; nightly CI |
| `bun run test:all`      | everything (`vitest.config.all.ts`)                                                                     | pre-release                                          |
| `bun run test:bun`      | `bun test --isolate` native-runner parity                                                               | CI `bun-test` job                                    |
| `bun run test:coverage` | v8 coverage w/ floors                                                                                   | adhoc                                                |

- Filter by path: `bun run test -- src/test/engine/combat/`; by title:
  `bun run test -- -t "pattern"`; verbose list: `--reporter=verbose`.
- `src/test/` mirrors the production tree — file specs under
  `src/test/<domain>/` (`testQualityAudit` enforces). Slow-tier files need the
  slow config: `bun run test:slow <path>`.
- Default environment is `node` (two projects: shared fast + isolated) — DOM
  tests carry `// @vitest-environment jsdom`; `@/` aliases `src/`; timeouts
  live in `vitest.config.ts` (120s ceiling).
- Useful domain targets: `src/test/engine/combat/` (resolution),
  `engine/bout/` (bout lifecycle), `engine/pipeline/` (week pipeline),
  `engine/economy/`, `engine/training/`, `engine/narrative/` (narration),
  `src/test/state/` (store slices), `src/test/megaplan/` (guard specs),
  `src/test/integration/` (multi-week flows, mostly `.slow`).
- Curated per-domain test maps live in the domain skills' Test-map sections
  (`combat-domain`, `rival-ai`, `warrior-development`, `stable-management`,
  `tournament-cycle`, `offseason-event`, `week-pipeline`,
  `narrative-templates`).

## Lint / format / type-check / build

```bash
bun run lint          # oxlint (.oxlintrc.json) — real exit code, no `|| true`
bun run lint:fix      # autofix what's fixable
bun run format        # prettier --write . — covers TS/TSX/JSON/CSS/MD incl. .claude docs
bunx prettier --check "<path>"   # verify only; there is no format:check script
bun run type-check    # bunx tsr generate (regenerates routeTree.gen.ts) + node node_modules/typescript7/bin/tsc --build
bun run build         # vite build → dist/  (build:dev for dev-mode)
```

- `type-check` is **not** bare `tsc --noEmit` — route changes need the `tsr
generate` step, and the script deliberately invokes the TypeScript 7 alias
  binary; always run the script rather than a direct tsc flavor. It builds incrementally (tsbuildinfo
  is gitignored, so clean CI checkouts still full-build).
- Never hand-edit generated files (`routeTree.gen.ts`, `runnerGroups.json`,
  `auditBaseline.json`, `docs/reports/*`).

## Coverage

`bun run test:coverage` — v8 floors enforced in `vitest.config.ts`:
statements 84 / branches 74 / functions 78 / lines 85.5, fast tier only
(`*.slow.test.*` excluded). Floors fail the build; raising them after real
coverage improves is the ratchet move.

## Electron lanes

Main-process code lives in `electron/`; packaging uses electron-forge (config
in `package.json`).

```bash
bun run electron:compile    # bundle electron/main.ts → electron/main.js (CI gate)
bun run electron:dev        # compile + vite dev + electron-forge start (HMR shell)
bun run electron:pack       # vite build + compile + forge package (fast packaging smoke)
bun run electron:build      # vite build + compile + forge make (installer for host OS)
bun run electron:build:all  # makers for all platforms (squirrel, zip, dmg, deb, rpm)
```

The web build (`bun run build` → `dist/`) is separate — packaging runs
`vite build` first, then forge.

## E2E (Playwright)

```bash
bun run e2e         # fast tier: chromium only, --grep-invert @slow — default for UI changes
bun run e2e:all     # full matrix: 5 projects incl. @slow (adhoc/nightly, not per-change)
bun run e2e:ui      # interactive UI mode
bun run e2e:headed  # headed browser
bun run e2e:debug   # step-through debugging
```

Specs live in `e2e/` (`golden-path`, `primary-cta`, `seasonal-tournament`,
`v13-surfaces`, `v25-archetypes`, `residual-routes`). Tag a spec
`{ tag: '@slow' }` when it drives a long session. The config starts the dev
server automatically.

## Headless sim diagnostics

```bash
bun run oracle:daily      # 1000-week sim → docs/reports/daily-balance-report.md
bun scripts/soak.mjs      # 40-week soak — faster long-run smoke
```

`oracle:daily` (`scripts/daily_oracle.ts` wrapping
`scripts/simulation-harness.ts`) reports treasury tracking, kill rate vs the
~8% weekly-arena design floor, style meta-drift, and economic recommendations.
For targeted questions (matchup matrix, liveness, one fight) see the
`sim-diagnostics` skill's full harness map.
