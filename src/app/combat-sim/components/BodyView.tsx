'use client';

import { Shield } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import type { BodyMetric } from '../utils/setup';
import { formatSeconds, formatShots, protectionLabel, shotsGrade, zoneName, type LoadoutOutcome, type ZoneOutcome } from '../utils/scenario';
import { ZONE_GROUP_LABELS } from '../utils/target-model';
import PanelNote from './PanelNote';

interface BodyViewProps {
    outcome: LoadoutOutcome;
    range: number;
    metric: BodyMetric;
    onMetricChange: (metric: BodyMetric) => void;
    onSelectZone: (id: string) => void;
}

// Display geometry only. The centre line is x=0, with 44px between torso readings.
// Mirror the drawing, never the results. The target's own right is the viewer's left.
interface Segment {
    x: number;
    y: number;
    path: string;
}

const HEAD: Segment = {
    x: 0, y: 34,
    path: 'M-22 21 Q-20 5 0 5 Q20 5 22 21 L21 31 L24 33 21 44 18 45 14 55 6 62 H-6 L-14 55 -18 45 -21 44 -24 33 -21 31 Z',
};

const TORSO: Record<string, Segment> = {
    spine_03: {
        x: 0, y: 91,
        path: 'M-14 59 L-7 65 H7 L14 59 17 70 48 81 45 109 26 113 H-26 L-45 109 -48 81 -17 70 Z',
    },
    spine_02: {
        x: 0, y: 135,
        path: 'M-45 113 L-27 117 H27 L45 113 40 136 34 154 H-34 L-40 136 Z',
    },
    spine_01: {
        x: 0, y: 179,
        path: 'M-34 158 H34 L33 179 39 196 23 200 H-23 L-39 196 -33 179 Z',
    },
    pelvis: {
        x: 0, y: 223,
        path: 'M-40 200 L-24 204 H24 L40 200 47 221 29 229 9 246 H-9 L-29 229 -47 221 Z',
    },
};

const LIMBS: Record<string, Segment> = {
    upperArm: {
        x: 72, y: 113,
        path: 'M52 82 Q75 82 80 103 L91 143 84 155 63 148 54 126 49 109 Z',
    },
    forearm: {
        x: 102, y: 201,
        path: 'M65 153 L86 160 93 149 Q107 157 110 175 L119 213 126 228 126 245 118 256 110 253 110 241 106 236 105 245 100 243 100 224 80 190 Q71 180 65 153 Z',
    },
    thigh: {
        x: 30, y: 284,
        path: 'M49 225 Q57 258 49 297 L48 326 40 337 18 333 12 303 5 250 12 249 31 233 Z',
    },
    calf: {
        x: 37, y: 380,
        path: 'M18 337 L42 341 49 332 Q57 353 53 375 L47 422 61 443 60 451 H27 L24 443 26 424 18 385 Q13 366 18 337 Z',
    },
};

function segmentFor({ zone }: ZoneOutcome) {
    if (zone.group === 'head') return HEAD;
    return TORSO[zone.bone] ?? LIMBS[zone.group];
}

function covered({ zone }: ZoneOutcome) {
    return !!zone.armour && zone.armour.condition > 0;
}

function description(entry: ZoneOutcome, metric: BodyMetric) {
    const { zone, shotsToKill, ttk } = entry;
    const result = !Number.isFinite(shotsToKill) ? 'no kill' : metric === 'time'
        ? formatSeconds(ttk)
        : `${formatShots(shotsToKill)} ${shotsToKill === 1 ? 'shot' : 'shots'}`;
    return `${zoneName(zone)}, ${result}, ${protectionLabel(entry, true) || 'unarmoured'}`;
}

function Reading({ entry, metric }: { entry: ZoneOutcome; metric: BodyMetric }) {
    const time = metric === 'time';
    return (
        <span className={cn(
            'relative inline-flex shrink-0 items-center gap-0.5 font-mono font-semibold text-ink-hi tabular',
            time ? 'z-1 flex-col text-sm/none' : 'text-lg/none',
        )}>
            {covered(entry) && <Shield size={14} strokeWidth={2.25} aria-hidden="true" />}
            {time ? (
                <span className={cn('bg-steel-900/90 px-0.5 py-1', Number.isFinite(entry.ttk) && entry.ttk >= 10 && 'text-xs/none')}>
                    {formatSeconds(entry.ttk)}
                </span>
            ) : formatShots(entry.shotsToKill)}
        </span>
    );
}

// A helmet can give up to three different answers. Do not colour the entire head
// with one of them, or imply that a small opening covers the whole face.
function HeadReadings({
    head, metric, onSelectZone,
}: { head: ZoneOutcome[] } & Pick<BodyViewProps, 'metric' | 'onSelectZone'>) {
    const shell = head.some(({ zone }) => zone.short === 'shell');
    return head.map((entry) => {
        const { zone } = entry;
        const right = zone.short === 'open' || (zone.short === 'face' && head.length === 2 && shell);
        const share = (zone.headShare ?? 0) * 100;
        const label = zone.short === 'shell' ? 'Helmet' : zone.short === 'face' ? 'Shield' : 'Exposed';
        return (
            <button type="button" key={zone.id} aria-label={description(entry, metric)}
                    className={cn(
                        'absolute flex min-h-11 w-[calc(50%-2rem)] max-w-40 items-center justify-between gap-0.5 border-line-700 bg-steel-800 px-0.5 hover:bg-steel-700 @xs:px-2',
                        right ? 'left-[calc(50%+2rem)] border-l-2' : 'right-[calc(50%+2rem)] flex-row-reverse border-r-2',
                        head.length === 3 && !right
                            ? zone.short === 'face' ? 'top-6.5' : '-top-5'
                            : 'top-3',
                    )}
                    style={{ borderColor: shotsGrade(entry.shotsToKill).color }}
                    onClick={() => onSelectZone(zone.id)}>
                <Reading entry={entry} metric={metric} />
                <span className={cn('text-xs font-medium text-ink-100 @xs:text-sm', right ? 'text-right' : 'text-left')}>
                    <span className="@md:hidden">{label}</span>
                    <span className="hidden @md:inline">{zoneName(zone)}</span>
                    <span className="block font-mono text-xs font-normal text-ink-400">{share < 1 ? '<1' : Math.round(share)}%</span>
                </span>
            </button>
        );
    });
}

export default function BodyView({ outcome, range, metric, onMetricChange, onSelectZone }: BodyViewProps) {
    const split = outcome.head.length > 1;
    // The game lists pelvis first. Keyboard navigation follows the picture from head to feet.
    const entries = [...(split ? outcome.body : outcome.zones)].sort((a, b) => segmentFor(a).y - segmentFor(b).y);
    const armoured = outcome.zones.some(covered);
    return (
        <section className="@container border border-line-800 bg-steel-800">
            <header className="flex items-center border-b border-line-800 p-1.5 @sm:px-3">
                <h2 className="sr-only">{metric === 'time' ? 'Time to kill' : 'Shots to kill'}</h2>
                <div role="group" aria-label="Body display" className="flex">
                    {(['shots', 'time'] as const).map((value) => (
                        <Button
                            key={value}
                            type="button"
                            variant="quiet"
                            aria-pressed={metric === value}
                            onClick={() => onMetricChange(value)}
                            className={cn(
                                'h-11 min-w-12 gap-0 px-2 font-display text-base font-bold uppercase @sm:min-w-28 @sm:px-3 @sm:text-lg',
                                value === 'time' && '-ms-px',
                                metric === value ? 'z-1 border-ember bg-ember/10 text-ink-hi hover:border-ember' : 'text-ink-400',
                            )}
                        >
                            {value === 'shots' ? 'Shots' : 'Time'}<span className="ms-1 @max-sm:sr-only">to kill</span>
                        </Button>
                    ))}
                </div>
                <PanelNote label="the body" className="size-11" align="start">
                    <p>Choose a value to inspect the shots. Time starts at the first hit, and ∞ means the target survived the shot limit.</p>
                    <p>Shots hit armour on partly covered zones, and head percentages show the area each reading covers.</p>
                </PanelNote>
                <span className="ms-auto flex flex-col items-end gap-0.5 pe-1 text-xs text-ink-300 @xs:flex-row @xs:items-center @xs:gap-3 @sm:gap-5 @sm:text-sm">
                    {armoured && <span className="inline-flex items-center gap-1"><Shield size={14} aria-hidden="true" /> Armoured</span>}
                    {range > 0 && <span className="font-mono">{range} m</span>}
                </span>
            </header>
            <div className={cn('plot-grid pb-2', outcome.head.length === 3 ? 'pt-7' : 'pt-2')}>
                <div className="relative mx-auto h-[456px] max-w-xl">
                    {split && (
                        <>
                            <svg aria-hidden="true" viewBox="-25 0 50 66" className="pointer-events-none absolute left-1/2 h-16.5 w-12.5 -translate-x-1/2 fill-steel-600 stroke-ink-500">
                                <path d={HEAD.path} />
                                <path d="M-23 32 V24 Q-22 4 0 4 Q22 4 23 24 V32 L14 27 H-14 Z" className="fill-steel-700" />
                            </svg>
                            <HeadReadings head={outcome.head} metric={metric} onSelectZone={onSelectZone} />
                        </>
                    )}
                    {entries.map((entry) => {
                        const { zone } = entry;
                        const segment = segmentFor(entry);
                        const mirror = zone.bone.endsWith('_r');
                        const x = mirror ? -segment.x : segment.x;
                        const { y, path } = segment;
                        const label = x === 0 ? zoneName(zone) : mirror ? ZONE_GROUP_LABELS[zone.group] : null;
                        return (
                            <button
                                type="button"
                                key={zone.id}
                                aria-label={description(entry, metric)}
                                onClick={() => onSelectZone(zone.id)}
                                style={{ left: `calc(50% + ${x}px)`, top: y, color: shotsGrade(entry.shotsToKill).color }}
                                className="group absolute size-[44px] -translate-1/2 focus-visible:z-10"
                            >
                                <svg aria-hidden="true" viewBox={`${x - 22} ${y - 22} 44 44`}
                                     className="pointer-events-none absolute inset-0 size-full overflow-visible">
                                    <path d={path} transform={mirror ? 'scale(-1 1)' : undefined}
                                          className="pointer-events-auto fill-current/20 stroke-current/70 stroke-1 transition-colors group-hover:fill-current/40 group-focus-visible:fill-current/40" />
                                </svg>
                                <Reading entry={entry} metric={metric} />
                                {label && (
                                    <span className={cn(
                                        'pointer-events-none absolute hidden items-center gap-2 text-sm font-medium whitespace-nowrap text-ink-300 group-hover:text-ink-hi @md:flex',
                                        mirror ? 'right-full flex-row-reverse' : 'left-full',
                                    )}>
                                        <span className="h-px bg-line-500" style={{ width: 111 - Math.abs(x) }} />
                                        <span className="pointer-events-auto inline-flex min-h-11 items-center">{label}</span>
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}
