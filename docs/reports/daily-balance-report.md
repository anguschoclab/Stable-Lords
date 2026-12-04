# Daily Balance Report

## Simulation Results
- **Weeks Simulated:** 1000
- **Total Bouts:** 222390 (216140 weekly / 6250 tournament)
- **Kill Outcomes:** 25535 (24757 weekly / 778 tournament)
- **Unique Deaths:** 25535
- **Weekly Kill Rate:** 11.45% (design target 8–15%)
- **Rival Stable Gold:** mean 16115 / median 13507 (final week)

## Style Win Rates
- **PARRY-RIPOSTE:** 61.55%
- **TOTAL PARRY:** 58.55%
- **PARRY-LUNGE:** 53.17%
- **AIMED BLOW:** 52.36%
- **PARRY-STRIKE:** 50.39%
- **WALL OF STEEL:** 47.42%
- **STRIKING ATTACK:** 40.79%
- **SLASHING ATTACK:** 40.24%
- **LUNGING ATTACK:** 39.84%
- **BASHING ATTACK:** 34.38%

## Suggested Variable Tweaks (For Product Owner Approval)
- **Meta Anomaly**: BASHING ATTACK win rate is too low (34.38%). Check what its warriors actually carry and roll first (scripts/style-probe.ts: weapon fit, effective skills); the world-only lever is STYLE_SKILL_FLOORS, since penalties do not reach skills already on the floor.

