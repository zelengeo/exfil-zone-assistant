'use client';

import { useState } from 'react';
import { ChevronDown, ChevronRight, Glasses, HardHat, Shield, ShieldOff, type LucideIcon } from 'lucide-react';

import type { Armor, BodyArmor, FaceShield, Helmet } from '@/types/items';
import { armorClassLabel } from '@/lib/protection/armorClassScale';
import { cn } from '@/lib/utils';
import Slider from '@/components/ui/slider';
import ItemIcon from '@/components/items/ItemIcon';
import type { Defender } from '../utils/target-model';
import { effectiveArmorClass } from '../utils/damage-calculations';
import ArmorPicker from './ArmorPicker';
import ClassLadder from './ClassLadder';
import PanelNote from './PanelNote';

export interface DefenderPanelProps {
    defender: Defender;
    onChange: (patch: Partial<Defender>) => void;
    vests: BodyArmor[];
    helmets: Helmet[];
    shields: FaceShield[];
    className?: string;
}

interface SlotProps<T extends Armor> {
    label: string;
    icon: LucideIcon;
    emptyLabel: string;
    unavailable?: string;
    item: T | null;
    items: T[];
    peers?: T[];
    condition: number;
    onSelect: (item: T | null) => void;
    onCondition?: (condition: number) => void;
}

function Slot<T extends Armor>({
    label, icon: Icon, emptyLabel, unavailable, item, items, peers, condition, onSelect, onCondition,
}: SlotProps<T>) {
    const percent = Math.round(condition * 100);
    // The LH250 face shield has a nominal class but no durability in the catalogue.
    const maxDurability = item?.stats.maxDurability;
    const rating = item && maxDurability ? effectiveArmorClass(
        item.stats.armorClass, condition, item.stats.antiPenetrationDurabilityScalarCurve,
    ) : item?.stats.armorClass ?? 0;

    return (
        <div>
            <ArmorPicker
                title={label}
                items={items}
                peers={peers}
                emptyLabel={emptyLabel}
                selectedId={item?.id ?? null}
                onSelect={onSelect}
            >
                <button
                    type="button"
                    disabled={!!unavailable}
                    className={cn(
                        'min-h-20 w-full justify-start gap-3 px-3 py-2.5 text-left transition-colors',
                        'focus-visible:-outline-offset-2',
                        unavailable ? 'cursor-not-allowed' : 'hover:bg-steel-750',
                    )}
                >
                    {item ? (
                        <ItemIcon item={item} key={item.id} size={56} className="min-w-16" />
                    ) : (
                        <span className="grid h-14 w-16 shrink-0 place-items-center border border-dashed border-line-700 bg-steel-850">
                            <Icon size={24} strokeWidth={1.5} className="text-ink-500" aria-hidden="true" />
                        </span>
                    )}
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className="eyebrow">{label}</span>
                        <span className={cn(
                            'leading-tight wrap-anywhere',
                            unavailable ? 'text-sm text-ink-400' : 'text-base font-semibold text-ink-100',
                        )}>
                            {item?.name ?? unavailable ?? emptyLabel}
                        </span>
                        {item && (
                            <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-400">
                                <span className="inline-flex items-center gap-1">
                                    {maxDurability ? 'Class' : 'Base class'}
                                    <span className="font-mono text-ink-200 tabular">{armorClassLabel(rating)}</span>
                                    <ClassLadder value={item.stats.armorClass} weakened={rating} showValue={false} size="sm" />
                                </span>
                                {maxDurability ? (
                                    <span className="font-mono tabular">
                                        <span className="sr-only">Durability </span>
                                        {Math.round(maxDurability * condition)}/{maxDurability}
                                    </span>
                                ) : 'No durability data'}
                            </span>
                        )}
                    </span>
                    {!unavailable && <ChevronRight className="shrink-0 text-ink-500" size={16} aria-hidden="true" />}
                </button>
            </ArmorPicker>
            {!!maxDurability && onCondition && (
                <div className="flex items-center gap-4 px-4 pb-1 text-xs text-ink-400">
                    <span>Durability</span>
                    <Slider
                        className="min-w-0 flex-1"
                        value={percent}
                        step={5}
                        onChange={(next) => onCondition(next / 100)}
                        label={`${label} durability`}
                        valueText={(next) => `${next} percent`}
                    />
                    <span className="w-9 text-right font-mono text-ink-200 tabular">{percent}%</span>
                </div>
            )}
        </div>
    );
}

export default function DefenderPanel({
    defender, onChange, vests, helmets, shields, className,
}: DefenderPanelProps) {
    const { vest, helmet, faceShield, vestCondition, helmetCondition } = defender;
    const [expanded, setExpanded] = useState(false);
    const summary = [
        vest && `${vest.name} (${Math.round(vestCondition * 100)}%)`,
        helmet && `${helmet.name} (${Math.round(helmetCondition * 100)}%)`,
        faceShield?.name,
    ].filter(Boolean).join(' · ') || 'No armour';
    const compatible = shields.filter((shield) => helmet?.stats.canAttach?.includes(shield.id));

    return (
        <section className={cn('divide-y divide-line-800 border border-line-800 bg-steel-800', className)}>
            <header className="flex min-h-12 items-center justify-between gap-2 ps-3 pe-3 sm:px-4">
                <h2 className="hidden font-display text-xl font-bold text-ink-100 uppercase sm:block">Target</h2>
                <button type="button" aria-expanded={expanded} aria-controls="target-gear"
                        className="min-h-12 min-w-0 flex-1 justify-start gap-3 py-2 text-left sm:hidden"
                        onClick={() => setExpanded(!expanded)}>
                    {expanded ? (
                        <span className="flex-1 font-display text-xl font-bold text-ink-100 uppercase">Target gear</span>
                    ) : (
                        <>
                            {vest || helmet
                                ? <ItemIcon item={vest ?? helmet} key={vest?.id ?? helmet?.id} size={44} className="min-w-16" />
                                : <ShieldOff size={20} className="w-16 shrink-0 text-ink-500" aria-hidden="true" />}
                            <span className="min-w-0 flex-1">
                                <span className="eyebrow block">Target gear</span>
                                <span className="mt-1 block text-sm font-medium text-ink-100">{summary}</span>
                            </span>
                        </>
                    )}
                    <ChevronDown size={16} aria-hidden="true" className={cn('shrink-0', expanded && 'rotate-180')} />
                </button>
                <PanelNote label="the target’s armour" className={cn('-me-2 size-11', !expanded && 'max-sm:hidden')}>
                    <p>
                        Wear reduces the armour class. The filled bars show the current class and
                        the outlines show how much protection the piece has lost.
                    </p>
                    <p>A face shield shares the helmet&rsquo;s durability percentage.</p>
                </PanelNote>
            </header>
            <div id="target-gear" className={cn('divide-y divide-line-800', !expanded && 'max-sm:hidden')}>
                <Slot
                    label="Body armour"
                    icon={Shield}
                    emptyLabel="No vest"
                    item={vest}
                    items={vests}
                    condition={vestCondition}
                    onSelect={(vest) => onChange({ vest, vestCondition: vest ? vestCondition : 1 })}
                    onCondition={(vestCondition) => onChange({ vestCondition })}
                />
                <Slot
                    label="Helmet"
                    icon={HardHat}
                    emptyLabel="No helmet"
                    item={helmet}
                    items={helmets}
                    condition={helmetCondition}
                    onSelect={(helmet) => onChange({ helmet, helmetCondition: helmet ? helmetCondition : 1 })}
                    onCondition={(helmetCondition) => onChange({ helmetCondition })}
                />
                {helmet && (
                    <Slot
                        label="Face shield"
                        icon={Glasses}
                        emptyLabel="No face shield"
                        unavailable={compatible.length ? undefined : 'No shield fits this helmet'}
                        item={faceShield}
                        items={compatible}
                        peers={shields}
                        condition={helmetCondition}
                        onSelect={(faceShield) => onChange({ faceShield })}
                    />
                )}
            </div>
        </section>
    );
}
