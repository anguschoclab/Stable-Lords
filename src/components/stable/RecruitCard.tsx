// eslint-disable-next-line no-restricted-imports -- grandfathered pre-boundary-fix import
import { type PoolWarrior, type RecruitTier, TIER_STARS } from '@/engine/recruitment/recruitment';
import { TIER_CONFIG } from './recruitTierConfig';
// eslint-disable-next-line no-restricted-imports -- grandfathered pre-boundary-fix import
import { type PotentialScoutReport } from '@/engine/recruitment/recruitScouting';
import { ATTRIBUTE_KEYS, ATTRIBUTE_LABELS } from '@/types/game';
import type { ScoutQuality } from '@/types/shared.types';
import { SCOUT_QUALITIES } from '@/types/enumSources';
// eslint-disable-next-line no-restricted-imports -- grandfathered pre-boundary-fix import
import { getScoutCost } from '@/engine/scouting/scouting';
// eslint-disable-next-line no-restricted-imports -- grandfathered pre-boundary-fix import
import { canTransact } from '@/engine/economy/utils';
import { BONUS_COST } from '@/constants/recruitment';
import { Badge } from '@/components/ui/badge';
import { StatBadge } from '@/components/ui/WarriorBadges';
import { Button } from '@/components/ui/button';
import { Surface } from '@/components/ui/Surface';
import { Eye, Heart, Zap, Quote, Star, Coins, Info, UserPlus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AvatarForEntity } from '@/components/avatar';

function TierBadge({ tier }: { tier: RecruitTier }) {
  const stars = TIER_STARS[tier];
  const config = TIER_CONFIG[tier];
  return (
    <Badge
      variant="outline"
      className={cn(
        'text-[9px] gap-1.5 font-black uppercase tracking-[0.15em] px-3 py-1 rounded-none border-white/10',
        config.text
      )}
    >
      {stars > 0 && (
        <div className="flex items-center gap-0.5">
          {Array.from({ length: stars }).map((_, i) => (
            <Star key={`star-${i}`} className="h-2 w-2 fill-current" />
          ))}
        </div>
      )}
      {tier}
    </Badge>
  );
}

function StatBar({ label, value, max = 21 }: { label: string; value: number; max?: number }) {
  const pct = Math.min(100, (value / max) * 100);
  const colorClass = value >= 16 ? 'bg-primary' : value >= 12 ? 'bg-arena-gold' : 'bg-white/20';

  return (
    <div className="flex items-center gap-4">
      <span className="text-[10px] font-black uppercase text-muted-foreground/40 w-8 tracking-tighter">
        {label.slice(0, 3)}
      </span>
      <div className="flex-1 h-1 bg-white/5 rounded-none overflow-hidden relative">
        <div
          className={cn(
            'h-full transition-all motion-reduce:transition-none motion-reduce:transform-none duration-1000 ease-out',
            colorClass
          )}
          style={{ width: `${pct}%` }}
        />
        {/* Threshold Markers */}
        <div className="absolute top-0 left-[60%] w-px h-full bg-white/10" />
        <div className="absolute top-0 left-[80%] w-px h-full bg-white/10" />
      </div>
      <span className="text-[11px] font-display font-black w-6 text-right text-foreground">
        {value}
      </span>
    </div>
  );
}

/** Un-scouted intel row — "Potential Unknown" plus one priced button per scout tier. */
function UnscoutedPanel({
  warrior,
  treasury,
  onScout,
}: {
  warrior: PoolWarrior;
  treasury: number;
  onScout: (w: PoolWarrior, quality: ScoutQuality) => void;
}) {
  return (
    <div className="bg-white/[0.02] border border-white/5 p-6 flex items-center justify-between gap-4 group/scout">
      <div className="flex items-center gap-3 opacity-40">
        <Info className="h-4 w-4" />
        <span className="text-[10px] font-black uppercase tracking-[0.15em]">
          Potential Unknown
        </span>
      </div>
      <div className="flex items-center gap-2">
        {SCOUT_QUALITIES.map((quality) => {
          const cost = getScoutCost(quality);
          return (
            <Button
              key={quality}
              variant="outline"
              size="sm"
              className="h-8 text-[9px] font-black uppercase tracking-widest border-white/10 hover:border-primary/50 transition-all motion-reduce:transition-none motion-reduce:transform-none rounded-none"
              disabled={!canTransact(treasury, cost)}
              onClick={() => onScout(warrior, quality)}
            >
              {quality} [{cost}G]
            </Button>
          );
        })}
      </div>
    </div>
  );
}

function IntelPanel({
  warrior,
  isScouted,
  onScout,
  treasury,
  scoutReport,
}: {
  warrior: PoolWarrior;
  isScouted: boolean;
  onScout: (w: PoolWarrior, quality: ScoutQuality) => void;
  treasury: number;
  scoutReport?: PotentialScoutReport;
}) {
  if (!isScouted) {
    return <UnscoutedPanel warrior={warrior} treasury={treasury} onScout={onScout} />;
  }
  return (
    <div className="bg-primary/5 border border-primary/20 p-6 space-y-4 animate-in motion-reduce:animate-none fade-in slide-in-from-top-2 duration-700">
      <div className="flex items-center gap-3">
        <Eye className="h-4 w-4 text-primary" />
        <span className="text-[10px] font-black uppercase tracking-[0.15em] text-primary">
          Scouted
        </span>
        {scoutReport && (
          <Badge
            variant="outline"
            className="text-[9px] font-black uppercase tracking-widest px-2 py-1 rounded-none border-primary/30 text-primary"
          >
            {scoutReport.quality}
          </Badge>
        )}
      </div>
      {scoutReport && (
        <p className="text-[11px] text-muted-foreground italic leading-relaxed">
          "{scoutReport.summary}"
        </p>
      )}
      {scoutReport && scoutReport.revealed && Object.keys(scoutReport.revealed).length > 0 && (
        <div className="flex flex-wrap gap-2 pt-2">
          {Object.entries(scoutReport.revealed)
            .sort((a, b) => (b[1] as number) - (a[1] as number))
            .map(([key, val]) => (
              <Badge
                key={key}
                variant="outline"
                className="text-[9px] font-black uppercase tracking-widest px-2 py-1 rounded-none border-primary/30 text-primary"
              >
                {ATTRIBUTE_LABELS[key as keyof typeof ATTRIBUTE_LABELS] ?? key} {val}
              </Badge>
            ))}
        </div>
      )}
    </div>
  );
}

function VitalsGrid({ warrior }: { warrior: PoolWarrior }) {
  return (
    <div className="grid grid-cols-1 gap-5">
      <div className="space-y-4 bg-white/[0.01] border border-white/5 p-6">
        {ATTRIBUTE_KEYS.map((key) => (
          <StatBar key={key} label={key} value={warrior.attributes[key]} />
        ))}
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="p-4 bg-white/[0.02] border border-white/5 space-y-1">
          <span className="text-[9px] font-black uppercase text-muted-foreground/40 tracking-widest">
            Health
          </span>
          <div className="flex items-center gap-3">
            <Heart className="h-3.5 w-3.5 text-destructive" />
            <span className="text-lg font-display font-black text-foreground">
              {warrior.derivedStats.hp}
            </span>
          </div>
        </div>
        <div className="p-4 bg-white/[0.02] border border-white/5 space-y-1">
          <span className="text-[9px] font-black uppercase text-muted-foreground/40 tracking-widest">
            Endurance
          </span>
          <div className="flex items-center gap-3">
            <Zap className="h-3.5 w-3.5 text-arena-fame" />
            <span className="text-lg font-display font-black text-foreground">
              {warrior.derivedStats.endurance}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function SignActions({
  warrior,
  canAfford,
  rosterFull,
  onRecruit,
  canAffordBonus,
}: {
  warrior: PoolWarrior;
  canAfford: boolean;
  rosterFull: boolean;
  onRecruit: (w: PoolWarrior, bonus?: boolean) => void;
  canAffordBonus: boolean;
}) {
  return (
    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-6 pt-8 border-t border-white/5">
      <div className="flex flex-col">
        <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground/40 mb-1">
          Cost
        </span>
        <div className="flex items-center gap-2">
          <Coins className="h-4 w-4 text-arena-gold" />
          <span className="text-2xl font-display font-black text-arena-gold">{warrior.cost}G</span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <Button
          className="flex-1 sm:flex-none h-14 px-8 bg-primary text-primary-foreground font-black uppercase text-[11px] tracking-[0.15em] rounded-none hover:shadow-[0_0_25px_rgba(135,34,40,0.4)] transition-all motion-reduce:transition-none motion-reduce:transform-none"
          disabled={!canAfford || rosterFull}
          onClick={() => onRecruit(warrior, false)}
        >
          <UserPlus className="h-4 w-4 mr-3" />
          Sign
        </Button>
        <Button
          variant="outline"
          className="flex-1 sm:flex-none h-14 px-6 border-arena-gold/30 text-arena-gold font-black uppercase text-[10px] tracking-widest rounded-none hover:bg-arena-gold/5 transition-all motion-reduce:transition-none motion-reduce:transform-none"
          disabled={!canAffordBonus || rosterFull}
          onClick={() => onRecruit(warrior, true)}
          title={`Pay a ${BONUS_COST}g signing bonus — warrior arrives eager (+2 XP) and gets a gazette mention.`}
        >
          + Bonus [{BONUS_COST}G]
        </Button>
      </div>
    </div>
  );
}

interface RecruitCardProps {
  warrior: PoolWarrior;
  canAfford: boolean;
  rosterFull: boolean;
  onRecruit: (w: PoolWarrior, bonus?: boolean) => void;
  isScouted: boolean;
  onScout: (w: PoolWarrior, quality: ScoutQuality) => void;
  treasury: number;
  canAffordBonus: boolean;
  scoutReport?: PotentialScoutReport;
  selected?: boolean;
  onSelect?: (w: PoolWarrior) => void;
}

/**
 * Card header — sigil ring, name, style/age/veteran badges, tier badge.
 */
function RecruitCardHeader({ warrior }: { warrior: PoolWarrior }) {
  return (
    <div className="flex items-start justify-between">
      <div className="flex items-center gap-6">
        <AvatarForEntity
          entityId={warrior.id}
          entityType="poolWarrior"
          source={warrior}
          size="md"
          className="border border-white/10"
        />
        <div>
          <h3 className="text-xl font-display font-black uppercase tracking-tight text-foreground leading-none mb-2">
            {warrior.name}
          </h3>
          <div className="flex items-center gap-4">
            <StatBadge styleName={warrior.style} showFullName />
            <span className="text-[10px] text-muted-foreground/40 uppercase tracking-widest">
              Age {warrior.age}
            </span>
            {warrior.veteran && (
              <Badge
                variant="outline"
                className="text-[9px] font-black uppercase tracking-widest border-amber-500/30 text-amber-400/80"
              >
                Veteran
              </Badge>
            )}
          </div>
        </div>
      </div>
      <TierBadge tier={warrior.tier} />
    </div>
  );
}

/** Recruit card — header, intel panel, vitals, lore, and sign actions. */
export function RecruitCard(props: RecruitCardProps) {
  const { warrior, canAfford, rosterFull, onRecruit, isScouted } = props;
  const { onScout, treasury, canAffordBonus, scoutReport, selected } = props;
  const { onSelect } = props;
  return (
    <Surface
      variant="glass"
      onClick={onSelect ? () => onSelect(warrior) : undefined}
      className={cn(
        'group p-0 border-white/5 hover:border-primary/20 transition-all motion-reduce:transition-none motion-reduce:transform-none duration-500 overflow-hidden',
        onSelect && 'cursor-pointer',
        selected && 'border-primary/60 ring-1 ring-primary/40'
      )}
    >
      <div className="p-8 space-y-8">
        {/* Header */}
        <RecruitCardHeader warrior={warrior} />

        {/* Intelligence Overlay */}
        <IntelPanel
          warrior={warrior}
          isScouted={isScouted}
          onScout={onScout}
          treasury={treasury}
          scoutReport={scoutReport}
        />

        {/* Attributes Grid */}
        <VitalsGrid warrior={warrior} />

        {/* Lore / Quote */}
        <div className="relative pl-6 border-l border-white/10">
          <Quote className="absolute -left-1 top-0 h-4 w-4 text-white/5" />
          <p className="text-[11px] text-muted-foreground/60 italic leading-relaxed">
            {warrior.lore}
          </p>
        </div>

        {/* Footer Actions */}
        <SignActions
          warrior={warrior}
          canAfford={canAfford}
          rosterFull={rosterFull}
          onRecruit={onRecruit}
          canAffordBonus={canAffordBonus}
        />
      </div>
    </Surface>
  );
}
