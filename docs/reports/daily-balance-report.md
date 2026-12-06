# Daily Balance Report

## Simulation Results
- **Weeks Simulated:** 1000
- **Total Bouts:** 218158 (211793 weekly / 6365 tournament)
- **Kill Outcomes:** 24222 (23523 weekly / 699 tournament)
- **Unique Deaths:** 24222
- **Weekly Kill Rate:** 11.11% (design target 8–15%)
- **Rival Stable Gold:** mean 18494 / median 15075 (final week)

## Style Win Rates
- **TOTAL PARRY:** 61.09%
- **PARRY-RIPOSTE:** 60.87%
- **AIMED BLOW:** 52.96%
- **PARRY-LUNGE:** 51.86%
- **PARRY-STRIKE:** 49.98%
- **WALL OF STEEL:** 46.98%
- **STRIKING ATTACK:** 40.87%
- **SLASHING ATTACK:** 39.59%
- **LUNGING ATTACK:** 38.58%
- **BASHING ATTACK:** 34.26%

## Suggested Variable Tweaks (For Product Owner Approval)
- **Meta Anomaly**: BASHING ATTACK win rate is too low (34.26%). Check what its warriors actually carry and roll first (scripts/style-probe.ts: weapon fit, effective skills); the world-only lever is STYLE_SKILL_FLOORS, since penalties do not reach skills already on the floor.

