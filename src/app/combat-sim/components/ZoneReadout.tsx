'use client';

import React, { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';

import { armorClassColor, armorClassLabel } from '@/lib/protection/armorClassScale';
import { cheapestOffer } from '@/lib/trade';
import { cn } from '@/lib/utils';
import type { Loadout } from '../utils/loadout';
import { chanceLabel, formatSeconds, formatShots, shotFigures, shotsGrade, type ZoneOutcome } from '../utils/scenario';

import GradeMeter from '@/components/quality/GradeMeter';
import { Price } from '@/components/trade/Price';
import { Button } from '@/components/ui/button';
import InfoPopover, { InfoDot } from '@/components/ui/info-popover';
import { PopoverHeading, PopoverProse } from '@/components/ui/popover';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import ShotBreakdown from './ShotBreakdown';

export interface ZoneReadoutProps {
    outcome: ZoneOutcome | null;
    loadout: Loadout | null;
    range: number;
    className?: string;
}

interface SequenceProps {
    outcome: ZoneOutcome;
    loadout: Loadout;
    range: number;
}

const PREVIEW = 9;

// Keep the shot under the sticky header when the calculation is taller than the phone's table.
function revealDetails(row: HTMLTableRowElement | null) {
    const shot = row?.previousElementSibling;
    const viewport = row?.closest('[role="region"]');
    if (!row || !shot || !viewport) return;
    const bounds = viewport.getBoundingClientRect();
    const header = row.closest('table')?.tHead?.offsetHeight ?? 0;
    const toShot = shot.getBoundingClientRect().top - bounds.top - header;
    const toEnd = row.getBoundingClientRect().bottom - bounds.bottom;
    viewport.scrollTop += Math.min(toShot, Math.max(0, toEnd));
    viewport.scrollIntoView({ block: 'nearest' });
}

interface ShotRowProps extends SequenceProps {
    index: number;
}

function ShotRow({ outcome, loadout, range, index }: ShotRowProps) {
    const [expanded, setExpanded] = useState(false);
    const detailsId = useId();
    const { zone } = outcome;
    const { shot, hpLost, wear, maxDurability, active } = shotFigures(outcome, index);
    const impact = !zone.armour ? 'Open' : !active ? 'Bypassed' : shot.isPenetrating ? 'Through' : 'Stopped';
    const fatal = index + 1 === outcome.shotsToKill;
    const elapsed = index * (60 / loadout.build.sim.fireRate);

    return (
        <>
            <TableRow className={cn(
                'relative border-line-800 hover:bg-steel-700 focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-ember',
                expanded && 'bg-steel-700',
                fatal && !expanded && 'bg-good/5',
            )}>
                <TableHead scope="row" className="w-12 p-0 @md:w-16">
                    {/* Stretch a real button across the row without changing the table semantics. */}
                    <button
                        type="button"
                        className="min-h-11 w-full flex-col font-mono tabular text-ink-300 after:absolute after:inset-0"
                        aria-label={`Shot ${index + 1} details${fatal ? ', fatal' : ''}`}
                        aria-expanded={expanded}
                        aria-controls={expanded ? detailsId : undefined}
                        onClick={() => setExpanded(!expanded)}
                    >
                        <span className="flex items-center gap-1">
                            <ChevronDown size={14} aria-hidden="true" className={cn(expanded && 'rotate-180 text-ember')} />
                            {index + 1}
                        </span>
                        {fatal && <span className="font-display text-sm font-bold uppercase leading-tight text-good">Fatal</span>}
                    </button>
                </TableHead>
                <TableCell className="text-right text-ink-400">{formatSeconds(elapsed)}</TableCell>
                <TableCell>
                    <span className={cn('font-sans', active && !shot.isPenetrating ? 'text-warn' : 'text-ink-200')}>
                        {impact}
                    </span>
                    {active && (
                        <span className="block text-xs text-ink-400 @sm:hidden">
                            <span aria-hidden="true">Pen </span>
                            <span className="sr-only">Penetration chance </span>
                            {chanceLabel(shot.penetrationChance)}
                        </span>
                    )}
                </TableCell>
                {zone.armour && (
                    <TableCell className="hidden text-right text-ink-300 @sm:table-cell">
                        {active ? chanceLabel(shot.penetrationChance) : '—'}
                    </TableCell>
                )}
                <TableCell className="text-right text-ink-hi">{hpLost.toFixed(1)}</TableCell>
                {zone.armour && (
                    <>
                        <TableCell className="text-right text-ink-300">
                            {wear?.toFixed(1) ?? '—'}
                        </TableCell>
                        <TableCell className="hidden text-right text-ink-300 @xl:table-cell">
                            {maxDurability ? (
                                <>
                                    {shot.remainingArmorDurability.toFixed(1)}
                                    <div className="mt-1 h-1 bg-steel-600" aria-hidden="true">
                                        <div
                                            className="h-full bg-info"
                                            style={{ width: `${100 * shot.remainingArmorDurability / maxDurability}%` }}
                                        />
                                    </div>
                                </>
                            ) : '—'}
                        </TableCell>
                    </>
                )}
            </TableRow>
            {expanded && (
                <TableRow ref={revealDetails} id={detailsId}
                          className="border-line-700 bg-steel-850 hover:bg-steel-850">
                    <TableCell colSpan={zone.armour ? 7 : 4} className="whitespace-normal">
                        <ShotBreakdown outcome={outcome} loadout={loadout} range={range} index={index} />
                    </TableCell>
                </TableRow>
            )}
        </>
    );
}

function ShotSequence({ outcome, loadout, range }: SequenceProps) {
    const [showAll, setShowAll] = useState(false);
    const { shots, zone } = outcome;
    const titleId = useId();
    const visible = showAll ? shots : shots.slice(0, PREVIEW);
    const stopped = shots.filter((shot) => !shot.isPenetrating).length;

    return (
        <section className="border border-line-800 bg-steel-800">
            <div className="flex min-h-12 items-center gap-3 px-3 @md:gap-4 @md:px-5">
                <h2 id={titleId} className="font-display text-xl font-bold uppercase text-ink-100">Shot sequence</h2>
                <InfoPopover label="How the simulator resolves each hit" triggerStyle="icon" trigger={<InfoDot />}>
                    <PopoverHeading>Shot sequence</PopoverHeading>
                    <PopoverProse>
                        The game rolls for penetration on each hit. Here the round goes through intact armour
                        only when its chance exceeds 50%. Losing all head or upper chest HP is fatal even
                        if other zones still have HP.
                    </PopoverProse>
                </InfoPopover>
                {zone.armour && (
                    <span className="ml-auto text-right text-sm text-ink-400">
                        {stopped}{shots.length > PREVIEW && ` of ${shots.length}`} stopped
                    </span>
                )}
            </div>
            <div
                className="max-h-[min(36rem,70dvh)] overflow-auto scroll-mt-18 scroll-mb-18 scroll-pt-10 -outline-offset-2 shell:scroll-mb-2 [&>[data-slot=table-container]]:overflow-visible"
                role="region"
                tabIndex={0}
                aria-labelledby={titleId}
            >
                <Table className="font-mono tabular text-[13px] @md:text-sm [&_td]:px-1 [&_td]:py-1 [&_td:last-child]:pr-3 @md:[&_td]:px-2 @md:[&_td:last-child]:pr-5">
                    <caption className="sr-only">{loadout.name}, {loadout.ammo?.name} at {range} m, {zone.label}</caption>
                    <TableHeader className="sticky top-0 z-10 bg-steel-900 text-[10px] uppercase tracking-wide @md:text-xs [&_th]:h-9 [&_th]:px-1 [&_th]:text-ink-400 [&_th:last-child]:pr-3 @md:[&_th]:px-2 @md:[&_th:last-child]:pr-5">
                        <TableRow className="border-line-800 hover:bg-transparent">
                            <TableHead scope="col" className="text-center">Shot</TableHead>
                            <TableHead scope="col" className="text-right">Time</TableHead>
                            <TableHead scope="col">Impact</TableHead>
                            {zone.armour && (
                                <TableHead scope="col" className="hidden text-right @sm:table-cell">
                                    <span aria-hidden="true">Pen %</span>
                                    <span className="sr-only">Penetration chance</span>
                                </TableHead>
                            )}
                            <TableHead scope="col" className="text-right">HP lost</TableHead>
                            {zone.armour && (
                                <>
                                    <TableHead scope="col" className="text-right">Wear</TableHead>
                                    <TableHead scope="col" className="hidden text-right @xl:table-cell">Armour left</TableHead>
                                </>
                            )}
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {visible.map((_, index) => (
                            <ShotRow key={index} index={index} outcome={outcome} loadout={loadout} range={range} />
                        ))}
                    </TableBody>
                </Table>
            </div>
            {shots.length > PREVIEW && (
                <Button
                    type="button"
                    variant="quiet"
                    className="min-h-11 w-full border-x-0 border-b-0 border-line-800"
                    aria-expanded={showAll}
                    onClick={() => setShowAll(!showAll)}
                >
                    {showAll ? 'Show fewer shots' : `Show all ${shots.length} shots`}
                </Button>
            )}
        </section>
    );
}

export default function ZoneReadout({ outcome, loadout, range, className }: ZoneReadoutProps) {
    if (!outcome || !loadout?.ammo) {
        return (
            <p className={cn('border border-line-800 bg-steel-800 p-4 text-sm text-ink-400', className)}>
                Choose a compatible round and a zone to see the shot sequence.
            </p>
        );
    }

    const { zone, shotsToKill, ttk, costToKill } = outcome;
    const fatal = Number.isFinite(shotsToKill);
    const priced = fatal && cheapestOffer(loadout.ammo.stats);
    const figureSize = ttk >= 100
        ? 'text-2xl @xs:text-3xl @sm:text-4xl @lg:text-5xl'
        : 'text-3xl @xs:text-4xl @md:text-5xl';
    const effectiveClass = zone.armour?.condition && zone.armour.item.stats.maxDurability
        ? outcome.shots[0].effectiveArmorClass : 0;

    return (
        <div className={cn('@container min-w-0 space-y-3', className)}>
            <section className="border border-line-800 bg-steel-800">
                <dl className="grid grid-cols-2 divide-x divide-line-800" aria-live="polite" aria-atomic="true">
                    <div className="px-3 py-4 @md:px-5">
                        <dt className="font-display text-base font-semibold uppercase leading-none text-ink-400">
                            Shots to kill
                        </dt>
                        <dd className="mt-2 flex items-center gap-2 @md:gap-4">
                            <span className={cn('font-mono leading-none tabular text-ink-hi', figureSize)}>
                                {formatShots(shotsToKill)}
                            </span>
                            {fatal && <GradeMeter grade={shotsGrade(shotsToKill)} className="w-16 @md:w-20" />}
                        </dd>
                    </div>
                    <div className="px-3 py-4 @md:px-5">
                        <dt className="flex items-center gap-2 font-display text-base font-semibold uppercase leading-none text-ink-400 @xs:gap-4">
                            Time to kill
                            <InfoPopover triggerStyle="icon" trigger={<InfoDot />} label="How time to kill is measured">
                                <PopoverHeading>Time to kill</PopoverHeading>
                                <PopoverProse>
                                    The clock starts on the first hit. Each shot lands in the same zone at
                                    the weapon’s full rate of fire, with no misses or reloads.
                                </PopoverProse>
                            </InfoPopover>
                        </dt>
                        <dd className={cn('mt-2 font-mono leading-none tabular text-ink-hi', figureSize)}>
                            {formatSeconds(ttk)}
                        </dd>
                    </div>
                </dl>
                {!fatal && <p className="px-3 pb-3 text-sm text-warn @md:px-5">No kill within {outcome.shots.length} shots.</p>}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line-800 px-3 py-2 text-sm text-ink-400 @md:px-5">
                    <span>{zone.maxHealth} HP{zone.vital && ' · Vital'}</span>
                    {zone.armour ? (
                        <>
                            <span style={{ color: armorClassColor(effectiveClass) }}>
                                {!zone.armour.item.stats.maxDurability
                                    ? 'No durability data'
                                    : zone.armour.condition ? `Class ${armorClassLabel(effectiveClass)}` : 'Broken armour'}
                            </span>
                            {zone.headShare === undefined && <span>{Math.round(zone.covered * 100)}% covered</span>}
                        </>
                    ) : <span>Unarmoured</span>}
                    {zone.headShare !== undefined && <span>{Math.round(zone.headShare * 100)}% of head</span>}
                    {priced && (
                        <span className="ml-auto inline-flex items-baseline gap-1.5">
                            Ammo cost <Price amount={Math.round(costToKill)} size="sm" tone="body" />
                        </span>
                    )}
                </div>
            </section>
            <ShotSequence
                key={`${loadout.id}:${loadout.ammo.id}:${zone.id}:${zone.armour?.item.id}:${range}`}
                loadout={loadout}
                range={range}
                outcome={outcome}
            />
        </div>
    );
}
