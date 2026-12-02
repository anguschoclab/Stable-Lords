import { useId } from 'react';
import type { FightPlan } from '@/types/game';
import { PlanValueSlider } from './sections';
import { cn } from '@/lib/utils';

interface PhaseShiftEditorProps {
  plan: FightPlan;
  onPlanChange: (plan: FightPlan) => void;
}

type Shift = NonNullable<FightPlan['phaseShiftOn']>[number];

const WHEN_OPTIONS: { value: Shift['when']; label: string }[] = [
  { value: 'MOMENTUM_BEHIND', label: 'Momentum Behind' },
  { value: 'MOMENTUM_AHEAD', label: 'Momentum Ahead' },
  { value: 'HP_BEHIND', label: 'HP Behind' },
  { value: 'HP_AHEAD', label: 'HP Ahead' },
];

function Chip(props: { label: string; active: boolean; onClick: () => void; name?: string }) {
  return (
    <button
      type="button"
      aria-pressed={props.active}
      aria-label={props.name ?? props.label}
      onClick={props.onClick}
      className={cn(
        'px-2 py-1 text-[10px] font-black uppercase tracking-widest border transition-colors',
        props.active
          ? 'border-arena-gold text-arena-gold bg-arena-gold/10'
          : 'border-white/10 text-muted-foreground hover:border-white/30'
      )}
    >
      {props.label}
    </button>
  );
}

/**
 * Phase shifts — the reactive-adaptation parity field (item 5): at the
 * declared phase boundary, if the momentum/HP read holds, the axes shift
 * for the rest of that phase. Unlike per-exchange condition overrides
 * these commit for the phase. Rows edit in place; removing the last row
 * clears to undefined so the engine never reads an empty array as a
 * configured behavior.
 */
export default function PhaseShiftEditor({ plan, onPlanChange }: PhaseShiftEditorProps) {
  const idPrefix = useId();
  const shifts = plan.phaseShiftOn ?? [];

  const write = (next: Shift[]) =>
    onPlanChange({ ...plan, phaseShiftOn: next.length > 0 ? next : undefined });

  const addShift = () =>
    write([...shifts, { at: 'late', when: 'MOMENTUM_BEHIND', OE: 8, AL: 3 }]);

  const updateShift = (idx: number, patch: Partial<Shift>) =>
    write(shifts.map((s, i) => (i === idx ? { ...s, ...patch } : s)));

  const removeShift = (idx: number) => write(shifts.filter((_, i) => i !== idx));

  return (
    <div className="space-y-4 bg-white/5 p-6 border border-white/5">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-black uppercase tracking-widest text-arena-fame">
          Phase Shifts
        </span>
        <button
          type="button"
          onClick={addShift}
          className="px-2 py-1 text-[10px] font-black uppercase tracking-widest border border-white/10 text-muted-foreground hover:border-arena-gold hover:text-arena-gold transition-colors"
        >
          Add Shift
        </button>
      </div>

      {shifts.map((shift, idx) => (
        <div key={idx} className="space-y-3 border border-white/5 p-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1">
              <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mr-1">
                At
              </span>
              <Chip
                label="mid"
                active={shift.at === 'mid'}
                onClick={() => updateShift(idx, { at: 'mid' })}
              />
              <Chip
                label="late"
                active={shift.at === 'late'}
                onClick={() => updateShift(idx, { at: 'late' })}
              />
            </div>
            <button
              type="button"
              aria-label={`Remove shift ${idx + 1}`}
              onClick={() => removeShift(idx)}
              className="px-2 py-1 text-[10px] font-black uppercase tracking-widest border border-white/10 text-muted-foreground hover:border-destructive hover:text-destructive transition-colors"
            >
              Remove shift
            </button>
          </div>
          <div className="flex items-center gap-1 flex-wrap">
            <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mr-1">
              When
            </span>
            {WHEN_OPTIONS.map((w) => (
              <Chip
                key={w.value}
                label={w.label}
                active={shift.when === w.value}
                onClick={() => updateShift(idx, { when: w.value })}
              />
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <PlanValueSlider
              id={`${idPrefix}-shift-${idx}-oe`}
              label="Shift OE"
              toneClass="text-arena-gold"
              value={shift.OE}
              onChange={(v) => updateShift(idx, { OE: v })}
            />
            <PlanValueSlider
              id={`${idPrefix}-shift-${idx}-al`}
              label="Shift AL"
              toneClass="text-arena-gold"
              value={shift.AL}
              onChange={(v) => updateShift(idx, { AL: v })}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
