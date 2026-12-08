# Daily Balance Report

## Simulation Results
- **Weeks Simulated:** 1000
- **Total Bouts:** 213417 (207103 weekly / 6314 tournament)
- **Kill Outcomes:** 22639 (21908 weekly / 731 tournament)
- **Unique Deaths:** 22639
- **Weekly Kill Rate:** 10.58% (design target 8–15%)
- **Rival Stable Gold:** mean 16967 / median 14285 (final week)

## Style Win Rates
- **PARRY-RIPOSTE:** 62.23%
- **TOTAL PARRY:** 59.11%
- **AIMED BLOW:** 54.24%
- **PARRY-LUNGE:** 51.27%
- **PARRY-STRIKE:** 48.56%
- **WALL OF STEEL:** 44.94%
- **STRIKING ATTACK:** 39.89%
- **SLASHING ATTACK:** 38.76%
- **LUNGING ATTACK:** 37.65%
- **BASHING ATTACK:** 32.63%

## Suggested Variable Tweaks (For Product Owner Approval)
- **Meta Anomaly**: BASHING ATTACK win rate is too low (32.63%). Check what its warriors actually carry and roll first (scripts/style-probe.ts: weapon fit, effective skills); the world-only lever is STYLE_SKILL_FLOORS, since penalties do not reach skills already on the floor.

