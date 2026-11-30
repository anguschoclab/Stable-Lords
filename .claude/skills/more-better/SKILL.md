---
name: more-better
description: >-
  Raise throughput AND craft together by removing friction at its source
  instead of adding process. Use when the user asks how to go faster without
  cutting quality, complains about repetition/overhead/boilerplate, wants a
  workflow/tooling audit, or before adding a new doc, guard, agent, or skill
  (to check whether it removes friction or adds it). Grounds every claim in
  measured repo signals (git log, line counts, duplication, test timings).
---

# More Better

Volume vs. quality is a false trade-off when the overhead is the bottleneck.
Remove the friction and repetition, and energy goes to the work itself.

## When to use

- Implementing features, events, UI surfaces, or player actions
- Tuning combat balance, economy scaling, AI behavior, or sim throughput
- Refactoring modules, removing duplication, or pruning dead code
- Auditing performance, determinism, narrative fidelity, or UI honesty
- Before adding a doc, guard, agent, or skill — check it removes friction

## Steps

1. **Remove friction and repetition first.** Before writing bespoke code or
   manual steps, look for existing scripts, shared helpers, templates,
   data-driven tables, or batch/headless runners that already do it.
2. **Set craft invariants up front.** Define what "better" means before
   editing: determinism, balance guardrails, narrative/UI accuracy, clean
   type/lint boundaries — scoped to the change, not the whole suite.
3. **Iterate in verification loops.** Make focused changes and validate
   with the relevant headless sim, domain test, or static check — inspect
   real outputs rather than guessing.
4. **Leave it lighter.** Remove dead exports, leftover artifacts, and
   redundant paths found along the way so the next pass starts cheaper.

## Principles

1. **Automate the bar, don't police it.** A rule that's re-explained in prose
   should become a guard, a lint, or a generator. Prose drifts, ratchets don't.
   A found miss is a guard waiting to happen — `.claude/` doc refs went
   unchecked until `skill-path-scan` learned the prefix.
2. **One source, many consumers.** Repeated text (agent preambles, command
   tables, skill boilerplate) lives in one file; everything else points to it.
   The shared agent rules live in `.claude/agent-contract.md` (repo commands,
   boundaries, journal mechanics, verify, commit format — injected into agent
   prompts by `scripts/run-agents.mjs`); repo-wide conventions live in
   `AGENTS.md`, and commands in `package.json` scripts surfaced through the
   `repo-commands` skill.
3. **One owner per job.** Two agents or skills that do the same job get merged
   into one with modes, not kept as near-twins that drift apart.
4. **Data rows, not new files.** A new invariant should be a row in a baseline
   (see `guard-ratchet`), not a new version-stamped test.
5. **Keep the inner loop fast.** Fast tier < ~2s/file; expensive checks run
   when their paths change, not on every edit.
6. **Promote what you learn.** A lesson recorded twice (journal, review
   comment, repeat fix) gets promoted into automation or the shared contract.
7. **Subtract before adding.** Before proposing new process, show what it
   removes. Net process must shrink or pay for itself.

## Friction audit (measure, don't guess)

Start with the built-in report:

```bash
node scripts/friction-report.mjs            # last 60 days
node scripts/friction-report.mjs --days 30  # custom window
```

It prints the commit-type mix (product vs process), the rework rate
(fix/revert share), and files re-fixed within 7 days. Then check:

- **Duplication:** repeated headings/lines across `.claude/agents/*.md`,
  `.claude/skills/*/SKILL.md`, and `docs/` (`bunx jscpd` for code).
- **Version-stamped artifacts:** guards/docs named after a plan version
  (`ls src/test/megaplan | grep -E 'v[0-9]+'`).
- **Inner-loop cost:** `bun run test` wall time, slowest fast-tier files,
  `type-check` rebuild behaviour.
- **Thin wrappers:** skills/scripts/agents that only restate another source.

## Output

Report signals with numbers, then ≤6 recommendations ranked by
(friction removed × frequency) ÷ effort. For each: the evidence, the change,
what it deletes, and the guard that keeps it from coming back.

## Anti-patterns

- Fixing process overhead with more process docs
- A new megaplan version that adds tests but retires none
- Copy-pasting a boundary rule into the Nth agent file
- A new agent or skill whose job an existing one already owns
- Building a shared abstraction for a task that happens once
- Skipping the scoped verification loop to ship faster
- Running the slow/e2e matrix as a routine check
