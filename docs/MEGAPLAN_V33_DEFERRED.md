# MEGAPLAN V33 — DEFERRED

_Open deferred register — items are folded into `MEGAPLAN_BACKLOG.md` at
close-out._

| ID     | Item                                                                                                                                                                                                                                                                                                                                                                                           | Reason deferred                                                           |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| V33-D1 | Bypass-capable token for `daily_sim` — the report-PR opened by `GITHUB_TOKEN` fires no CI on the bot branch (token pushes are event-suppressed), so `gh pr merge --auto` only completes when `PAT_TOKEN` (or a GitHub App) is configured — or a human merges. `daily_bard` already falls back to `secrets.PAT_TOKEN`; `daily_sim` gained the same fallback but the secret is user-side config. | User-side secret/repo config — workflow side is as far as the repo can go |
