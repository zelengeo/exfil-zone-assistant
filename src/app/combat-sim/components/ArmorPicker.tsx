'use client';

import { useId, useMemo, useState, type ReactElement } from 'react';
import { Check, Search, ShieldOff, X } from 'lucide-react';

import type { Armor } from '@/types/items';
import { armorClassLabel } from '@/lib/protection/armorClassScale';
import { armorRankings } from '@/lib/quality/itemGrades';
import { cn } from '@/lib/utils';
import {
    Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import ItemIcon from '@/components/items/ItemIcon';
import { GradeMeterInline } from '@/components/quality/GradeMeter';
import ClassLadder from './ClassLadder';

interface ArmorListProps<T extends Armor> {
    title: string;
    items: T[];
    /** A face shield competes with the whole shelf, even when only one fits. */
    peers?: T[];
    emptyLabel: string;
    selectedId: string | null;
    onSelect: (item: T | null) => void;
}

export interface ArmorPickerProps<T extends Armor> extends ArmorListProps<T> {
    /** The damage guide mounts the picker already open, with its own trigger. */
    children?: ReactElement;
    onClose?: () => void;
}

function rowClass(selected: boolean) {
    return cn(
        'w-full min-h-14 justify-start gap-3 border-s-2 px-3 py-2 text-left transition-colors',
        'focus-visible:-outline-offset-2',
        selected ? 'border-ember bg-steel-700' : 'border-transparent hover:bg-steel-750',
    );
}

// Keep the search and list inside the portal so closed gear slots have no
// catalogue work and reopening always starts with the whole list.
function ArmorList<T extends Armor>({
    title, items, peers = items, emptyLabel, selectedId, onSelect,
}: ArmorListProps<T>) {
    const [query, setQuery] = useState('');
    const searchId = useId();
    const filter = query.trim().toLowerCase();
    const byClass = useMemo(() => {
        const groups = new Map<number, T[]>();
        for (const item of items) {
            const rating = item.stats.armorClass;
            const search = `${item.name.toLowerCase()} class ${armorClassLabel(rating)}`;
            if (!search.includes(filter)) continue;
            const bucket = groups.get(rating);
            if (bucket) bucket.push(item);
            else groups.set(rating, [item]);
        }
        // Group by exact class. A 3.5 plate and a class 4 plate light the same rung.
        return [...groups.entries()]
            .sort(([a], [b]) => b - a)
            .map(([rating, group]) => ({
                rating,
                items: group.sort((a, b) => (b.stats.maxDurability ?? 0) - (a.stats.maxDurability ?? 0)),
            }));
    }, [items, filter]);

    return (
        <>
            <header className="space-y-2 border-b border-line-700 px-3 pt-2 pb-3">
                <div className="flex items-center justify-between gap-3">
                    <DialogTitle className="font-display text-xl font-bold text-ink-100 uppercase">
                        {title}
                    </DialogTitle>
                    <DialogDescription className="sr-only">
                        Choose a piece of armour. Higher classes come first.
                    </DialogDescription>
                    <DialogClose
                        aria-label="Close without changing armour"
                        className="size-11 shrink-0 text-ink-400 hover:bg-steel-700 hover:text-ink-hi"
                    >
                        <X size={20} aria-hidden="true" />
                    </DialogClose>
                </div>
                <search className="relative">
                    <label className="sr-only" htmlFor={searchId}>Search {title} by name or class</label>
                    <Search
                        size={16}
                        aria-hidden="true"
                        className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-500"
                    />
                    <Input
                        id={searchId}
                        type="search"
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder="Search by name or class"
                        className="min-h-11 rounded-none border-line-700 bg-steel-850 ps-9"
                    />
                </search>
            </header>
            <div className="min-h-0 scroll-pt-9 overflow-y-auto overscroll-contain">
                {!filter && (
                    <DialogClose
                        onClick={() => onSelect(null)}
                        aria-pressed={selectedId === null}
                        className={rowClass(selectedId === null)}
                    >
                        <ShieldOff size={20} aria-hidden="true" className="mx-3.5 shrink-0 text-ink-500" />
                        <span className="text-sm text-ink-200">{emptyLabel}</span>
                        {!selectedId && <Check size={16} aria-hidden="true" className="ms-auto text-ember" />}
                    </DialogClose>
                )}
                {byClass.map(({ rating, items: group }) => (
                    <section key={rating}>
                        <h3 className="eyebrow sticky top-0 z-10 bg-steel-850 px-4 py-3">
                            Class {armorClassLabel(rating)}
                        </h3>
                        <ul className="divide-y divide-line-800">
                            {group.map((item) => {
                                const selected = item.id === selectedId;
                                const { grade } = armorRankings(item, peers).maxDurability;
                                return (
                                    <li key={item.id}>
                                        <DialogClose
                                            onClick={() => onSelect(item)}
                                            aria-pressed={selected}
                                            className={rowClass(selected)}
                                        >
                                            <ItemIcon item={item} />
                                            <span className="min-w-0 flex-1">
                                                <span className="text-sm leading-tight font-semibold wrap-anywhere text-ink-100">
                                                    {item.name}
                                                </span>
                                                {selected && <Check size={15} aria-hidden="true" className="ms-1 inline text-ember" />}
                                                <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-ink-400">
                                                    {item.stats.maxDurability ? `${item.stats.maxDurability} durability` : 'No durability data'}
                                                    {grade && (
                                                        <>
                                                            <GradeMeterInline grade={grade} />
                                                            <span className="sr-only">{grade.label}</span>
                                                        </>
                                                    )}
                                                </span>
                                            </span>
                                            <span className="sr-only">Class</span>
                                            <ClassLadder value={item.stats.armorClass} size="sm" className="shrink-0" />
                                        </DialogClose>
                                    </li>
                                );
                            })}
                        </ul>
                    </section>
                ))}
                {!byClass.length && (
                    <p role="status" className="px-4 py-6 text-sm text-ink-400">
                        {filter ? 'No matching armour.' : 'No armour available.'}
                    </p>
                )}
            </div>
        </>
    );
}

export default function ArmorPicker<T extends Armor>({
    children, onClose, ...props
}: ArmorPickerProps<T>) {
    return (
        <Dialog defaultOpen={!children} onOpenChange={(open) => { if (!open) onClose?.(); }}>
            {children && <DialogTrigger asChild>{children}</DialogTrigger>}
            <DialogContent
                showCloseButton={false}
                className="flex max-h-[92dvh] flex-col gap-0 rounded-none border-line-700 bg-steel-800 p-0 sm:p-0"
            >
                <ArmorList {...props} />
            </DialogContent>
        </Dialog>
    );
}
