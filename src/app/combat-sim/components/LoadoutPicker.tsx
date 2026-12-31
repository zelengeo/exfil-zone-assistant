'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowUpRight, Check, ChevronRight, Search, X } from 'lucide-react';
import type { Ammunition, Weapon } from '@/types/items';
import { weaponClassOf } from '@/lib/gunsmith/bands';
import { findPart } from '@/lib/gunsmith/compatibility';
import { cn } from '@/lib/utils';
import type { GunsmithData } from '@/services/GunsmithService';
import { useSavedBuilds } from '@/app/gunsmith/hooks/useSavedBuilds';
import GunsmithStats from '@/components/gunsmith/GunsmithStats';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { gunsmithLink, loadoutFromPreset, loadoutFromSaved, type Loadout } from '../utils/loadout';
import { AmmoRow } from './AmmoDisplay';
import { WeaponSummary } from './LoadoutRail';
import PanelNote from './PanelNote';

export interface LoadoutPickerProps {
    loadoutId: string;
    current: Loadout | null;
    data: GunsmithData;
    ammo: Ammunition[];
    initialStep: 'weapon' | 'ammo';
    onPick: (loadout: Loadout) => void;
    onClose: () => void;
}

// Players type AK74, AK-74 or AK 74 for the same family. Keep variant names searchable too.
const searchable = (text: string) => text.toLowerCase().replace(/[\s.-]/g, '');

function classLabel(name: string | null) {
    if (!name) return 'Other';
    if (name === 'Boltaction') return 'Bolt action';
    return name.charAt(0).toUpperCase() + name.slice(1);
}

interface WeaponChoiceProps {
    item: Weapon | Loadout;
    data: GunsmithData;
    selected: boolean;
    onSelect: () => void;
}

function WeaponChoice({ item, data, selected, onSelect }: WeaponChoiceProps) {
    return (
        <button
            type="button"
            aria-pressed={selected}
            onClick={onSelect}
            className={cn(
                'w-full justify-start gap-3 border-s-2 px-3 py-2.5 text-left',
                'transition-colors focus-visible:-outline-offset-2',
                selected ? 'border-ember bg-steel-700' : 'border-transparent hover:bg-steel-750',
            )}
        >
            <WeaponSummary weapon={item} data={data} />
            {selected
                ? <Check size={16} className="shrink-0 text-ember" aria-hidden="true" />
                : <ChevronRight size={16} className="shrink-0 text-ink-500" aria-hidden="true" />}
        </button>
    );
}

function buildOption(id: string, name: string, item: Loadout | null) {
    const group = classLabel(weaponClassOf(item?.receiver));
    return {
        id, name, item, group,
        search: searchable(`${name} ${item?.receiver.name ?? ''} ${item?.build.sim.caliber ?? ''} ${group}`),
    };
}

/** One draft across both steps. Opening Ammunition directly preserves even an unsaved shared build. */
export default function LoadoutPicker({
    loadoutId, current, data, ammo, initialStep, onPick, onClose,
}: LoadoutPickerProps) {
    const { builds, ready } = useSavedBuilds();
    const searchId = useId();
    const classId = useId();
    const [query, setQuery] = useState('');
    const [weaponClass, setWeaponClass] = useState('all');
    const [step, setStep] = useState(current ? initialStep : 'weapon');
    const [draft, setDraft] = useState(current);
    const [choice, setChoice] = useState(current?.ammo);
    const opener = useRef<HTMLElement | null>(null);
    const title = useRef<HTMLHeadingElement>(null);

    // The old focused row is removed when moving between steps.
    useEffect(() => {
        if (opener.current) title.current?.focus();
    }, [step]);

    // Prepare the small saved set once. Only assemble catalogue presets when the user picks one.
    const options = useMemo(() => {
        if (step !== 'weapon') return [];
        const saved = ready ? builds.map((build) => buildOption(
            build.id, build.name, loadoutFromSaved(loadoutId, build, data.index, null),
        )) : [];
        // Shared builds have no local id. Keep them reachable when going back from their rounds.
        if (current?.source.kind === 'build' && !current.source.savedId) {
            saved.unshift(buildOption('shared', current.name, current));
        }
        const presets = data.presets.map((preset) => {
            const receiver = findPart(data.index, preset.receiverId);
            const group = classLabel(weaponClassOf(receiver));
            return {
                id: preset.id, name: preset.name, item: receiver ? preset : null, group,
                search: searchable(`${preset.name} ${preset.family ?? ''} ${preset.stats.caliber} ${group}`),
            };
        }).sort((a, b) => a.name.localeCompare(b.name));
        return [...saved, ...presets];
    }, [step, current, ready, builds, loadoutId, data]);

    const classes = [...new Set(options.map((option) => option.group))].sort();
    const needle = searchable(query);
    const selectedId = draft?.source.kind === 'preset' ? draft.source.presetId : draft?.source.savedId ?? 'shared';
    const matching = options
        .filter((option) => (weaponClass === 'all' || weaponClass === option.group) && option.search.includes(needle))
        .sort((a, b) => Number(b.id === selectedId) - Number(a.id === selectedId));

    const chooseWeapon = (weapon: Weapon | Loadout) => {
        const next = 'category' in weapon ? loadoutFromPreset(loadoutId, weapon, data.index, null) : weapon;
        if (next) {
            setDraft(next);
            setStep('ammo');
        }
    };

    // Preserve a compatible round even when the preset changes. Otherwise preview the highest
    // penetration round and show it explicitly before the player commits either selection.
    const caliber = draft?.build.sim.caliber;
    const rounds = ammo.filter((round) => round.stats.caliber === caliber)
        .sort((a, b) => b.stats.penetration - a.stats.penetration);
    const round = rounds.find((entry) => entry.id === choice?.id)
        ?? rounds.find((entry) => entry.id === current?.ammo?.id)
        ?? rounds[0];
    const baseId = draft?.source.kind === 'build'
        ? builds.find((entry) => entry.id === selectedId)?.basePresetId : undefined;
    const baseline = baseId ? data.presets.find((entry) => entry.id === baseId) : undefined;

    return (
        <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
            <DialogContent
                showCloseButton={false}
                aria-describedby={undefined}
                onOpenAutoFocus={(event) => {
                    event.preventDefault();
                    if (!opener.current && document.activeElement instanceof HTMLElement) {
                        opener.current = document.activeElement;
                    }
                    title.current?.focus();
                }}
                onCloseAutoFocus={(event) => {
                    event.preventDefault();
                    opener.current?.focus();
                }}
                className="flex max-h-[92dvh] max-w-[calc(100%-1rem)] flex-col gap-0 overflow-y-auto
                    overscroll-contain rounded-none border-line-700 bg-steel-800 p-0 shadow-none sm:max-w-2xl sm:p-0"
            >
                <header className="flex shrink-0 items-center gap-2 border-b border-line-800 p-2">
                    {step === 'ammo' && (
                        <Button variant="quiet" size="icon" className="size-11" aria-label="Change weapon"
                            onClick={() => setStep('weapon')}>
                            <ArrowLeft aria-hidden="true" />
                        </Button>
                    )}
                    <DialogTitle ref={title} tabIndex={-1} className="pl-1 text-xl text-ink-hi uppercase">
                        {step === 'weapon' ? 'Choose weapon' : 'Choose ammunition'}
                    </DialogTitle>
                    <PanelNote label={step === 'weapon' ? 'weapon stats' : 'round stats'} className="size-11">
                        {step === 'weapon' ? (
                            <p>Firing power scales damage. The four bars rank it against presets in the same class.
                                Fire rate sets the time between shots.</p>
                        ) : (
                            <p>Penetration uses the same six steps as armour class. The four damage bars
                                compare base damage within this calibre, per pellet for buckshot.
                                Grades need at least six rounds.</p>
                        )}
                    </PanelNote>
                    <Button variant="quiet" size="icon" className="ml-auto size-11" aria-label="Close without changes"
                        onClick={onClose}>
                        <X aria-hidden="true" />
                    </Button>
                </header>

                {step === 'weapon' || !draft ? (
                    <>
                        <search className="flex shrink-0 flex-wrap items-end gap-2 border-b border-line-800 p-3">
                            <div className="min-w-0 flex-[1_1_9rem]">
                                <label htmlFor={searchId} className="mb-1.5 block text-xs text-ink-400">
                                    Search weapons and builds
                                </label>
                                <div className="relative">
                                    <Search size={16} aria-hidden="true"
                                        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-500" />
                                    <Input
                                        id={searchId}
                                        type="search"
                                        value={query}
                                        onChange={(event) => setQuery(event.target.value)}
                                        placeholder="Name or calibre"
                                        className="min-h-11 rounded-none border-line-600 bg-steel-850 pl-9"
                                    />
                                </div>
                            </div>
                            <div>
                                <label htmlFor={classId} className="mb-1.5 block text-xs text-ink-400">Class</label>
                                <Select value={weaponClass} onValueChange={setWeaponClass}>
                                    <SelectTrigger id={classId} className="min-h-11 w-32 rounded-none bg-steel-850">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent className="rounded-none">
                                        <SelectItem className="min-h-11" value="all">All classes</SelectItem>
                                        {classes.map((group) => (
                                            <SelectItem key={group} className="min-h-11" value={group}>{group}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        </search>
                        <div key="weapons" className="max-h-[60dvh] min-h-24 overflow-y-auto overscroll-contain">
                            {matching.length === 0 ? (
                                <p role="status" className="p-6 text-center text-sm text-ink-400">
                                    No weapons match these filters.
                                </p>
                            ) : (
                                <ul className="divide-y divide-line-800">
                                    {matching.map(({ id, name, item }) => (
                                        <li key={id}>
                                            {item ? (
                                                <WeaponChoice
                                                    item={item}
                                                    data={data}
                                                    selected={!!draft && id === selectedId}
                                                    onSelect={() => chooseWeapon(item)}
                                                />
                                            ) : (
                                                <p className="p-3 text-sm text-ink-400 wrap-anywhere">{name} · Missing receiver</p>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </>
                ) : (
                    <div key="rounds" className="min-h-28 overflow-y-auto overscroll-contain">
                        <div className="flex items-center gap-3 px-3 pt-3">
                            <WeaponSummary weapon={draft} data={data} />
                        </div>
                        <div className="relative border-b border-line-700 px-3">
                            <details>
                                <summary className="min-h-11 w-fit max-w-[calc(100%-7rem)] cursor-pointer py-3 text-sm text-ink-300 hover:text-ink-hi">
                                    Weapon stats
                                </summary>
                                <GunsmithStats
                                    display={draft.build.display}
                                    baseline={baseline?.gunsmithDisplay}
                                    bands={data.bands}
                                    weaponClass={weaponClassOf(draft.receiver)}
                                    className="pb-3"
                                />
                            </details>
                            <Link href={gunsmithLink(draft)} prefetch={false}
                                className="absolute top-0 right-3 inline-flex min-h-11 items-center gap-1 text-sm text-ink-300 hover:text-ink-hi">
                                Gunsmith <ArrowUpRight size={16} aria-hidden="true" />
                            </Link>
                        </div>
                        {rounds.length === 0 ? (
                            <p className="p-6 text-sm text-warn">No compatible rounds. Choose another weapon.</p>
                        ) : (
                            <ul className="divide-y divide-line-800">
                                {rounds.map((entry) => (
                                    <li key={entry.id}>
                                        <AmmoRow
                                            ammo={entry}
                                            catalogue={rounds}
                                            selected={entry.id === round?.id}
                                            onSelect={() => setChoice(entry)}
                                        />
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                )}

                <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line-700 bg-steel-850 p-3">
                    {step === 'weapon' && (
                        <span className="me-auto text-sm text-ink-400">
                            {matching.length} {matching.length === 1 ? 'weapon' : 'weapons'}
                        </span>
                    )}
                    {step === 'ammo' && draft && round ? (
                        <>
                            <span className="min-w-0 flex-1 text-sm text-ink-100 wrap-break-word" role="status">
                                <span className="eyebrow mb-1 block">Selected</span>{round.name}
                            </span>
                            <Button variant="ember" className="min-h-11 font-display text-base font-semibold uppercase"
                                onClick={() => onPick({ ...draft, ammo: round })}>
                                Use loadout
                            </Button>
                        </>
                    ) : (
                        <Button variant="quiet" className="min-h-11" onClick={onClose}>Cancel</Button>
                    )}
                </footer>
            </DialogContent>
        </Dialog>
    );
}
