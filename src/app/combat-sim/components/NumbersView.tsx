'use client';

import { cn } from '@/lib/utils';
import { ConfidenceTag } from '@/components/ui/confidence';
import { sprayCadence } from '../utils/loadout';
import { aimedZoneLabel, formatSeconds, formatShots, zoneName } from '../utils/scenario';
import { ZONE_GROUP_LABELS } from '../utils/target-model';
import type { SprayEstimate } from '../utils/spray';
import CompareView, { type CompareViewProps } from './CompareView';
import PanelNote from './PanelNote';

function Stat({ label, value, hi }: { label: string; value: string; hi?: boolean }) {
    return (
        <span>
            <span className="eyebrow block mb-1">{label}</span>
            <span className={cn('font-mono tabular text-lg', hi ? 'text-ink-hi' : 'text-ink-100')}>{value}</span>
        </span>
    );
}

function SprayFigures({ spray }: { spray: SprayEstimate }) {
    return (
        <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
                <Stat hi label="Rounds" value={spray.rounds !== null ? String(Math.round(spray.rounds)) : '∞'} />
                <Stat label="Time" value={formatSeconds(spray.seconds ?? Infinity)} />
                <Stat label="Hit rate" value={`${Math.round(spray.hitRate * 100)}%`} />
                <Stat label="Spread radius" value={`${spray.spreadRadiusCm.toFixed(1)} cm`} />
                <Stat label="Climb" value={`${spray.climbCm.toFixed(1)} cm`} />
            </div>
            <div>
                <span className="eyebrow block mb-1.5">Where the rounds landed</span>
                <div className="flex flex-col gap-1">
                    {spray.distribution.map((hit) => {
                        const label = hit.group === 'miss' ? 'Missed' : ZONE_GROUP_LABELS[hit.group];
                        const percent = Math.round(hit.p * 100);
                        return (
                            <div key={hit.group} className="flex items-center gap-2">
                                <span className="w-28 shrink-0 text-xs text-ink-300">{label}</span>
                                <span className="flex-1 h-1 bg-steel-700 min-w-8" aria-hidden="true">
                                    <span className="block h-full bg-ink-400" style={{ width: `${percent}%` }} />
                                </span>
                                <span className="font-mono tabular text-xs text-ink-200 w-10 text-right">{percent}%</span>
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}

export default function NumbersView(props: CompareViewProps) {
    const { selected, onInspect, range } = props;
    const { bestCase, aimed, spray } = selected.verdict;
    return (
        <div className="space-y-4">
            <CompareView {...props} byRange />
            <section className="divide-y divide-line-800 border border-line-800 bg-steel-800">
                <header className="flex min-h-12 items-center justify-between gap-2 px-4">
                    <h2 className="font-display text-xl font-bold text-ink-100 uppercase">Best shots at {range} m</h2>
                    <PanelNote label="best shots" className="size-11">
                        <p>Best case includes the head. Aimed shows the fewest rounds anywhere below it. Choose a reading to inspect one of the winning zones.</p>
                    </PanelNote>
                </header>
                {[
                    { title: 'Best case', result: bestCase },
                    { title: 'Aimed', result: aimed },
                ].map(({ title, result }) => result && (
                    <button
                        type="button"
                        key={title}
                        className="flex min-h-12 w-full flex-wrap justify-start gap-x-3 px-4 py-2 text-left text-sm hover:bg-steel-750"
                        onClick={() => onInspect(selected.loadoutId, result.zone.id, range)}
                    >
                        <span className="font-medium text-ink-100">{title}</span>
                        <span className="me-auto text-ink-400">
                            {result.zone.group === 'head' ? zoneName(result.zone) : aimedZoneLabel(result, selected.body)}
                        </span>
                        <span className="font-mono text-ink-hi tabular">
                            {formatShots(result.shotsToKill)} {result.shotsToKill === 1 ? 'shot' : 'shots'}
                        </span>
                        <span className="font-mono tabular">{formatSeconds(result.ttk)}</span>
                    </button>
                ))}
            </section>
            {spray && (
                <section className="border border-line-800 bg-steel-800">
                    <header className="flex min-h-12 flex-wrap items-center gap-x-3 border-b border-line-800 px-4">
                        <h2 className="font-display text-xl font-bold text-ink-100 uppercase">Spray at {range} m</h2>
                        <ConfidenceTag level="estimated" />
                        <PanelNote label="the spray estimate" className="ms-auto size-11">
                            <p>
                                The model starts at the upper chest of a standing target seen from the front.
                                It follows the build&rsquo;s recoil and spread with {Math.round(spray.compensation * 100)}% of climb corrected.
                                Movement, leaning and pauses between bursts are excluded.
                            </p>
                        </PanelNote>
                    </header>
                    <div className="space-y-4 p-4">
                        <p className="text-sm text-ink-400">Front · Upper chest · {sprayCadence(selected.loadout)}</p>
                        <SprayFigures spray={spray} />
                    </div>
                </section>
            )}
        </div>
    );
}
