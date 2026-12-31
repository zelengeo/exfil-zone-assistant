'use client';

import React, { useId, useState } from 'react';
import { ChevronDown, ExternalLink } from 'lucide-react';

import { armorClassColor, armorClassLabel } from '@/lib/protection/armorClassScale';
import { TOTAL_HP } from '@/lib/protection/bodyModel';
import { cheapestOffer } from '@/lib/trade';
import { cn } from '@/lib/utils';
import type { Loadout } from '../utils/loadout';
import { formatSeconds, formatShots, shotsGrade, type ZoneOutcome } from '../utils/scenario';
import { damageGuideHref } from '../utils/shot-link';

import GradeMeter from '@/components/quality/GradeMeter';
import { Price } from '@/components/trade/Price';
import { Button } from '@/components/ui/button';
import InfoPopover, { InfoDot } from '@/components/ui/info-popover';
import { PopoverHeading, PopoverProse } from '@/components/ui/popover';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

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

// An expanded row can start below both the table scrollport and the phone navigation.
function revealDetails(row: HTMLTableRowElement | null) {
    row?.scrollIntoView({ block: 'nearest' });
}

// Don't round either side of the model's strict > 50% decision to the other.
function chanceLabel(chance: number): string {
    if (chance > 0 && chance < 0.005) return '<1%';
    if (chance < 1 && chance >= 0.995) return '>99%';
    if (chance > 0.5 && chance < 0.505) return '>50%';
    if (chance < 0.5 && chance > 0.495) return '<50%';
    return `${Math.round(chance * 100)}%`;
}

interface ShotRowProps extends SequenceProps {
    index: number;
}

function ShotRow({ outcome, loadout, range, index }: ShotRowProps) {
    const [expanded, setExpanded] = useState(false);
    const detailsId = useId();
    const { zone, shots } = outcome;
    const shot = shots[index];
    const previous = shots[index - 1];
    // HP lost includes spillover across pools. Wear stops when durability runs out.
    // The incoming values alone overstate both on a final hit.
    const hpBefore = previous?.remainingHp ?? TOTAL_HP;
    const maxDurability = zone.armour?.item.stats.maxDurability;
    const durabilityBefore = zone.armour && maxDurability
        ? previous?.remainingArmorDurability ?? zone.armour.condition * maxDurability
        : null;
    // LH250 Mask has no published durability. Only a known zero is a bypass.
    const active = zone.armour !== null && durabilityBefore !== 0;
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
                <TableCell className="text-right text-ink-hi">{(hpBefore - shot.remainingHp).toFixed(1)}</TableCell>
                {zone.armour && (
                    <>
                        <TableCell className="text-right text-ink-300">
                            {durabilityBefore === null ? '—' : (durabilityBefore - shot.remainingArmorDurability).toFixed(1)}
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
                          className="scroll-mb-18 border-line-700 bg-steel-850 hover:bg-steel-850 shell:scroll-mb-2">
                    <TableCell colSpan={zone.armour ? 7 : 4} className="whitespace-normal">
                        <div className="px-3 pt-2 font-sans text-sm @md:px-5">
                            <dl className="grid gap-x-6 gap-y-1 text-ink-400 @xl:grid-cols-2 [&>div]:flex [&>div]:justify-between [&>div]:gap-2 [&_dd]:font-mono [&_dd]:text-ink-100">
                                <div><dt>Incoming damage</dt><dd>{shot.damageToBodyPart.toFixed(1)}</dd></div>
                                <div><dt>Body HP</dt><dd>{hpBefore.toFixed(1)} → {shot.remainingHp.toFixed(1)}</dd></div>
                                {durabilityBefore !== null && (
                                    <div><dt>Durability</dt><dd>{durabilityBefore.toFixed(1)} → {shot.remainingArmorDurability.toFixed(1)}</dd></div>
                                )}
                                {active && (
                                    <>
                                        <div><dt>Effective class</dt><dd>{armorClassLabel(shot.effectiveArmorClass)}</dd></div>
                                        <div><dt>Penetration chance</dt><dd>{chanceLabel(shot.penetrationChance)}</dd></div>
                                    </>
                                )}
                                <div><dt>Zone multiplier</dt><dd>×{zone.scalar}</dd></div>
                            </dl>
                            <a
                                href={damageGuideHref(zone, loadout, range, durabilityBefore)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex min-h-11 items-center gap-1 text-ink-200 underline underline-offset-4 hover:text-ink-hi"
                            >
                                Damage calculation for shot {index + 1}
                                <ExternalLink size={14} aria-hidden="true" />
                            </a>
                        </div>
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
                className="max-h-[min(36rem,70dvh)] overflow-auto scroll-pt-10 -outline-offset-2 [&>[data-slot=table-container]]:overflow-visible"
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
