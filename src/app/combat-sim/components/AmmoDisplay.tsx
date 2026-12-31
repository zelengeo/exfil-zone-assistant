'use client';

import React from 'react';
import { Check } from 'lucide-react';
import type { Ammunition } from '@/types/items';
import { armorClassLabel } from '@/lib/protection/armorClassScale';
import { ammoRankings } from '@/lib/quality/itemGrades';
import { cn } from '@/lib/utils';
import ItemIcon from '@/components/items/ItemIcon';
import RarityBadge from '@/components/items/RarityBadge';
import { GradeMeterInline } from '@/components/quality/GradeMeter';
import ClassLadder from './ClassLadder';

export function ammoFigures(ammo: Ammunition) {
    return {
        penetration: ammo.stats.penetration,
        damage: ammo.stats.damage,
        // Stopped damage also depends on the zone and the stop factor.
        blunt: Math.round(ammo.stats.bluntDamageScale * 1000) / 10,
    };
}

interface AmmoStatsProps {
    ammo: Ammunition;
    /** Pass the full calibre for a grade. The guide's filtered search results aren't a peer set. */
    catalogue?: Ammunition[];
}

/** Penetration compares directly with armour class. Damage ranks against the round's own calibre. */
export function AmmoStats({ ammo, catalogue }: AmmoStatsProps) {
    const { penetration, damage } = ammoFigures(ammo);
    const grade = catalogue && ammoRankings(ammo, catalogue).damage.grade;
    const pellets = ammo.stats.pellets ?? 1;

    return (
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-400">
            <span className="inline-flex items-center gap-1">
                <span aria-hidden="true">Pen</span>
                <span className="sr-only">Penetration</span>
                <span className="font-mono tabular text-ink-200">{armorClassLabel(penetration)}</span>
                <ClassLadder value={penetration} size="sm" showValue={false} />
            </span>
            <span className="inline-flex items-center gap-1">
                <span aria-hidden="true">Dmg</span>
                <span className="sr-only">Damage</span>
                <span className="font-mono tabular text-ink-200">
                    {damage}{pellets > 1 && `×${pellets}`}
                </span>
                {grade && (
                    <>
                        <GradeMeterInline grade={grade} />
                        <span className="sr-only">{grade.label} in {ammo.stats.caliber}</span>
                    </>
                )}
            </span>
        </span>
    );
}

export interface AmmoRowProps extends AmmoStatsProps {
    selected: boolean;
    onSelect: () => void;
}

export function AmmoRow({ ammo, catalogue, selected, onSelect }: AmmoRowProps) {
    return (
        <button
            type="button"
            onClick={onSelect}
            aria-pressed={selected}
            className={cn(
                '@container flex w-full min-h-16 justify-start gap-3 border-s-2 px-3 py-2 text-left',
                'transition-colors focus-visible:-outline-offset-2',
                selected ? 'border-ember bg-steel-700' : 'border-transparent hover:bg-steel-750',
            )}
        >
            <ItemIcon item={ammo} size={48} />
            <span className="flex min-w-0 flex-1 flex-col gap-1.5 @md:flex-row @md:items-center @md:gap-4">
                <span className="min-w-0 flex-1">
                    <span className="block text-base font-semibold leading-tight text-ink-100 wrap-break-word">
                        {ammo.name}
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                        <RarityBadge rarity={ammo.stats.rarity} />
                        <span className="text-xs text-ink-400">{ammoFigures(ammo).blunt}% blunt scale</span>
                    </span>
                </span>
                <AmmoStats ammo={ammo} catalogue={catalogue} />
            </span>
            <Check size={16} aria-hidden="true" className={cn('shrink-0 text-ember', !selected && 'invisible')} />
        </button>
    );
}
