import { useId } from 'react';
import type { FightPlan } from '@/types/game';
import { PlanValueSlider } from './sections';
import { cn } from '@/lib/utils';

interface AgencyControlsProps {
  plan: FightPlan;
  onPlanChange: (plan: FightPlan) => void;
}

const OPENING_MOVES = ['Safe', 'Measured', 'Aggressive'] as const;
const PROTECT_TARGETS = ['Head', 'Body', 'Arms', 'Legs', 'Any'] as const;

function OptionRow<T extends string>(props: {
  options: readonly T[];
  value: T | undefined;
  noneLabel: string;
  onSelect: (v: T | undefined) => void;
}) {
  const { options, value, noneLabel, onSelect } = props;
  const btn = (label: string, active: boolean, onClick: () => void) => (
    <button
      key={label}
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'px-2 py-1 text-[10px] font-black uppercase tracking-widest border transition-colors',
        active
          ? 'border-arena-gold text-arena-gold bg-arena-gold/10'
          : 'border-white/10 text-muted-foreground hover:border-white/30'
      )}
    >
      {label}
    </button>
  );
  return (
    <div className="flex flex-wrap gap-1">
      {btn(noneLabel, value === undefined, () => onSelect(undefined))}
      {options.map((o) => btn(o, value === o, () => onSelect(o)))}
    </div>
  );
}

/**
 * Agency controls — the flat player-parity fields (item 5): aggressionBias,
 * openingMove, protect. The engine consumes all three on every plan and
 * AI-authored plans carry them; this surface gives the player the same
 * levers. Undefined means the engine default / no directive — the
 * "Auto"/"No Protect" options clear back to undefined rather than writing
 * a zero-value the engine would read as an explicit choice.
 */
export default function AgencyControls({ plan, onPlanChange }: AgencyControlsProps) {
  const idPrefix = useId();
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 bg-white/5 p-6 border border-white/5">
      <div className="space-y-4">
        <PlanValueSlider
          id={`${idPrefix}-aggression-bias`}
          label="Aggression Bias"
          toneClass="text-arena-blood"
          value={plan.aggressionBias ?? 5}
          onChange={(v) => onPlanChange({ ...plan, aggressionBias: v })}
        />
      </div>

      <div className="space-y-4">
        <span className="text-[10px] font-black uppercase tracking-widest text-arena-fame">
          Opening Move
        </span>
        <OptionRow
          options={OPENING_MOVES}
          value={plan.openingMove}
          noneLabel="Auto"
          onSelect={(openingMove) => onPlanChange({ ...plan, openingMove })}
        />
      </div>

      <div className="space-y-4">
        <span className="text-[10px] font-black uppercase tracking-widest text-arena-fame">
          Protect
        </span>
        <OptionRow
          options={PROTECT_TARGETS}
          value={plan.protect}
          noneLabel="No Protect"
          onSelect={(protect) => onPlanChange({ ...plan, protect })}
        />
      </div>
    </div>
  );
}
