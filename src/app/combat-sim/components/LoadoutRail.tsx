'use client';

import React from 'react';
import { ChevronRight } from 'lucide-react';
import type { Ammunition, Weapon } from '@/types/items';
import { bandFor, weaponClassOf } from '@/lib/gunsmith/bands';
import { findPart } from '@/lib/gunsmith/compatibility';
import { cn } from '@/lib/utils';
import type { GunsmithData } from '@/services/GunsmithService';
import ItemIcon from '@/components/items/ItemIcon';
import RarityBadge from '@/components/items/RarityBadge';
import { GradeMeterInline } from '@/components/quality/GradeMeter';
import type { Loadout } from '../utils/loadout';
import { AmmoStats } from './AmmoDisplay';

interface WeaponSummaryProps {
    weapon: Weapon | Loadout;
    data: GunsmithData;
    rail?: boolean;
}

/**
 * Browse presets using the game's baked stats. A custom build uses its assembled figures and its
 * receiver's picture, since the base preset may no longer resemble what is fitted.
 */
export function WeaponSummary({ weapon, data, rail = false }: WeaponSummaryProps) {
    const source = 'source' in weapon ? weapon.source : null;
    const preset = 'category' in weapon
        ? weapon
        : source?.kind === 'preset' ? data.presets.find((item) => item.id === source.presetId) : undefined;
    const receiver = 'receiver' in weapon ? weapon.receiver : findPart(data.index, weapon.receiverId);
    const icon = receiver?.images.icon;
    const artwork = preset ?? {
        name: weapon.name,
        images: icon ? { icon, thumbnail: icon, fullsize: icon } : undefined,
    };
    const stats = 'build' in weapon ? weapon.build.display : weapon.gunsmithDisplay;
    const power = stats?.firingPower;
    const rate = stats?.RPM ?? preset?.stats.fireRate;
    const caliber = stats?.caliber ?? preset?.stats.caliber;
    const weaponClass = weaponClassOf(receiver);
    const grade = bandFor(data.bands, weaponClass, 'firingPower', power ?? null);

    return (
        <>
            <ItemIcon
                item={artwork}
                key={artwork.images?.icon ?? artwork.name}
                size={rail ? 56 : 64}
                className={cn('bg-steel-700', rail ? 'min-w-16 @xs:min-w-20' : 'min-w-20 sm:min-w-28')}
            />
            <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    {rail && <span className="eyebrow">Weapon</span>}
                    <span className="font-mono text-xs text-ink-400">{caliber ?? 'No calibre'}</span>
                    {!rail && preset && <RarityBadge rarity={preset.stats.rarity} />}
                    {!rail && source?.kind === 'build' && (
                        <span className="text-xs text-info">{source.savedId ? 'Saved build' : 'Shared build'}</span>
                    )}
                </span>
                <span className="text-base font-semibold leading-tight text-ink-100 wrap-anywhere">
                    {weapon.name}
                </span>
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-400">
                    {rate != null && (
                        <span><span className="font-mono tabular text-ink-200">{Math.round(rate)}</span> RPM</span>
                    )}
                    {power != null && (
                        <span className="inline-flex items-center gap-1">
                            <span><span className="sr-only">Firing </span>Power</span>
                            <span className="font-mono tabular text-ink-200">{Number(power.toFixed(1))}</span>
                            {grade && (
                                <>
                                    <GradeMeterInline grade={grade} />
                                    <span className="sr-only">{grade.label} in {weaponClass}</span>
                                </>
                            )}
                        </span>
                    )}
                </span>
            </span>
        </>
    );
}

export interface LoadoutRailProps {
    loadout: Loadout;
    data: GunsmithData;
    ammo: Ammunition[];
    onEdit: (step: 'weapon' | 'ammo') => void;
}

const ROW = cn(
    'min-h-20 w-full justify-start gap-3 px-3 py-2.5 text-left transition-colors',
    'hover:bg-steel-750 focus-visible:-outline-offset-2',
);

export default function LoadoutRail({ loadout, data, ammo, onEdit }: LoadoutRailProps) {
    const round = loadout.ammo;
    return (
        <div className="divide-y divide-line-800">
            <button type="button" className={ROW} aria-haspopup="dialog" onClick={() => onEdit('weapon')}>
                <WeaponSummary weapon={loadout} data={data} rail />
                <ChevronRight className="shrink-0 text-ink-500" size={16} aria-hidden="true" />
            </button>
            <button type="button" className={ROW} aria-haspopup="dialog" onClick={() => onEdit('ammo')}>
                <ItemIcon item={round} key={round?.id} size={56} className="min-w-16 @xs:min-w-20" />
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="eyebrow">Ammunition</span>
                        {round && <RarityBadge rarity={round.stats.rarity} />}
                    </span>
                    <span className="text-base font-semibold leading-tight text-ink-100 wrap-break-word">
                        {round?.name ?? 'Choose a round'}
                    </span>
                    {round && <AmmoStats ammo={round} catalogue={ammo} />}
                </span>
                <ChevronRight className="shrink-0 text-ink-500" size={16} aria-hidden="true" />
            </button>
        </div>
    );
}
