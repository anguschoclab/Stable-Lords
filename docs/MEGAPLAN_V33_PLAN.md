# MEGAPLAN V33 — CI Restoration (daily reports push + skill-path scan)

Restore the two verified-broken CI paths promoted to `MEGAPLAN_BACKLOG.md` §A:
(a) `daily_sim`/`daily_bard` GH006 protected-branch push rejection, and the bard
dry-run path that committed MOCK templates; (b) the nightly `skillPathScan`
red on clean CI (skill docs legitimately reference gitignored `scripts/out/`
generated artifacts that never exist on a fresh checkout).

## Scope

| #   | Item                                                                                                                                                           | Backlog row |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| W1  | `skill-path-scan.mjs` generated-output allowlist — paths under `scripts/out/` describe _generated_ artifacts, not source drift; resolve unconditionally        | §A `CI`     |
| W2  | Bard dry-run write gate — `DRY_RUN` output must never reach `src/data/narrative/` or the committed report                                                      | §A `CI`     |
| W3  | Report delivery via branch + auto-PR — both daily workflows push to a dated bot branch and open a PR with auto-merge instead of `git push` to protected `main` | §A `CI`     |

Explicit non-goals: no workflow-token/bypass changes (user-side repo config);
no other §2 watch items; no engine/simulation changes (test:slow not gated
beyond the skillPathScan guard itself).

## Test-first schedule

**Phase T (RED-verified before any production edit):**

1. `src/test/scripts/skillPathScan.generated.test.ts` — a clean-checkout file
   index (no `scripts/out/` entries) still resolves `scripts/out/*` refs
   (literal, nested, and `*.json` glob) while a missing _non-generated_ path
   stays unresolved. Requires the scanner to become importable (functions
   exported; main body gated on `process.argv[1]` like `daily_bard.ts`'s
   `VITEST` guard).
2. `src/test/scripts/dailyBard.test.ts` — extend: `commit_to_archive(map,
dryRun)` writes zero files when `dryRun` is true.
3. `src/test/scripts/workflow-config.test.ts` — extend: both daily workflows
   push a dated bot branch + `gh pr create` + `gh pr merge --auto`, never a
   bare `git push` to the checked-out ref; `pull-requests: write` declared;
   bard commit step skipped under `DRY_RUN`.

**Phase I:** W1 scanner allowlist + importable exports; W2 `commit_to_archive`
`dryRun` param + `main()` final-sweep gate + workflow step `if:`; W3 both
YAMLs → dated branch + `gh pr create` + `gh pr merge --auto --squash`.

## Verification

- Phase-T specs observed RED before any production edit (assertion failures).
- `bun run test` + `type-check` + `lint` green.
- `node scripts/skill-path-scan.mjs` clean on a simulated fresh checkout
  (`scripts/out` moved aside → 8 unresolved refs today → 0 after).
- `workflow-config` pins green; YAML reviewed for `pull-requests: write`.
- Close-out: fold §A `CI` rows → §E in `MEGAPLAN_BACKLOG.md`; LEDGER + DEFERRED.

## Risks

- **Auto-merge needs repo setting** ("Allow auto-merge") and PR checks to
  actually run — `GITHUB_TOKEN` pushes do not trigger workflows, so the bot
  branch's CI requires `PAT_TOKEN` (already referenced by `daily_bard`) or the
  PR stays open for manual merge. Either way the report diff is delivered —
  strictly better than the current GH006 hard-fail. Residual recorded in
  DEFERRED.
- **Scanner allowlist breadth** — limited to `scripts/out/` only; other
  gitignored dirs (`archives/`) are not referenced by skill docs today.
- **DRY_RUN frozen at import** — `commit_to_archive` gains an explicit
  `dryRun` parameter defaulting to the module const so tests can exercise
  the gate without re-importing.
