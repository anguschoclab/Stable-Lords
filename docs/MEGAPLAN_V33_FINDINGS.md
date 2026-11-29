# MEGAPLAN V33 — FINDINGS

Validation audit of the two §A CI rows (2026-11-29). Every claim re-verified
against live code.

## F1 — GH006 push failure (VERIFIED, mechanism confirmed)

| Claim                                                      | Evidence                                                                                                                                                                                                                                                                           |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Both workflows `git push` to protected `main`              | `daily_sim.yml:29`, `daily_bard.yml:40` — bare `git push` on the checkout ref                                                                                                                                                                                                      |
| `main` requires status checks; `GITHUB_TOKEN` can't bypass | Backlog §2 note (verified 2026-11-21, GH006 rejection); no report commits since `0bd4fe52a`                                                                                                                                                                                        |
| Bard MOCK output can be committed                          | `daily_bard.ts`: `request_bardic_inspiration` returns `"(Mock N)"` templates when `!model` (lines 251-261); they pass `templateStringSchema`; `commit_to_archive` (line 297) writes them unconditionally when `addedCount > 0`; the yml commits `src/data/narrative/` on every run |
| `DRY_RUN` plumbing exists but is unused for gating         | `daily_bard.yml:30` sets `DRY_RUN` when the key is absent; `daily_bard.ts:136` reads it; `main()` also unconditionally rewrites all narrative files in the final dedupe sweep (lines 427-430)                                                                                      |
| `PAT_TOKEN` fallback exists on the bard checkout           | `daily_bard.yml:17` `secrets.PAT_TOKEN                                                                                                                                                                                                                                             |     | secrets.GITHUB_TOKEN` — needed for PR-check triggering (GITHUB_TOKEN pushes fire no CI) |

## F2 — skillPathScan clean-CI red (VERIFIED, reproduced locally)

Simulated a fresh checkout (`scripts/out` moved aside) → **8 unresolved
refs**, all under `scripts/out/`:

- `guard-ratchet`: `scripts/out`
- `perf-audit`: `scripts/out/baseline.json`, `entries-in-loop.json`, `scan-in-loop.json`
- `sim-diagnostics`: `scripts/out`, `scripts/out/*.json`, `scripts/out/jscpd`, `knip-report.json`

Root cause: `resolvePath` (`skill-path-scan.mjs:106-119`) probes
`fs.existsSync` for literals and the repo file index for globs — generated
artifacts exist on neither surface until their producer runs. `scripts/out/`
is gitignored (`.gitignore:70` `out/` matches any level). These are
_output_ references — documenting where reports land — not source-path
drift; existence-checking them is a category error. Fix: `GENERATED_PREFIXES`
allowlist applied before resolution, currently `['scripts/out/']`.

## F3 — test surfaces (VERIFIED)

- `src/test/megaplan/skillPathScan.guard.slow.test.ts` — subprocesses the
  scanner; stays as the clean-CI gate.
- `src/test/scripts/dailyBard.test.ts` — spies `fs.promises` (not vi.mock);
  `DRY_RUN` is an import-time const → gate must be a parameter.
- `src/test/scripts/workflow-config.test.ts` — YAML string assertions; new
  pins follow the same style.
- Scanner self-execution: bottom block runs unconditionally on import → must
  gate behind `import.meta.url === pathToFileURL(process.argv[1]).href`
  (`pathToFileURL` already imported at line 21).
