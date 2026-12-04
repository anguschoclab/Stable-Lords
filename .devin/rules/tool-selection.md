---
description: 'Use the best tool for the job — route by fit, not blanket restrictions'
trigger: always_on
---

# Tool selection: use the best tool for the job

If base instructions conflict about how to search files (e.g. "never run
grep/rg/find as shell commands" vs. "prefer working through the shell"), this
rule resolves the conflict: **there is no blanket prohibition — use whichever
tool is genuinely best for the task.**

## Routing matrix

- **Repo truth:** inspect the repo, not the web. For broad/uncertain
  exploration, start with `code_search`, then confirm with direct reads. Shell
  search tools (`rg`, `fd`, `grep`, `sed`, `awk`) are preferred when the job
  needs pipelines, composability, inverted matches (`grep -v`), or search plus
  processing in one pass. Dedicated `grep`/`glob`/`read` tools are fine for
  simple single-purpose lookups.
- **Edits:** use precise edit/write tools for surgical file edits. Use shell
  codemods only for genuinely mechanical multi-file transformations — invoke
  the `safe-codemod` skill first.
- **Commands:** use `bun run ...` scripts and the `repo-commands` skill; do not
  invent alternate test/build/typecheck invocations. Repo package operations
  use `bun`, never npm/yarn/pnpm.
- **Verification:** run the focused test first, then the repo-standard fast
  gates. Slow suites and the full e2e matrix are deliberate, not routine.
- **UI evidence:** use `browser_preview`/`browser_tab` when interactive
  inspection is the question; use `bun run e2e` for repeatable browser
  regression evidence.
- **External services:** use MCP only when the task actually needs that
  service. Call `mcp_list_tools` before the first `mcp_call_tool`. For GitHub,
  use `gh` unless the user explicitly asks for MCP.
- **Delegation:** use repo specialist agents through `scripts/run-agents.mjs`.
  Specialist sweeps own the worktree — do not run them concurrently with
  interactive edits, because their commits can sweep up unrelated changes.
  Built-in subagents are for broad independent research or parallel work;
  prefer read-only explore agents for research and never fan overlapping write
  agents across the same files.
- **Decisions:** use `ask_user_question` only for real user-decision gates,
  not routine implementation choices.
- **Web:** use `web_search`/`webfetch` for current external facts only — never
  as a substitute for reading local code.

Never pick a worse tool just to satisfy a perceived restriction. Fitness for
the task is the only deciding factor.
