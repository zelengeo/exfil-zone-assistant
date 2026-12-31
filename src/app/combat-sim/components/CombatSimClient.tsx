'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { BookOpen, Loader2, Plus, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { trackAnalyticsEvent } from '@/lib/analytics';
import Layout from '@/components/layout/Layout';
import ShareButton from '@/components/ShareButton';
import ItemIcon from '@/components/items/ItemIcon';
import { Button } from '@/components/ui/button';
import Slider from '@/components/ui/slider';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useCombatSim, type CombatSimState } from '../hooks/useCombatSim';
import { MAX_LOADOUTS, slotLabel } from '../utils/loadout';
import { RANGE_VALUES } from '../utils/types';
import BodyView from './BodyView';
import CompareView from './CompareView';
import DefenderPanel from './DefenderPanel';
import LoadoutPicker, { type LoadoutPickerProps } from './LoadoutPicker';
import LoadoutRail from './LoadoutRail';
import NumbersView from './NumbersView';
import TargetView from './TargetView';
import ZoneReadout from './ZoneReadout';

// Live console tooling for the debug page.
import '../utils/combat-test-helper';

function Loadouts({ sim }: { sim: CombatSimState }) {
    const { loadouts, data, active, selectedId, catalogue, setLoadout, update } = sim;
    const [picker, setPicker] = useState<Pick<LoadoutPickerProps, 'current' | 'initialStep'> | null>(null);
    const add = useRef<HTMLButtonElement>(null);
    const full = loadouts.length >= MAX_LOADOUTS;

    return (
        <section className="divide-y divide-line-800 border border-line-800 bg-steel-800">
            <header className="flex min-h-11 items-center justify-between gap-2 ps-4 pe-2 sm:min-h-12">
                <h2 className="font-display text-xl font-bold text-ink-100 uppercase">Loadout</h2>
                <Button
                    type="button" ref={add} aria-disabled={full} aria-haspopup="dialog"
                    className="min-h-11 border-0 text-ink-300 aria-disabled:cursor-default aria-disabled:text-ink-500"
                    variant="quiet"
                    onClick={() => { if (!full) setPicker({ current: null, initialStep: 'weapon' }); }}
                >
                    {!full && <Plus aria-hidden="true" />}
                    {full ? '4 of 4 loadouts' : 'Add loadout'}
                </Button>
            </header>
            {loadouts.length > 1 && (
                <div className="flex divide-x divide-line-800" role="group" aria-label="Active loadout">
                    {loadouts.map(({ id, name, ammo }) => (
                        <button
                            key={id}
                            type="button"
                            onClick={() => update({ selectedId: id })}
                            aria-label={`Loadout ${slotLabel(id)}, ${name}, ${ammo?.name ?? 'no round'}`}
                            aria-pressed={id === selectedId}
                            className={cn(
                                'min-h-11 flex-1 gap-1 border-b-2 font-mono hover:bg-steel-700',
                                id === selectedId ? 'border-b-ember bg-steel-700 text-ink-hi' : 'border-b-transparent text-ink-400',
                            )}
                        >
                            {slotLabel(id)}
                            {ammo && <ItemIcon item={ammo} size={28} />}
                        </button>
                    ))}
                    <Button type="button" aria-label={`Remove loadout ${slotLabel(selectedId)}`}
                            variant="quiet" size="icon" className="size-11 border-0 hover:text-bad"
                            onClick={() => { setLoadout(null); add.current?.focus(); }}>
                        <Trash2 aria-hidden="true" />
                    </Button>
                </div>
            )}
            {active ? (
                <LoadoutRail
                    loadout={active}
                    data={data}
                    ammo={catalogue.ammo}
                    onEdit={(initialStep) => setPicker({ current: active, initialStep })}
                />
            ) : <p className="p-4 text-sm text-ink-400">Add a weapon and a compatible round to start.</p>}
            {picker && (
                <LoadoutPicker
                    {...picker}
                    loadoutId={picker.current?.id ?? String(loadouts.length)}
                    data={data}
                    ammo={catalogue.ammo}
                    onPick={(loadout) => { setLoadout(loadout); setPicker(null); }}
                    onClose={() => setPicker(null)}
                />
            )}
        </section>
    );
}

function Analysis({ sim }: { sim: CombatSimState }) {
    const { active, selected, outcomes, range, selectedZoneId, view, update } = sim;
    const reading = selected?.byZoneId.get(selectedZoneId);
    const shotsTab = useRef<HTMLButtonElement>(null);
    const rangeTab = useRef<HTMLButtonElement>(null);
    if (!selected || !reading) {
        return <ZoneReadout outcome={null} loadout={active ?? null} range={range} />;
    }

    const comparison = {
        outcomes, selected, zone: reading.zone, range,
        onInspect(selectedId: string, selectedZoneId: string, range: number) {
            update({ selectedId, selectedZoneId, range, view: 'read' });
            shotsTab.current?.focus({ preventScroll: true });
            shotsTab.current?.scrollIntoView({ block: 'nearest' });
        },
    };

    const zonePicker = (
        <TargetView outcome={selected} selectedZoneId={selectedZoneId}
                    onSelectZone={(selectedZoneId) => update({ selectedZoneId })} />
    );

    return (
        <div className="@container min-w-0">
            <Tabs value={view} className="gap-3" onValueChange={(view) => {
                if (view === 'body' || view === 'read' || view === 'compare' || view === 'numbers') update({ view });
            }}>
                <TabsList aria-label="Analysis" className="h-auto w-full justify-start rounded-none border-b border-line-700 bg-transparent p-0">
                    {[
                        ['body', 'Body'], ['read', 'Shots'], ['compare', 'Compare'], ['numbers', 'Range & spray'],
                    ].map(([value, title]) => (
                        <TabsTrigger
                            key={value} value={value}
                            ref={value === 'read' ? shotsTab : value === 'numbers' ? rangeTab : undefined}
                            className="min-h-11 scroll-mt-20 rounded-none border-0 border-b-2 px-1 font-display text-base font-bold text-ink-400 uppercase hover:bg-steel-800 hover:text-ink-hi data-[state=active]:border-ember data-[state=active]:bg-steel-800 data-[state=active]:text-ink-hi data-[state=active]:shadow-none @sm:flex-none @sm:px-5 @sm:text-lg"
                        >
                            {title}
                        </TabsTrigger>
                    ))}
                </TabsList>
                <TabsContent value="body">
                    <BodyView outcome={selected} range={range} metric={sim.metric}
                              onMetricChange={(metric) => update({ metric })}
                              onSelectZone={(id) => comparison.onInspect(selected.loadoutId, id, range)} />
                </TabsContent>
                <TabsContent value="read" className="space-y-3">
                    <div className="flex items-stretch gap-2">
                        {zonePicker}
                        {range > 0 && (
                            <Button variant="quiet" className="h-auto min-w-16 border-line-700 bg-steel-800 font-mono text-ink-300"
                                    aria-label={`Change range, ${range} metres`}
                                    onClick={() => { update({ view: 'numbers' }); rangeTab.current?.focus(); }}>
                                {range} m
                            </Button>
                        )}
                    </div>
                    <ZoneReadout outcome={reading} loadout={selected.loadout} range={range} />
                </TabsContent>
                <TabsContent value="compare"><CompareView {...comparison} /></TabsContent>
                <TabsContent value="numbers" className="space-y-3">
                    <div className="grid gap-2 @md:grid-cols-[minmax(12rem,1fr)_minmax(12rem,1.3fr)]">
                        {zonePicker}
                        <div className="flex min-w-0 items-center gap-4 border border-line-800 bg-steel-800 ps-3 pe-5">
                            <span className="py-2">
                                <span className="eyebrow block">Range</span>
                                <span className="mt-1 block w-14 font-mono text-base leading-tight whitespace-nowrap text-ink-hi tabular">{range} m</span>
                            </span>
                            <Slider value={range} min={0} max={600} step={10} ticks={RANGE_VALUES} label="Range in metres"
                                    valueText={(value) => `${value} metres`} onChange={(range) => update({ range })} />
                        </div>
                    </div>
                    <NumbersView {...comparison} />
                </TabsContent>
            </Tabs>
        </div>
    );
}

export default function CombatSimClient() {
    const { error, sim } = useCombatSim();
    return (
        <Layout containerClassName="w-full max-w-6xl px-3 py-3 sm:px-6 sm:py-6">
            <header className="mb-3 flex items-center justify-between gap-1 sm:mb-4">
                <h1 className="font-display text-xl leading-tight font-extrabold tracking-wide text-ink-100 uppercase min-[375px]:text-2xl sm:text-4xl">
                    Combat Sim<span className="max-[375px]:sr-only">ulator</span>
                </h1>
                <div className="flex items-center sm:gap-3">
                    <Link href="/guides/combat-sim-usage" className="flex min-h-11 min-w-11 items-center justify-center gap-2 text-sm text-ink-400 hover:text-ink-hi">
                        <BookOpen size={17} aria-hidden="true" />
                        <span className="max-sm:sr-only">Guide</span>
                    </Link>
                    {sim && (
                        <ShareButton
                            getShareLink={sim.shareLink} title="Share setup" variant="quiet" size="default"
                            className="min-h-11 text-ink-200 max-[375px]:has-[>svg]:px-2"
                            onShared={() => trackAnalyticsEvent({
                                name: 'comparison_shared', properties: { loadout_count: sim.loadouts.length },
                            })}
                        />
                    )}
                </div>
            </header>
            {error ? (
                <div role="alert" className="border border-bad/40 bg-steel-800 p-4 text-sm text-bad">
                    {error}
                    <Button type="button" variant="quiet" className="ms-3 min-h-11" onClick={() => window.location.reload()}>Retry</Button>
                </div>
            ) : sim ? (
                <div className="grid items-start gap-3 sm:gap-4 shell:grid-cols-[minmax(21rem,35%)_minmax(0,1fr)] shell:gap-5">
                    <div className="grid min-w-0 items-start gap-3 sm:gap-4 sm:max-shell:grid-cols-2">
                        <Loadouts sim={sim} />
                        <DefenderPanel
                            defender={sim.defender}
                            onChange={sim.setDefender}
                            vests={sim.catalogue.vests}
                            helmets={sim.catalogue.helmets}
                            shields={sim.catalogue.shields}
                        />
                    </div>
                    <Analysis sim={sim} />
                </div>
            ) : (
                <div role="status" className="flex items-center justify-center gap-2 py-24 text-sm text-ink-400">
                    <Loader2 size={18} className="animate-spin" aria-hidden="true" />
                    Loading simulator…
                </div>
            )}
        </Layout>
    );
}
