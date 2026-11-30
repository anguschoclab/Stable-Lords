# "More Better" friction-removal sweep: shared agent contract, guard baselines, skill fold, friction metrics

Implement the more-better recommendations in five green commits, test-first: extract a shared agent contract while merging 4 near-twin agents (23→19), convert ~25 version-stamped guard specs into one baseline-driven ratchet plus merged semantic specs, fold 20 thin skills into a repo-commands skill and domain test-maps (41→~21), codify journal→automation promotion, and drop --force from type-check.

## Status (as of 2026-11-30, synced `fa8879247`)

- ✅ **Commit 1 landed** (`fa71f21b` pushed): `--force` dropped from `type-check`; `friction-report` npm alias added; plan file committed.
- ✅ **W1 landed upstream** — committed/pushed externally as `2444ff620` (agent rewrites + bard/engine-reviewer merges + deletions + GUARD_REGISTRY), `18ae07a69` (contract + guard + remaining rewrites + journal banners), `3571fed31` (run-agents prepend + roster + journal README). 19 agents; `agentContract.guard` + `testQualityAudit` green at HEAD.
- ⚠️ **Upstream divergence:** remote pre-merged `palette`→`polish` and `curator`→**`lens`** (opposite of drafted lens→curator — adopted upstream's direction). Journals use "pre-merge history" header pointers, not content appends. `frictionReport.test.ts` → renamed `.slow.test.ts` + `node` pragma upstream (same fix path as local).
- ✅ **Skills fold landed** (`5123a8cb1`): all 20 runner dirs deleted; `repo-commands` absorbs them; 9 domain skills carry Test-map sections; refs repointed (AGENTS.md, 6 agents, narrative-templates/more-better). 23 skills / 364 refs resolve.
- ✅ **W2 guards baseline landed** (`e4ee68f3f` renames/deletes, `095f62e19` docs, `d7b3ba8e4` consolidation) — `invariants.baseline.json` (144 rows, 13 kinds) + `invariants.guard.test.ts` green-first; 21 v-specs row-migrated/merged (dedupContracts, narrativeData, traitsData, weatherData, canonData), 8 renamed to subject names; registry + ledger pairs repointed; ambient-drift relaxations documented (orphan 184→185, jscpd 96→98). Megaplan 428 fast + 13 slow green; full suite 1036 files / 11,250 tests green; type-check + lint clean.
- ✅ **W4/W5 + Phase-0 residuals closed** (`58a5ca98a`) — deleted-skill `treeAbsent`/`notMatches` rows pin `.claude/` + `docs/` + root docs against stale runner-skill path refs (148 rows green); journal README carries the promotion rule (agent-contract.md already did); `run-agents --dry-run` lists 19 agents; `friction-report` exit-clean; merged specs pass `bun test` (177). `friction-report` npm alias + `--force` drop landed in commit 1.
- ⬜ **Remaining:** none — sweep complete.

## Parallel track — fold plan (COMPLETE)

Record of the sibling plan (`plan-more-better-fold.md`) — folded in here so
this doc is the single ledger for the sweep.

**Goal:** fold the external more-better proposal into `more-better/SKILL.md`,
fix its dangling refs, extend `skill-path-scan` to cover `.claude/` paths
end-to-end (`PATH_RE` + index roots + generated-prefix allowlist), then audit
agents/skills for real overlaps with adjudicated merges.

### Validation results (two passes against live code)

| Claim                                                       | Verdict                       | Evidence                                                                                                                                                                                                                                                        |
| ----------------------------------------------------------- | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.claude/agent-contract.md` + `repo-commands` skill missing | **APPROVED**                  | Referenced at `SKILL.md:23-24`; neither exists anywhere                                                                                                                                                                                                         |
| `PATH_RE` lacks `.claude/`                                  | **APPROVED**                  | `skill-path-scan.mjs:28`                                                                                                                                                                                                                                        |
| PATH_RE alone suffices                                      | **DISPROVED**                 | `repoFileIndex()` roots = `['src','scripts','docs','e2e','test','public']` — `.claude/` globs resolve via index → roots must gain `.claude`                                                                                                                     |
| Index alone suffices                                        | **DISPROVED (2nd pass)**      | `.claude/backups/` exists locally but is **gitignored** (`.gitignore:40`) and referenced by `lore-keeper.md:43,58` + `bard.md:55,95` → resolves locally, fails clean CI — the same miss-class as `scripts/out`. Needs `GENERATED_PREFIXES += '.claude/backups'` |
| `.claude/agent-journals/` refs                              | **VERIFIED SAFE**             | tracked (not ignored), exists locally → resolves on clean CI via fs+index                                                                                                                                                                                       |
| Blast radius after all 3 fixes                              | **VERIFIED = 1 literal miss** | 33 `.claude/` refs resolve; `agent-contract.md` stays flagged (real bug — doc fix covers); globs resolve post-index-extension                                                                                                                                   |
| Specs need new exports                                      | **APPROVED**                  | `extractPaths`, `repoFileIndex` module-private; isMain gate makes import safe                                                                                                                                                                                   |
| bolt ↔ perf-auditor overlap                                 | **DISPROVED**                 | intentional split — auditor audits, bolt implements; keep both                                                                                                                                                                                                  |
| palette ↔ polish overlap                                    | **APPROVED**                  | both are micro-UX/a11y single-improvement agents (add-delight vs remove-friction framing) — prime merge/modes candidate                                                                                                                                         |
| curator ↔ lens overlap                                      | **PARTIAL**                   | adjacent but distinct verbs (surface datum vs ship chart) — adjudicate                                                                                                                                                                                          |
| "When to use" section convention                            | **NOVEL**                     | zero other SKILL.md files use it — more-better gets it first                                                                                                                                                                                                    |
| CLAUDE.md/docs-audit bloat                                  | **DISPROVED**                 | CLAUDE.md = 44 lines; audits already split `engineering/` live vs `archive/audits/` frozen; `docs/audit/` doesn't exist                                                                                                                                         |
| Boilerplate-tax paths missing                               | **DISPROVED**                 | runner skills + verify-implementation/honest-assessment/ui-honesty-audit/guard-ratchet already encode it                                                                                                                                                        |

### Status — all phases landed

- ~~Phase T~~ **DONE** — 6 spec cases authored, observed RED (missing exports, missing allowlist) → `3c2a0ab00`
- ~~Phase I scanner~~ **DONE** — `PATH_RE` + index roots + `.claude/backups` allowlist + exports; 12/12 green → `3c2a0ab00` + prettier `0d1d47a43`
- ~~Phase I SKILL.md~~ **DONE** — When-to-use + Steps + 2 anti-patterns + P1 guard line → `ffd4a09b6`; Principle 2 repointed to now-real `.claude/agent-contract.md` (created by `18ae07a69`, injected via `scripts/run-agents.mjs`) → `fa8879247`
- ~~Phase C merges~~ **DONE** — adjudicated: palette→polish + curator→lens (`0dac75f34`/`905988fe9`/`f611dcf1b`); parallel session extended: lore-keeper→bard, combat-engine-reviewer→engine-reviewer, shared contract materialized + guard (`agentContract.guard.test.ts`); CLAUDE.md roster fixed (`3571fed31` + user edit)
- ~~frictionReport spec~~ **FIXED** — was fast-tier subprocess spec tripping `DOM_GLOBALS_RE` on the word "window"; renamed `.slow.test.ts` + `@vitest-environment node` pragma (`eb799088c`/`6f64cc790`)
- ~~Phase V~~ **DONE** — 1051 files / 11,193 tests green; type-check + lint clean; scanner 398 refs resolve

### What this leaves for the sweep

- The runner-skill deletion list is unchanged — `.claude/skills/<name>` refs in
  docs/agents get repointed in W2's repoint step.
- `agent-contract.md` now existing means SKILL.md Principle 2 cites it
  directly again (`fa8879247`) — no residual dangling refs.
- Guard-baseline W3 is untouched by this track.

## Summary

Turn the "more better" audit into landed changes across five workstreams. Each workstream is authored test-first where a new invariant is introduced, and lands as its own commit so the suite stays green between steps.

Decisions confirmed with user: near-twins-only agent merges; full skill fold (slash commands like `/combat-sim` are retired); full mechanical-guard migration; drop `--force` from the single `type-check` script.

## Validation of draft assumptions (codebase-audited)

**Approved as drafted:**

- 20/23 agents carry the boilerplate (Repo Commands / Boundaries / journal / `Commit directly to main`); the 3 reviewers (`engine-reviewer`, `combat-engine-reviewer`, `perf-auditor`) don't — grep-verified.
- `.agents/agents` is a symlink to `../.claude/agents` — deletions propagate to `agy` discovery automatically; `launch.json`, `settings.local.json`, `e2e/` carry no agent/skill refs.
- `megaplan` is a NON_MIRROR dir (not in `CATEGORY_DOMAIN`) — merged semantic specs importing prod modules are legal; zero-prod-import specs are exempt from category conformance.
- Suffix taxonomy accepts all planned names (`<subject>.guard.test.ts`; `guard` is a category qualifier).
- `collectSizes()` skips test files — merged spec size triggers no `fileBudget`/`FN_LINE_CEILING` violation.
- `type-check` — `buildConfigIntegrity` only asserts the script contains `tsc --build` (still true sans `--force`); the test's own subprocess keeps `--force`; `*.tsbuildinfo` is gitignored so clean CI full-builds anyway.
- `v11Dedup`'s `PROD_CLUSTER_CEILING=50` subprocess check is strictly weaker than `duplication.guard`'s `SRC_TO_SRC_BASELINE=29` live ledger — retirement is sound.

**Corrected by audit:**

- **`scripts/friction-report.mjs` and `src/test/scripts/frictionReport.test.ts` already exist** (commits `92962e86a`, `51c129043`) and match the more-better skill doc exactly (`--days`, three sections, exit-clean). W4 becomes verify-only + an optional `package.json` alias — no script authoring.
- **`v11Wiring.contract`** is a consumer-graph check (exports-consumed / symbol-consumed), not a literal probe → stays as renamed `wiringContracts.guard.test.ts`.
- **`v14EntryPoints`** is a composite allowlist check (`ALLOWED_CALLERS` map + `DEAD_SURFACE` + session-routing) → rename `entryPoints.guard.test.ts`; its allowlists move to `invariants.baseline.json` ONLY if a dedicated `callAllowlist` row kind proves clean; otherwise the data stays in-spec (it's already allowlist-shaped).
- **Row schema needs more kinds than drafted:** `treeAbsent`/`treeCount` (v11DeadSurface symbol-absence, v30Surface name-collision counts — scan `src/` recursively via `walkTsFiles`), `fileMaxLines` (v11Restructure: passes when file is absent OR ≤N lines), `fnMaxLines` (v12/v18/v19Srp via `collectSizes`, single census shared across rows), plus the `exists`/`notExists`/`contains`/`notContains`/`occurrencesAtMost` set.
- **`v12Dedup`** imports `ZERO_WARRIOR_FIELDS` — port the emitted literal as a `notContains` row pattern; verify during migration.
- **`duplication.guard.test.ts` registered pairs reference three doomed filenames**: `StyleMeterTable.test.tsx|v20Components.guard.test.tsx`, `v20Narrative|v21Narrative`, `skillBreakpoints.ts|v22Canon.guard.test.ts`. Its stale-entry invariant will fail on rename — the ledger must be updated in the same commit.
- **`runnerGroups.json` lists `v20Components.guard.test.tsx` as isolated** — after renames, regenerate via `bun scripts/test-audit-scan.mjs` (regenerates runnerGroups + auditBaseline together; never hand-edit).
- **GUARD_REGISTRY enumerates ALL `src/test/megaplan/*.test.*` files** (not just `*.guard.*`) and rejects stale keys — every deletion/rename must be mirrored, plus the "All 28 current guards" comment.
- **Skill names collide with surviving `package.json` script names** (`narrative-validate`, `type-check`, `lint-code`, `format-code`, `build-app`, `test-coverage`, `e2e*`): only skill-pointer references (`.claude/skills/<name>/`, "the `<name>` skill") get repointed — `bun run <name>` references stay.
- **8 agent files** (`bard, chaos-weaver, crisis-agent, finance-agent, lore-keeper, media-agent, narrative-agent, recruitment-agent`) **and 7 surviving skills** (`combat-domain, narrative-templates, rival-ai, sim-diagnostics, stable-management, tournament-cycle, warrior-development`) reference doomed skill names — repoint during their rewrites.
- **`v18Dedup` lists `v12Dedup.guard.test.ts` in an offenders array** — ported rows drop deleted files from `files` lists (missing files read `''` so it wouldn't break, but keep rows honest).
- **`testSuiteAudit.guard.test.ts`** is already a generic contract spec — keep as-is (not a v-stamp, no migration).
- `git mv` for all renames to preserve history.

## Phase 0 — Author new guards FIRST (test-first)

1. **Write `src/test/megaplan/agentContract.guard.test.ts`** + create `.claude/agent-contract.md` (full content — it must exist for the guard): guard asserts (a) contract exists, (b) every `.claude/agents/*.md` references `.claude/agent-contract.md`, (c) boilerplate denylist absent from agent files ('Commit directly to main', 'agent-journals/ is tracked agent memory', 'conventional-commit title', a `## Repo Commands` heading, a `## Boundaries` heading), (d) journal-file parity (each agent's `.claude/agent-journals/NAME.md` exists). Register in GUARD_REGISTRY. → **RED now** (boilerplate present, no contract refs); stays red through W1 until the agent rewrite lands. It may land in the W1 commit as its RED→GREEN driver, or land green-by-adding-allowlist then tighten — simplest: same commit, written first.
2. **Write `src/test/megaplan/invariants.guard.test.ts` + `invariants.baseline.json`** with rows ported 1:1 from every mechanical v* assertion → **must be GREEN immediately** (these pin current state — a red row means the port is wrong; fix the row, never the code). Include a meta-test validating the baseline itself: unique ids, required fields per kind, repo-relative posix paths, compilable patterns. Register in GUARD_REGISTRY.
3. **v\* spec deletions happen only after the rows are proven green** — deletion commit also updates GUARD_REGISTRY, `duplication.guard` ledger pairs, and regenerates `runnerGroups.json`.
4. Skills fold introduces no new test — `skillPathScan.guard.slow.test.ts` is the existing gate; additionally add `treeAbsent`/`notContains` rows to the baseline covering `.claude/skills/<deleted-name>/` path strings in `.claude/` + live docs so removed-skill refs can't silently persist. `frictionReport.test.ts` already exists and passes — W4 needs no new tests.

## Workstream 1 — Agent contract + merges (23→19)

### New file: `.claude/agent-contract.md`

Sections extracted from the 20 boilerplate agents' shared core (verified shape: `## Repo Commands` → `## Repo Pointers` → `## Boundaries` (Always/Ask/Never) → journal → `## Process` w/ VERIFY+PRESENT → avoids → closer):

- **Repo Commands** — `bun run test` (vitest fast tier; `test:bun` = separate bun-parity job), `bun run test:slow` only for sim/pipeline/determinism paths, `bun run type-check` (regenerates `routeTree.gen.ts` — never bare `tsc`), `bun run lint` / `bun run format` / `bun run build`; read `.claude/CLAUDE.md` + `AGENTS.md` first.
- **Boundaries** — Always: one small verified change; fast tier + lint + type-check before committing. Ask first: new dependencies, architectural changes, `package.json`/`tsconfig*.json` edits. Never: `Math.random()`/seeded-RNG reordering on sim paths (`docs/engineering/rng-policy.md` seed table is load-bearing; shard seeds stay position-independent), breaking changes, push/force-push/remotes, hand-editing generated files (`routeTree.gen.ts`, `runnerGroups.json`, `auditBaseline.json`, `docs/reports/*`).
- **Journal** — read `.claude/agent-journals/<name>.md` before starting; append-only dated `## YYYY-MM-DD - [Title]`; codebase-specific learnings only; entry commits with the work.
- **VERIFY** — `bun run format`, `bun run lint`, `bun run test`, `bun run type-check`; `bun run test:slow` when sim/pipeline/determinism paths are touched.
- **PRESENT** — commit to current branch, conventional-commit title, body = What / Why / Expected impact / Evidence.
- **Stop rule** — nothing safe worth doing → commit nothing, say so.
- **Promotion rule** (rec 5) — a lesson surfacing twice (repeat journal entry, repeat fix) gets promoted into this contract, a baseline row, or a skill; a file re-fixed within 7 days (per `scripts/friction-report.mjs`) is a ratchet candidate.

### Rewrite 17 surviving boilerplate agents (post-merge set)

`arena-architect, bard, bolt, chaos-weaver, crisis-agent, curator, finance-agent, governance-agent, mason, media-agent, narrative-agent, polish, recruitment-agent, rivalry-agent, scout, scribe, sentinel` — each keeps: frontmatter (`name`/`description`, updated on merged files), persona intro, a 'Contract: `.claude/agent-contract.md`' pointer line covering commands/boundaries/journal/verify/commit-format, domain pointers/instincts, and `## Domain boundaries` holding only agent-specific bullets (e.g. finance's `logFinanceEvent` invariant, bolt's measure-first rule). Shared sections deleted. During rewrite, repoint doomed-skill references inside these files (8 carry them — see audit).

### Merges — fold absorbed agent verbatim into survivor; keep the union of pointers

- `palette.md` → **`polish.md`** (delight + ARIA/focus/keyboard block kept verbatim; description updated to cover a11y+delight)
- `lens.md` → **`curator.md`** (charts = one surfacing mode; recharts/`chart.tsx`/series-in-selectors pointers kept)
- `combat-engine-reviewer.md` → **`engine-reviewer.md`** (two scopes: determinism/RNG/pipeline + combat invariants; drop the cross-defer sentence)
- `lore-keeper.md` → **`bard.md`** (narrative templates + origins/traits/arena-lore pools unified; grow-and-prune mission merged)

Journals: append `palette.md`→`polish.md`, `lens.md`→`curator.md`, `combat-engine-reviewer.md`→`engine-reviewer.md`, `lore-keeper.md`→`bard.md` under `## Merged from <name>`; delete absorbed journal + agent files.

### `scripts/run-agents.mjs`

- `buildPrompt` prepends contract text in both modes; `--inject` sends contract + agent body.
- Header comment: reviewer list becomes `engine-reviewer`, `perf-auditor`.

### Reference updates

`.claude/CLAUDE.md` agent list (drop 4 names, note the contract); `.claude/agent-journals/README.md` (promotion rule); `AGENTS.md` (skills+agents sections).

## Workstream 2 — Guards as data rows

### `src/test/megaplan/invariants.baseline.json`

Row: `{id, kind, note, files?, candidates?, dir?, pattern?, flags?, max?, file?}` — kinds: `exists`, `notExists`, `contains`, `notContains`, `occurrencesAtMost`, `fileMaxLines`, `fnMaxLines`, `treeAbsent`, `treeCount`. Runner uses `_probeHelpers` + `walkTsFiles`/`listTsFiles` (`src/test/_helpers/fsWalk.ts`) + one shared `collectSizes()` for all `fnMaxLines` rows.

### Migrate → delete (test-first: rows proven green first)

| Spec                                 | Disposition                                                                                                                                                                           |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `v11DeadSurface`                     | `notExists`/`notContains`/`treeAbsent` rows                                                                                                                                           |
| `v11Restructure`                     | `fileMaxLines` rows (pass if file absent OR ≤1600→TARGET_BUDGET — port actual constant)                                                                                               |
| `v11Wiring.contract`                 | **keep as code** → rename `wiringContracts.guard.test.ts` (`git mv`)                                                                                                                  |
| `v11Dedup` (slow)                    | helper-existence → rows; ceiling check retires (redundant w/ `duplication.guard`)                                                                                                     |
| `v12Dedup`, `v18Dedup`, `v19Dedup`   | exists/`notContains` rows; drop doomed filenames from `files` lists                                                                                                                   |
| `v12Srp`, `v18Srp`, `v19Srp`         | `fnMaxLines` rows (`FN_BUDGET=60` per file)                                                                                                                                           |
| `v14EntryPoints`                     | rename `entryPoints.guard.test.ts`; move `ALLOWED_CALLERS`+`DEAD_SURFACE` into baseline only if a `callAllowlist` row kind stays clean — else keep in-spec (it's already data-shaped) |
| `v14PipelineDocs`                    | semantic → `git mv` `pipelineDocs.guard.test.ts`                                                                                                                                      |
| `v18Preservation`, `v19Preservation` | `contains`/`notContains`/`exists` rows                                                                                                                                                |
| `v20Wiring`                          | `git mv` `offseasonWiring.guard.test.ts`                                                                                                                                              |
| `v20Components`                      | `git mv` `styleMeterProjection.guard.test.tsx` (single-assertion spec; name it after its real subject)                                                                                |
| `v20+v21+v29Narrative`               | merge → `narrativeData.guard.test.ts` (union of describes; dedupe repeated `expectUniqueStrings` assertions — keep once per pool)                                                     |
| `v20+v21+v29Traits`                  | merge → `traitsData.guard.test.ts`                                                                                                                                                    |
| `v21Weather` + `v29WeatherStamina`   | merge → `weatherData.guard.test.ts`                                                                                                                                                   |
| `v22Canon` + `v23Canon`              | merge → `canonData.guard.test.ts`                                                                                                                                                     |
| `v25Archetypes`                      | `git mv` `archetypes.guard.test.ts`                                                                                                                                                   |
| `v27Tournament`                      | `git mv` `tournamentData.guard.test.ts`                                                                                                                                               |
| `v30Surface`                         | `notContains`/`notExists`/`treeCount` rows                                                                                                                                            |

### Same-commit bookkeeping (the audit-critical part)

- `GUARD_REGISTRY`: remove all retired keys; add `agentContract.guard.test.ts`, `invariants.guard.test.ts`, merged/renamed names; update the "All 28 current guards" comment.
- `duplication.guard.test.ts`: update/remove the 3 registered pairs referencing doomed filenames (live-ledger invariant fails otherwise); rerun to catch any novel pairs the merged files create.
- Regenerate `runnerGroups.json` + `auditBaseline.json` via `bun scripts/test-audit-scan.mjs` (renames move the `v20Components` isolated entry).
- `docs/INDEX.md` ×2 `v14PipelineDocs` mentions; `docs/MEGAPLAN_BACKLOG.md` `v29WeatherStamina` mention (~L111).
- `guard-ratchet` SKILL.md: "new structural invariant = baseline row, not a new spec".
- `docs/engineering/testing.md`: one-line note on the baseline convention near the GUARD_REGISTRY section.

Result: `src/test/megaplan/` 56 files → ~32 (27 v* gone; +invariants.spec+baseline+agentContract+4 merged+5 renames−4 merged-away).

## Workstream 3 — Skill fold (41→~21)

### New: `.claude/skills/repo-commands/SKILL.md`

Absorbs `run-all-tests` (tier table), `run-domain-tests` (path/title filtering), `lint-code`, `type-check` (documents new no-`--force` behavior), `format-code`, `build-app`, `test-coverage`, `run-electron`, `run-e2e-tests`, `run-headless-sim` (oracle+soak; harness map stays delegated to `sim-diagnostics`).

### Test-map sections into domain skills

`combat-sim`→`combat-domain`; `ai-agent`→`rival-ai`; `training-coach`→`warrior-development`; `recruitment-scout`→`stable-management`; `tournament-bracket`→`tournament-cycle`; `pipeline-seasonal`→`offseason-event` (+pipeline-dir line into `week-pipeline`); `integration-autosim`→`week-pipeline`; `economy-balance`→`stable-management`; `narrative-validate`+`orchestrate-narrative`→`narrative-templates`.

### Delete 20 skill dirs; repoint references

- Only skill-pointer refs die — `bun run <script>` references survive (audit-verified collision list).
- `AGENTS.md` skills list rewrite; 7 surviving skills' cross-refs; agent refs handled in W1; `README.md:41`; `src/test/scripts/narrativeValidatorExtension.slow.test.ts` comment (line 14).
- `skill-path-scan` auto-discovers dirs — no allowlist edit; new Test-map sections must cite only existing paths.

## Workstream 4 — friction-report + promotion

- **Script exists already** (verified output contract matches `frictionReport.test.ts` + more-better doc). Remaining: optional `"friction-report": "node scripts/friction-report.mjs"` alias in `package.json`; confirm doc/impl parity; that's it.
- Promotion rule lands in `agent-contract.md` + `.claude/agent-journals/README.md`.

## Workstream 5 — type-check

- `package.json`: `"type-check": "bunx tsr generate && node node_modules/typescript7/bin/tsc --build"` (drop `--force`). No test changes needed (audit-verified). `repo-commands` documents incremental behavior.

## Commit order (each lands green)

1. `chore: drop --force from type-check` — package.json + repo-commands note… (fold into W3's repo-commands if preferred; keep small commits)
2. `feat(meta): shared agent contract + near-twin agent merges` — contract file, agentContract guard (RED→GREEN in-commit), 17 rewrites, 4 merges, run-agents.mjs, CLAUDE.md/journal README, journals
3. `refactor(skills): fold 20 thin skills into repo-commands + domain test-maps` — new skill, 9 domain test-maps, 20 deletions, all repoints, AGENTS.md
4. `test(megaplan): invariants baseline absorbs v-stamped guards` — baseline+runner (green-first), merges/renames (`git mv`), deletions, GUARD_REGISTRY, duplication ledger, runnerGroups regen, doc refs, guard-ratchet/testing.md notes

## Verification

- [ ] `bun run test` — new guards green; GUARD_REGISTRY/stale-key checks pass
- [ ] `bun run test:slow src/test/megaplan/` — skillPathScan + merged semantic specs green
- [ ] `node scripts/skill-path-scan.mjs` — zero missing paths after skill fold
- [ ] `node scripts/friction-report.mjs --days 30` — matches committed test expectations
- [ ] `bun run type-check` (incremental now) + `bun run lint` clean; `bun run format` on touched files
- [ ] `bun scripts/test-audit-scan.mjs` — runnerGroups/auditBaseline regenerated, drift test green
- [ ] `bun scripts/run-agents.mjs --dry-run` — lists 19 agents
- [ ] `bun run test:bun` spot-check on new/merged specs (fs+JSON only, bun-safe by precedent of v18Srp)

## Risks / notes

- **Merge fidelity** — absorbed agents' domain pointers fold verbatim (palette's ARIA block, lens's chart.tsx notes, combat-reviewer's invariant list).
- **JSON regex escaping** in baseline patterns; each ported assertion keeps its original failure message as `note`.
- **`v14EntryPoints`/`v30Surface`/`v12Dedup`** — port conservatively; anything non-textual stays in a renamed spec rather than a forced row.
- **duplication.guard live ledger** — rename/delete invalidates registered pairs in the same commit or the suite goes red.
- **Slash-command loss** is intended (user-confirmed); knowledge lives in `repo-commands` + domain skills.
- **Archive docs** (`docs/archive/**`, `docs/MEGAPLAN_V*`) keep historical names verbatim — only live docs get repoints.
