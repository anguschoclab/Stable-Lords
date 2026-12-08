# Daily Balance Report

## Simulation Results

- **Weeks Simulated:** 1000
- **Total Bouts:** 216899 (210613 weekly / 6286 tournament)
- **Kill Outcomes:** 24450 (23717 weekly / 733 tournament)
- **Unique Deaths:** 24450
- **Weekly Kill Rate:** 11.26% (design target 8–15%)
- **Rival Stable Gold:** mean 16687 / median 14240 (final week)

## Style Win Rates

- **PARRY-RIPOSTE:** 60.99%
- **TOTAL PARRY:** 60.60%
- **PARRY-LUNGE:** 52.63%
- **AIMED BLOW:** 52.04%
- **PARRY-STRIKE:** 50.72%
- **WALL OF STEEL:** 46.46%
- **STRIKING ATTACK:** 40.22%
- **SLASHING ATTACK:** 39.50%
- **LUNGING ATTACK:** 38.92%
- **BASHING ATTACK:** 33.50%

## Suggested Variable Tweaks (For Product Owner Approval)

- **Meta Anomaly**: BASHING ATTACK win rate is too low (33.50%). Check what its warriors actually carry and roll first (scripts/style-probe.ts: weapon fit, effective skills); the world-only lever is STYLE_SKILL_FLOORS, since penalties do not reach skills already on the floor.
