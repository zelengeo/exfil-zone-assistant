'use client';

import { useMemo } from 'react';
import { cn } from '@/lib/utils';
import { GradeMeterInline } from '@/components/quality/GradeMeter';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { slotLabel } from '../utils/loadout';
import {
    formatSeconds, formatShots, outcomeFor, protectionLabel, shotsGrade, shotsRangeLabel, SHOTS_RAMP,
    zoneName, zoneSections, type LoadoutOutcome, type ZoneOutcome,
} from '../utils/scenario';
import { RANGE_VALUES } from '../utils/types';
import { LIMB_TIERS, ZONE_GROUP_LABELS, type TargetZone } from '../utils/target-model';
import PanelNote from './PanelNote';

export interface CompareViewProps {
    outcomes: LoadoutOutcome[];
    selected: LoadoutOutcome;
    zone: TargetZone;
    range: number;
    byRange?: boolean;
    onInspect: (id: string, zoneId: string, range: number) => void;
}

const limbGroups = new Set(LIMB_TIERS.flatMap(({ groups }) => groups));

function sameReading(left?: ZoneOutcome, right?: ZoneOutcome): boolean {
    if (!left || !right) return false;
    const a = left.zone.armour;
    const b = right.zone.armour;
    return left.shotsToKill === right.shotsToKill && left.ttk === right.ttk
        && left.isProtected === right.isProtected && left.armorClass === right.armorClass
        && a?.item.id === b?.item.id && a?.condition === b?.condition && a?.blunt === b?.blunt
        && Math.round(left.zone.covered * 100) === Math.round(right.zone.covered * 100);
}

export function comparisonZones(outcomes: LoadoutOutcome[], selected: LoadoutOutcome, zone: TargetZone) {
    const rows: { label: string; reading: ZoneOutcome }[] = [];
    for (const { entries } of zoneSections(selected)) {
        // zoneSections orders each limb pair left then right. Keep the chosen side for inspection.
        for (let i = 0; i < entries.length; i++) {
            const left = entries[i];
            const right = entries[i + 1];
            const group = left.zone.group;
            if (limbGroups.has(group) && right?.zone.group === group
                && outcomes.every(({ byZoneId }) => sameReading(byZoneId.get(left.zone.id), byZoneId.get(right.zone.id)))) {
                rows.push({ label: ZONE_GROUP_LABELS[group], reading: zone.id === right.zone.id ? right : left });
                i++;
            } else {
                rows.push({ label: zoneName(left.zone), reading: left });
            }
        }
    }
    return rows;
}

/**
 * The same matrix answers two questions. Hold range constant to compare zones,
 * or hold the zone constant to compare ranges. Each cell opens precisely its own run.
 */
export default function CompareView({
    outcomes, selected, zone, range, byRange = false, onInspect,
}: CompareViewProps) {
    const rows = useMemo(() => {
        if (byRange) {
            // Keep a custom distance visible once, in order, and reuse its exact Body reading.
            const distances = [...new Set([...RANGE_VALUES, range])].sort((a, b) => a - b);
            return distances.map((distance) => ({
                label: `${distance} m`,
                distance,
                target: zone,
                protection: null,
                cells: outcomes.map(({ loadout, byZoneId }) => distance === range
                    ? byZoneId.get(zone.id) : outcomeFor(zone, loadout, distance)),
            }));
        }
        return comparisonZones(outcomes, selected, zone).map(({ label, reading }) => ({
            label,
            distance: range,
            target: reading.zone,
            protection: protectionLabel(reading, true) || 'Bare',
            cells: outcomes.map((entry) => entry.byZoneId.get(reading.zone.id)),
        }));
    }, [byRange, outcomes, range, selected, zone]);
    const heading = byRange ? `Range · ${zoneName(zone)}` : `All zones · ${range} m`;

    return (
        <section className="min-w-0 border border-line-800 bg-steel-800">
            <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 px-4">
                <h2 className="font-display text-xl font-bold text-ink-100 uppercase">{heading}</h2>
                <PanelNote label="the comparison" className="size-11">
                    <p>Choose a cell to inspect the shots against the same target.</p>
                    {!byRange && <p>Percentages show coverage, and shots on partly covered zones hit the armour.</p>}
                    <p>∞ means no kill within the shot limit.</p>
                </PanelNote>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-y border-line-800 px-4 py-2 text-xs text-ink-300">
                <span>Shots to kill · Time</span>
                {SHOTS_RAMP.map((step, index) => (
                    <span key={step.label} className="inline-flex items-center gap-1.5">
                        <GradeMeterInline grade={shotsGrade(step.max)} />
                        {shotsRangeLabel(index)} {step.label}
                    </span>
                ))}
            </div>
            <div role="region" aria-label={heading} tabIndex={0}
                 className="relative max-h-[65dvh] overflow-auto scroll-pt-24 scroll-ps-36 focus-visible:-outline-offset-2 [&>[data-slot=table-container]]:overflow-visible">
                <Table className="w-full border-separate border-spacing-0 text-sm">
                    <caption className="sr-only">Shots and time to kill by {byRange ? 'range' : 'zone'} and loadout</caption>
                    <TableHeader className="sticky top-0 z-10 bg-steel-850">
                        <TableRow className="border-0 hover:bg-transparent">
                            <TableHead scope="col" className="sticky left-0 z-10 w-36 min-w-28 bg-steel-850 px-3 py-3 text-left whitespace-normal text-ink-400">
                                {byRange ? 'Range' : 'Hit zone'}
                            </TableHead>
                            {outcomes.map(({ loadout }) => (
                                <TableHead key={loadout.id} scope="col" className="min-w-24 max-w-48 border-l border-line-800 px-2 py-2 text-center font-medium whitespace-normal wrap-anywhere">
                                    <span className="text-ink-100">
                                        <span className="me-1 font-mono text-ink-400">{slotLabel(loadout.id)}</span>
                                        {loadout.name}
                                    </span>
                                    <span className="mt-1 block text-xs text-ink-400">{loadout.ammo?.name}</span>
                                </TableHead>
                            ))}
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {rows.map(({ label, distance, target, cells, protection }) => (
                            <TableRow key={byRange ? distance : target.id} className="border-0 hover:bg-transparent">
                                <TableHead scope="row" className="sticky left-0 z-1 border-t border-line-800 bg-steel-800 px-3 py-2 text-left font-medium whitespace-normal text-ink-100">
                                    {label}
                                    {protection && <span className="block text-xs font-normal text-ink-400">{protection}</span>}
                                </TableHead>
                                {cells.map((cell, index) => {
                                    const entry = outcomes[index];
                                    const active = entry.loadoutId === selected.loadoutId && target.id === zone.id && distance === range;
                                    return (
                                        <TableCell key={entry.loadoutId} className="border-t border-l border-line-800 p-0 text-center whitespace-normal">
                                            {cell ? (
                                                <button
                                                    type="button"
                                                    aria-current={active || undefined}
                                                    onClick={() => onInspect(entry.loadoutId, target.id, distance)}
                                                    className={cn(
                                                        'relative flex min-h-14 w-full flex-wrap items-center justify-center gap-x-3 gap-y-0.5 px-2 py-1 font-mono tabular',
                                                        'transition-colors hover:bg-steel-700 focus-visible:-outline-offset-2',
                                                        active && 'bg-ember/5 outline-1 -outline-offset-1 outline-ember',
                                                    )}
                                                >
                                                    <span className="sr-only">Inspect {label}, loadout {slotLabel(entry.loadoutId)}, </span>
                                                    <span className="inline-flex items-center gap-2 text-base font-semibold text-ink-hi">
                                                        {formatShots(cell.shotsToKill)}
                                                        <span className="sr-only">{cell.shotsToKill === 1 ? ' shot' : ' shots'}</span>
                                                        <GradeMeterInline grade={shotsGrade(cell.shotsToKill)} />
                                                    </span>
                                                    <span className="text-xs text-ink-300">{formatSeconds(cell.ttk)}</span>
                                                </button>
                                            ) : '—'}
                                        </TableCell>
                                    );
                                })}
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </div>
        </section>
    );
}
