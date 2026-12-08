# Fold proposal into more-better SKILL.md + .claude/ scanner coverage + skill/agent consolidation (2× validated)

Fold the proposal's additive parts into more-better SKILL.md, fix its dangling refs, extend the scanner to cover .claude/ paths end-to-end (PATH_RE + index roots + generated-prefix allowlist), then audit agents/skills for real overlaps with adjudicated merges.

## Validation results (two passes against live code)

| Claim                                                       | Verdict                       | Evidence                                                                                                                                                                                                                                                        |
| ----------------------------------------------------------- | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.claude/agent-contract.md` + `repo-commands` skill missing | **APPROVED**                  | Referenced at `SKILL.md:23-24`; neither exists anywhere                                                                                                                                                                                                         |
| `PATH_RE` lacks `.claude/`                                  | **APPROVED**                  | `skill-path-scan.mjs:28`                                                                                                                                                                                                                                        |
| PATH_RE alone suffices                                      | **DISPROVED**                 | `repoFileIndex()` roots (line 82) = `['src','scripts','docs','e2e','test','public']` — `.claude/` globs resolve via index → roots must gain `.claude`                                                                                                           |
| Index alone suffices                                        | **DISPROVED (2nd pass)**      | `.claude/backups/` exists locally but is **gitignored** (`.gitignore:40`) and referenced by `lore-keeper.md:43,58` + `bard.md:55,95` → resolves locally, fails clean CI — the same miss-class as `scripts/out`. Needs `GENERATED_PREFIXES += '.claude/backups'` |
| `.claude/agent-journals/` refs                              | **VERIFIED SAFE**             | tracked (not ignored), exists locally → resolves on clean CI via fs+index                                                                                                                                                                                       |
| Blast radius after all 3 fixes                              | **VERIFIED = 1 literal miss** | 33 `.claude/` refs resolve; `agent-contract.md` stays flagged (real bug — doc fix covers); globs resolve post-index-extension                                                                                                                                   |
| Specs need new exports                                      | **APPROVED**                  | `extractPaths` (:107), `repoFileIndex` (:69) module-private; isMain gate makes import safe                                                                                                                                                                      |
| bolt ↔ perf-auditor overlap                                 | **DISPROVED**                 | intentional split — auditor audits, bolt implements; keep both                                                                                                                                                                                                  |
| palette ↔ polish overlap                                    | **APPROVED**                  | both are micro-UX/a11y single-improvement agents (add-delight vs remove-friction framing) — prime merge/modes candidate                                                                                                                                         |
| curator ↔ lens overlap                                      | **PARTIAL**                   | adjacent but distinct verbs (surface datum vs ship chart) — adjudicate                                                                                                                                                                                          |
| "When to use" section convention                            | **NOVEL**                     | zero other SKILL.md files use it — more-better gets it first                                                                                                                                                                                                    |
| CLAUDE.md/docs-audit bloat                                  | **DISPROVED**                 | CLAUDE.md = 44 lines; audits already split `engineering/` live vs `archive/audits/` frozen; `docs/audit/` doesn't exist                                                                                                                                         |
| Boilerplate-tax paths missing                               | **DISPROVED**                 | runner skills + verify-implementation/honest-assessment/ui-honesty-audit/guard-ratchet already encode it                                                                                                                                                        |

## Status (as work lands — incl. parallel-session commits)

- ~~Phase T~~ **DONE** — 6 spec cases authored, observed RED (missing exports, missing allowlist) → `3c2a0ab00`
- ~~Phase I scanner~~ **DONE** — PATH_RE + index roots + `.claude/backups` allowlist + exports; 12/12 green → `3c2a0ab00` + prettier `0d1d47a43`
- ~~Phase I SKILL.md~~ **DONE** — When-to-use + Steps + 2 anti-patterns + P1 guard line → `ffd4a09b6`; Principle 2 repointed to now-real `.claude/agent-contract.md` (created by `18ae07a69`, injected via `scripts/run-agents.mjs`)
- ~~Phase C merges~~ **DONE** — adjudicated: palette→polish + curator→lens (`0dac75f34`/`905988fe9`/`f611dcf1b`); parallel session extended: lore-keeper→bard, combat-engine-reviewer→engine-reviewer, shared contract materialized + guard (`agentContract.guard.test.ts`); CLAUDE.md roster fixed (`3571fed31` + user edit)
- ~~frictionReport spec~~ **FIXED** — was fast-tier subprocess spec tripping `DOM_GLOBALS_RE` on the word "window"; renamed `.slow.test.ts` + `@vitest-environment node` pragma (`eb799088c`/`6f64cc790`)
- ~~Phase V~~ **DONE** — 1051 files / 11,193 tests green; type-check + lint clean; scanner 397 refs resolve

## Phase T — specs FIRST (author + observe RED before ANY production edit)

Extend `src/test/scripts/skillPathScan.generated.test.ts`:

1. `extractPaths(...)` emits `.claude/` refs — **RED** (prefix + export missing)
2. `repoFileIndex()` contains `.claude/skills/` entries — **RED** (roots + export missing)
3. `resolvePath('.claude/skills/*/SKILL.md', repoFileIndex())` truthy — **RED** (glob needs index)
4. `resolvePath('.claude/agents/*.md', repoFileIndex())` truthy — **RED**
5. `isGeneratedPath('.claude/backups/narrative/x.md')` → true; `resolvePath` of a `.claude/backups/*` ref against an EMPTY index → truthy — **RED** (simulates clean CI where the gitignored dir is absent)
6. Regression pin: non-generated missing paths still null

**Gate:** all new cases RED for the right reasons before touching production code.

## Phase I — implement (after RED observed)

1. `scripts/skill-path-scan.mjs`: `export` `extractPaths` + `repoFileIndex`; `PATH_RE` += `\\.claude`; index roots += `'.claude'`; `GENERATED_PREFIXES` += `'.claude/backups'`.
2. Scanner re-run → flags `agent-contract.md` (expected — the real dangling ref).
3. `.claude/skills/more-better/SKILL.md`:
   - Fix Principle-2 refs → `AGENTS.md` (Agents section) + `.claude/CLAUDE.md`; `package.json` scripts via runner skills
   - Add `## When to use` (triggers) + `## Steps` (4-step loop: remove friction → craft invariants → scoped verification loops → leave it lighter)
   - Anti-patterns += 2 (one-off over-engineering; skipping scoped verification)
   - Add one line to Principle 1 citing findings→guardrails via this very change (`.claude/` coverage was a found miss turned into a guard)
   - Don't weaken Principles/Friction-audit/Output

## Phase C — consolidation audit (adjudication-gated)

1. Read all 22 agent mandates + 36 skill descriptions; build the overlap matrix: **`palette`↔`polish`** (recommend merge into one with add/remove modes per Principle 3); `curator`↔`lens` (likely keep — verify); `bolt`↔`perf-auditor` (verified intentional split — no action); narrative cluster (`narrative-agent`/`bard`/`media-agent`/`lore-keeper` — verify distinct scopes).
2. **DECISION-GATE** — present matrix + recommendations; merges only after explicit user approval.
3. Convention documentation (one line max): audit-cycle archival is already convention (`archive/audits/`) — if undocumented, one line into `AGENTS.md` docs-layout, not a new doc.
4. Approved merges: edit agent files + `.claude/CLAUDE.md` agent list + re-run scanner (`.claude/` refs now covered).

## Phase V — verification

- `src/test/scripts/` specs green; `node scripts/skill-path-scan.mjs` → 0 unresolved; slow guard green; `bun run test` + `type-check` + `lint`; prettier.

## Risks

- `repoFileIndex` walks local fs — indexes local-only files; harmless (index = "what exists").
- `.claude/backups` allowlist breadth — limited to that dir; other gitignored `.claude/` paths (none referenced today) still flag — correct behavior.
- `repo-commands` fix is editorial (prose ref, scanner-blind by design).
