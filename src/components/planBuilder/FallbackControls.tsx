import { useId } from 'react';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import type { FightPlan } from '@/types/game';
import { PlanValueSlider } from './sections';
import { cn } from '@/lib/utils';

interface FallbackControlsProps {
  plan: FightPlan;
  onPlanChange: (plan: FightPlan) => void;
}

function PhaseButton(props: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={props.active}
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
 * Fallback behaviors — the single-object nested parity fields (item 5):
 * desperatePlan (the losing-fight bailout; engine triggers at hp<30% or
 * end<20%) and decoyAxes (the deceptive opening; the warrior fights on the
 * decoy axes until the declared phase, then snaps to the real plan — the
 * rope-a-dope). Off means undefined: the editor never writes a half-object
 * the engine would read as enabled, and enabling always writes a complete
 * object. Tactics/target deliberately fall through to the base plan —
 * overriding them here is future work, and the fallback semantics make
 * their absence coherent rather than misleading.
 */
export default function FallbackControls({ plan, onPlanChange }: FallbackControlsProps) {
  const idPrefix = useId();
  const dp = plan.desperatePlan;
  const dc = plan.decoyAxes;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-white/5 p-6 border border-white/5">
      {/* ── Desperate plan ─────────────────────────────────────────── */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <Label
            htmlFor={`${idPrefix}-dp-switch`}
            className="text-[10px] font-black uppercase tracking-widest text-destructive cursor-pointer"
          >
            Desperate Plan
          </Label>
          <Switch
            id={`${idPrefix}-dp-switch`}
            aria-label="Desperate Plan"
            checked={dp !== undefined}
            onCheckedChange={(on) =>
              onPlanChange({
                ...plan,
                desperatePlan: on ? { OE: 8, AL: 3, killDesire: plan.killDesire } : undefined,
              })
            }
          />
        </div>
        {dp && (
          <div className="grid gap-3 pl-1">
            <PlanValueSlider
              id={`${idPrefix}-dp-oe`}
              label="Desperate OE"
              toneClass="text-destructive"
              value={dp.OE}
              onChange={(v) => onPlanChange({ ...plan, desperatePlan: { ...dp, OE: v } })}
            />
            <PlanValueSlider
              id={`${idPrefix}-dp-al`}
              label="Desperate AL"
              toneClass="text-destructive"
              value={dp.AL}
              onChange={(v) => onPlanChange({ ...plan, desperatePlan: { ...dp, AL: v } })}
            />
            <PlanValueSlider
              id={`${idPrefix}-dp-kd`}
              label="Desperate Kill Desire"
              toneClass="text-destructive"
              value={dp.killDesire ?? plan.killDesire ?? 5}
              onChange={(v) => onPlanChange({ ...plan, desperatePlan: { ...dp, killDesire: v } })}
            />
          </div>
        )}
      </div>

      {/* ── Decoy axes ─────────────────────────────────────────────── */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <Label
            htmlFor={`${idPrefix}-dc-switch`}
            className="text-[10px] font-black uppercase tracking-widest text-arena-fame cursor-pointer"
          >
            Decoy Axes
          </Label>
          <Switch
            id={`${idPrefix}-dc-switch`}
            aria-label="Decoy Axes"
            checked={dc !== undefined}
            onCheckedChange={(on) =>
              onPlanChange({
                ...plan,
                decoyAxes: on ? { untilPhase: 'mid', OE: 2, AL: 8 } : undefined,
              })
            }
          />
        </div>
        {dc && (
          <div className="grid gap-3 pl-1">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                Reveal at
              </span>
              <PhaseButton
                label="mid"
                active={dc.untilPhase === 'mid'}
                onClick={() => onPlanChange({ ...plan, decoyAxes: { ...dc, untilPhase: 'mid' } })}
              />
              <PhaseButton
                label="late"
                active={dc.untilPhase === 'late'}
                onClick={() => onPlanChange({ ...plan, decoyAxes: { ...dc, untilPhase: 'late' } })}
              />
            </div>
            <PlanValueSlider
              id={`${idPrefix}-dc-oe`}
              label="Decoy OE"
              toneClass="text-arena-fame"
              value={dc.OE}
              onChange={(v) => onPlanChange({ ...plan, decoyAxes: { ...dc, OE: v } })}
            />
            <PlanValueSlider
              id={`${idPrefix}-dc-al`}
              label="Decoy AL"
              toneClass="text-arena-fame"
              value={dc.AL}
              onChange={(v) => onPlanChange({ ...plan, decoyAxes: { ...dc, AL: v } })}
            />
            <PlanValueSlider
              id={`${idPrefix}-dc-kd`}
              label="Decoy Kill Desire"
              toneClass="text-arena-fame"
              value={dc.killDesire ?? plan.killDesire ?? 5}
              onChange={(v) => onPlanChange({ ...plan, decoyAxes: { ...dc, killDesire: v } })}
            />
          </div>
        )}
      </div>
    </div>
  );
}
