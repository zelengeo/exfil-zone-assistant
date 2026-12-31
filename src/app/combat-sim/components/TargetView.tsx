'use client';

import { Check, ChevronDown, Crosshair, X } from 'lucide-react';

import { cn } from '@/lib/utils';
import {
    Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';
import { formatSeconds, formatShots, protectionLabel, zoneSections, type LoadoutOutcome } from '../utils/scenario';

export interface TargetViewProps {
    outcome: LoadoutOutcome;
    selectedZoneId: string;
    onSelectZone: (id: string) => void;
    className?: string;
}

const COLUMNS = 'grid grid-cols-[minmax(0,1fr)_3rem_4.5rem] items-center gap-2 px-3';

export default function TargetView({
    outcome, selectedZoneId, onSelectZone, className,
}: TargetViewProps) {
    const sections = zoneSections(outcome, selectedZoneId);
    const selected = sections.flatMap(({ entries }) => entries).find(({ reading }) => reading.zone.id === selectedZoneId);
    return (
        <Dialog>
            <DialogTrigger
                className={cn(
                    'min-h-14 w-full min-w-0 justify-start gap-2 border border-line-700 bg-steel-800 px-3 py-2',
                    'text-left transition-colors hover:border-line-500 hover:bg-steel-750',
                    className,
                )}
            >
                <Crosshair size={18} className="shrink-0 text-ink-400" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                    <span className="eyebrow block">Hit zone</span>
                    <span className="mt-1 block text-base leading-tight font-semibold text-ink-100">
                        {selected?.label ?? 'Choose a zone'}
                    </span>
                </span>
                <ChevronDown size={16} className="shrink-0 text-ink-500" aria-hidden="true" />
            </DialogTrigger>

            <DialogContent
                showCloseButton={false}
                className="flex max-h-[92dvh] flex-col gap-0 rounded-none border-line-700 bg-steel-800 p-0 sm:p-0"
            >
                <header className="flex items-center justify-between gap-3 border-b border-line-700 py-2 ps-4 pe-2">
                    <DialogTitle className="font-display text-xl font-bold text-ink-100 uppercase">
                        Hit zone
                    </DialogTitle>
                    <DialogDescription className="sr-only">
                        Compare shots and time to kill, then choose a zone to inspect its shots.
                    </DialogDescription>
                    <DialogClose
                        aria-label="Close without changing zone"
                        className="size-11 shrink-0 text-ink-400 hover:bg-steel-700 hover:text-ink-hi"
                    >
                        <X size={20} aria-hidden="true" />
                    </DialogClose>
                </header>
                <div className="min-h-0 overflow-y-auto overscroll-contain">
                    {sections.map(({ name, entries }) => (
                        <section key={name}>
                            <div className={cn(COLUMNS, 'bg-steel-850 py-2 text-right')}>
                                <h3 className="eyebrow text-left">{name}</h3>
                                <span className="eyebrow-tight">Shots</span>
                                <span className="eyebrow-tight">Time</span>
                            </div>
                            <ul className="divide-y divide-line-800">
                                {entries.map(({ label, reading }) => {
                                    const { zone, shotsToKill, ttk } = reading;
                                    const active = selectedZoneId === zone.id;
                                    const detail = protectionLabel(reading);
                                    return (
                                        <li key={zone.id}>
                                            <DialogClose
                                                onClick={() => onSelectZone(zone.id)}
                                                aria-pressed={active}
                                                className={cn(
                                                    COLUMNS, 'min-h-11 w-full border-s-2 py-2 text-right text-sm',
                                                    'transition-colors focus-visible:-outline-offset-2',
                                                    active
                                                        ? 'border-ember bg-steel-700'
                                                        : 'border-transparent hover:bg-steel-750',
                                                )}
                                            >
                                                <span className="min-w-0 text-left">
                                                    <span className="font-medium text-ink-100">{label}</span>
                                                    {active && <Check size={15} className="ms-1 inline text-ember" aria-hidden="true" />}
                                                    {detail && <span className="block text-xs text-ink-400">{detail}</span>}
                                                </span>
                                                <span className="font-mono text-ink-hi tabular">
                                                    <span className="sr-only">Shots to kill </span>
                                                    {formatShots(shotsToKill)}
                                                </span>
                                                <span className="font-mono text-ink-300 tabular">
                                                    <span className="sr-only">Time to kill </span>
                                                    {formatSeconds(ttk)}
                                                </span>
                                            </DialogClose>
                                        </li>
                                    );
                                })}
                            </ul>
                        </section>
                    ))}
                </div>
            </DialogContent>
        </Dialog>
    );
}
