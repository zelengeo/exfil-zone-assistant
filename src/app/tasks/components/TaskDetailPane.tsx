'use client';

import React, { Suspense, useCallback, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { toast } from 'sonner';
import {
    ArrowRight, Award, Check, CheckCircle2, DollarSign, ExternalLink, Lock, LockOpen, MapPin, Play, Share2, TrendingUp, Undo2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatOfferPrice } from '@/lib/trade';
import ItemChip from '@/components/items/ItemChip';
import VendorTag from '@/components/trade/VendorTag';
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
    AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button, buttonVariants } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { loadedTasks, tasksRequiring } from '@/services/TaskService';
import { communityCreatorMap } from '@/data/community';
import { useFetchItems } from '@/hooks/useFetchItems';
import type { Item } from '@/types/items';
import type { Task, TaskProgress, TaskReward } from '@/types/tasks';
import type { UseTaskProgress } from '../hooks/useTaskProgress';
import { locate } from '../utils/chain';
import { offersForTask } from '../utils/offers';
import {
    canComplete, dependentProgress, gatesFor, isDone, missingPrerequisites, nextUpIn, objectiveTicks, reputationFor,
    standingFor, stateOf, trustMilestones,
} from '../utils/progress';
import { type ChainOwner, ownerFace, ownerOf } from '../utils/vendors';
import { getTaskTypeIcon, getYouTubeUrl, quickHighlight, RenderTipsContent } from '../utils/taskText';

/**
 * Everything one task asks of you, and everything it pays.
 *
 * Two columns, split by who the information is for: what you have to do on the left — objectives,
 * what unlocked this, tips — and what you get on the right. The two blocks the artboards have no
 * slot for live here too: the kit handed over before the job ("provided upfront", 34 tasks carry
 * it) and the level and loyalty gates, which no screen in the app has ever shown.
 *
 * Objective ticks are real controls, not indicators. The rule that a locked task cannot be recorded
 * lives in `progress.ts`, so this component only has to disable the affordance, not enforce it.
 */

export interface TaskDetailPaneProps {
    task: Task;
    progress: TaskProgress;
    /** False until storage has been read; controls are inert rather than wrong until it is. */
    hydrated: boolean;
    onToggleObjective: (task: Task, index: number) => void;
    onSetDone: (task: Task, done: boolean) => void;
    onCompletePrerequisites: (task: Task) => void;
    undoBatch?: UseTaskProgress['undoBatch'];
    /**
     * Move the selection within the chain column. Absent on the standalone task page, where the
     * same rows are links to another route instead.
     */
    onSelectTask?: (taskId: string) => void;
    variant?: 'pane' | 'page';
}

type ChipTone = 'ember' | 'good' | 'neutral' | 'info' | 'warn' | 'muted';

const CHIP_TONES: Record<ChipTone, string> = {
    ember: 'text-ember-soft border-ember-edge bg-steel-750',
    good: 'text-good border-good/40 bg-steel-750',
    neutral: 'text-ink-400 border-line-600',
    info: 'text-info border-line-700',
    warn: 'text-warn border-line-600',
    muted: 'text-ink-700 border-line-800',
};

function Chip({ tone, children }: { tone: ChipTone; children: React.ReactNode }) {
    return (
        <span className={cn(
            'inline-flex items-center gap-1 border px-1.5 py-1 font-mono text-[9px] tracking-micro uppercase leading-none',
            CHIP_TONES[tone],
        )}>
            {children}
        </span>
    );
}

function TrustChip({ task, progress }: { task: Task; progress: TaskProgress }) {
    const owner = ownerOf(task);
    if (!ownerFace(owner).hasReputation) return null;
    const state = stateOf(task, progress);
    const milestone = trustMilestones(owner, progress).get(task.id);

    // An open task can be finished before a parallel branch the chain estimate counted.
    if (state === 'open') {
        const { level, levelProgress } = standingFor(owner, progress);
        if (!levelProgress) return null;
        const shortfall = levelProgress.required - levelProgress.earned - reputationFor(task, owner);
        if (shortfall <= 0) return <Chip tone="info"><Award size={10} />Reaches trust {level + 1}</Chip>;
        if (!milestone) return null;
        return <Chip tone="warn">Trust {level + 1} · {shortfall} reputation short after task</Chip>;
    }

    if (!milestone) return null;
    return (
        <Chip tone={state === 'completed' ? 'good' : 'info'}>
            <Award size={10} />Trust {milestone}{state === 'completed' && ' · Reached'}
        </Chip>
    );
}

function ProgressConfirmation({ title, children, action, onConfirm, onCloseAutoFocus }: {
    title: string;
    children: React.ReactNode;
    action: string;
    onConfirm: () => void;
    onCloseAutoFocus: React.ComponentProps<typeof AlertDialogContent>['onCloseAutoFocus'];
}) {
    return (
        <AlertDialogContent
            className="max-h-[90dvh] overflow-y-auto rounded-none border-line-600 bg-steel-850 p-5 shadow-none sm:max-w-md"
            onCloseAutoFocus={onCloseAutoFocus}
        >
            <AlertDialogHeader className="text-left">
                <AlertDialogTitle className="font-display text-2xl font-bold text-ink-hi">{title}</AlertDialogTitle>
                <AlertDialogDescription className="text-ink-300">{children}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
                <AlertDialogCancel className={cn(buttonVariants({ variant: 'quiet' }), 'h-11')}>
                    Cancel
                </AlertDialogCancel>
                <AlertDialogAction
                    className={cn(buttonVariants({ variant: 'ember' }), 'h-11 font-semibold')}
                    onClick={onConfirm}
                >
                    {action}
                </AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
    );
}

interface UnlockTaskButtonProps {
    task: Task;
    missing: Task[];
    disabled: boolean;
    onConfirm: (task: Task) => void;
    completeButton: React.RefObject<HTMLButtonElement | null>;
}

function UnlockTaskButton({ task, missing, disabled, onConfirm, completeButton }: UnlockTaskButtonProps) {
    const count = missing.length;
    const vendors = new Set(missing.map(ownerOf)).size;
    const prerequisites = `${count} prerequisite${count === 1 ? '' : 's'}`;

    return (
        <AlertDialog>
            <Tooltip>
                <TooltipTrigger asChild>
                    <AlertDialogTrigger asChild>
                        <Button
                            variant="ember"
                            size="icon"
                            className="size-11"
                            disabled={disabled}
                            aria-label={`Unlock task by completing ${prerequisites}`}
                        >
                            <LockOpen className="size-4" aria-hidden="true" />
                        </Button>
                    </AlertDialogTrigger>
                </TooltipTrigger>
                <TooltipContent>Mark {prerequisites} complete to unlock this task.</TooltipContent>
            </Tooltip>
            <ProgressConfirmation
                title={`Unlock ${task.name}?`}
                action={`Complete ${prerequisites}`}
                onConfirm={() => onConfirm(task)}
                onCloseAutoFocus={(event) => {
                    // Confirming replaces Unlock with Undo. Cancel returns to the original trigger.
                    const button = completeButton.current;
                    if (button && !button.disabled) {
                        event.preventDefault();
                        button.focus();
                    }
                }}
            >
                This will mark <strong>{prerequisites}</strong>
                {vendors > 1 && ` across ${vendors} vendors`} as complete. The selected task will stay open.
            </ProgressConfirmation>
        </AlertDialog>
    );
}

function Section({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
    return (
        <div className={className}>
            <span className="eyebrow">{label}</span>
            <div className="mt-2.5">{children}</div>
        </div>
    );
}

/* --------------------------------------------------------------------------
 * Rewards
 * ----------------------------------------------------------------------- */

interface RewardView {
    icon: React.ReactNode;
    value: string;
    valueClass: string;
    label: string;
    href?: string;
}

function monogram(text: string) {
    return <span className="font-mono text-[9px] font-bold tracking-wider text-ink-600">{text}</span>;
}

function rewardView(reward: TaskReward, getItemById?: (id: string) => Item | undefined): RewardView {
    switch (reward.type) {
        case 'money':
            return {
                icon: <DollarSign size={14} className="text-warn" />,
                value: `$${reward.quantity.toLocaleString()}`,
                valueClass: 'text-warn',
                label: 'Cash',
            };
        case 'experience':
            return {
                icon: monogram('XP'),
                value: reward.quantity.toLocaleString(),
                valueClass: 'text-ink-200',
                label: 'Experience',
            };
        case 'reputation': {
            const face = ownerFace((reward.corpId ?? '') as ChainOwner);
            return {
                icon: face.icon
                    ? <Image src={face.icon} alt="" width={20} height={20} unoptimized className="w-5 h-5 object-contain" />
                    : monogram(face.short.slice(0, 3)),
                value: `+${reward.quantity}`,
                valueClass: 'text-info-pale',
                label: `${face.org} reputation`,
            };
        }
        default: {
            const item = reward.item_id && getItemById ? getItemById(reward.item_id) : undefined;
            const icon = item?.images?.icon;
            return {
                icon: icon
                    ? <Image src={icon} alt="" width={26} height={26} unoptimized className="w-[26px] h-[26px] object-contain" />
                    : monogram((reward.item_name ?? '?').slice(0, 2).toUpperCase()),
                value: `×${reward.quantity}`,
                valueClass: 'text-ink-200',
                label: item?.name ?? reward.item_name ?? 'Unknown item',
                // Gunsmith-only parts have valid reward ids but no item detail page.
                href: item ? `/items/${item.id}` : undefined,
            };
        }
    }
}

function RewardTile({ reward, getItemById }: { reward: TaskReward; getItemById?: (id: string) => Item | undefined }) {
    const view = rewardView(reward, getItemById);

    const body = (
        <>
            <span className="w-[30px] h-[30px] flex-none bg-steel-600 border border-line-600 flex items-center justify-center">
                {view.icon}
            </span>
            <span className="min-w-0 flex-1">
                <span className={cn('block font-mono text-[11px] font-semibold tabular leading-none', view.valueClass)}>
                    {view.value}
                </span>
                <span className="block text-[10px] text-ink-700 mt-1 truncate">{view.label}</span>
            </span>
        </>
    );

    const shell = 'flex items-center gap-2 bg-steel-850 border border-line-900 px-2 py-1.5';

    return view.href
        ? <Link href={view.href} className={cn(shell, 'hover:border-line-600 transition-colors')}>{body}</Link>
        : <div className={shell}>{body}</div>;
}

function RewardGrid({ rewards, getItemById }: { rewards: TaskReward[]; getItemById?: (id: string) => Item | undefined }) {
    return (
        <div className="grid grid-cols-1 min-[520px]:grid-cols-2 gap-1.5">
            {rewards.map((reward, index) => (
                <RewardTile key={`${reward.type}-${reward.item_id ?? reward.corpId ?? index}`} reward={reward} getItemById={getItemById} />
            ))}
        </div>
    );
}

/** `useFetchItems` throws a promise until the catalogue lands, so this only renders under Suspense. */
function ResolvedRewards({ rewards }: { rewards: TaskReward[] }) {
    const { getItemById } = useFetchItems();
    return <RewardGrid rewards={rewards} getItemById={getItemById} />;
}

/**
 * Only item rewards need the catalogue — cash, XP and reputation are in the task record. The
 * fallback is the same grid with the names the task itself carries, so waiting for the fetch shifts
 * nothing on the page; the icons and the canonical names fill in behind it.
 */
function Rewards({ rewards }: { rewards: TaskReward[] }) {
    return (
        <Suspense fallback={<RewardGrid rewards={rewards} />}>
            <ResolvedRewards rewards={rewards} />
        </Suspense>
    );
}

/* --------------------------------------------------------------------------
 * Related tasks
 * ----------------------------------------------------------------------- */

function ShopOffers({ taskId }: { taskId: string }) {
    const { items } = useFetchItems();
    const matches = useMemo(() => offersForTask(items, taskId), [items, taskId]);
    if (!matches.length) return null;

    return (
        <Section label="Shop offers unlocked">
            <div className="flex flex-col gap-1.5">
                {matches.map(({ item, offer }) => (
                    <ItemChip
                        key={`${item.id}-${offer.goodsId}`}
                        item={item}
                        className="min-h-11 border border-line-900 bg-steel-850 px-2 py-1.5 hover:border-line-600"
                        sub={(
                            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <VendorTag vendor={offer.vendor} offer={offer} interactive={false} />
                                <span className="font-mono tabular text-warn">
                                    {offer.exchange?.length ? 'Barter' : formatOfferPrice(offer)}
                                </span>
                            </span>
                        )}
                    />
                ))}
            </div>
        </Section>
    );
}

function RelatedTask({
    taskId, progress, onSelectTask, trailing,
}: {
    taskId: string;
    progress: TaskProgress;
    onSelectTask?: (taskId: string) => void;
    trailing?: React.ReactNode;
}) {
    const task = loadedTasks()[taskId];
    if (!task) return null;

    const done = isDone(progress, taskId);
    const found = locate(taskId);
    const owner = ownerOf(task);

    const body = (
        <>
            {done
                ? <CheckCircle2 size={13} className="text-good flex-none" />
                : <Lock size={13} className="text-ink-700 flex-none" />}
            {found && <span className="font-mono text-[10px] tabular text-ink-700 flex-none">{String(found.node.index + 1).padStart(2, '0')}</span>}
            <span className="flex-1 min-w-0 truncate text-[12px] text-ink-400">{task.name}</span>
            {trailing ?? <span className="micro-label flex-none">{ownerFace(owner).short}</span>}
        </>
    );

    const shell = 'w-full flex items-center justify-start gap-2 bg-steel-850 border border-line-900 px-2.5 py-2 text-left hover:border-line-600 transition-colors';

    return onSelectTask
        ? <button type="button" onClick={() => onSelectTask(taskId)} className={shell}>{body}</button>
        : <Link href={`/tasks/${taskId}`} className={shell}>{body}</Link>;
}

/* --------------------------------------------------------------------------
 * The pane
 * ----------------------------------------------------------------------- */

export default function TaskDetailPane({
    task, progress, hydrated, onToggleObjective, onSetDone, onCompletePrerequisites, undoBatch,
    onSelectTask, variant = 'pane',
}: TaskDetailPaneProps) {
    const Heading = variant === 'page' ? 'h1' : 'h2';
    const owner = ownerOf(task);
    const face = ownerFace(owner);
    const state = stateOf(task, progress);
    const missing = state === 'locked' ? missingPrerequisites(task, progress) : [];
    const completeButton = useRef<HTMLButtonElement>(null);
    const found = locate(task.id);
    const nextId = found ? nextUpIn(found.chain, progress) : null;
    const isNext = face.hasChain && nextId === task.id;
    const ticks = objectiveTicks(task, progress);
    const gates = gatesFor(task);
    const editable = hydrated && canComplete(task, progress);
    const unlocks = tasksRequiring(task.id);
    const [pending, setPending] = useState<{
        trigger: HTMLButtonElement;
        index?: number;
        count: number;
        vendors: number;
    } | null>(null);

    function applyEdit(index?: number) {
        if (index === undefined) onSetDone(task, state !== 'completed');
        else onToggleObjective(task, index);
    }

    function requestEdit(trigger: HTMLButtonElement, index?: number) {
        const affected = state === 'completed' ? dependentProgress(task, progress) : [];
        if (!affected.length) return applyEdit(index);
        const vendors = new Set(affected.map(ownerOf)).size;
        setPending({ trigger, index, count: affected.length, vendors });
    }

    const share = useCallback(() => {
        const url = window.location.href;
        if (!navigator.clipboard) {
            toast.error('Copying is not available in this browser');
            return;
        }
        navigator.clipboard.writeText(url).then(
            () => toast.success('Link copied'),
            () => toast.error('Could not copy the link'),
        );
    }, []);

    const position = face.hasChain && found
        ? `task ${found.node.index + 1} of ${found.chain.nodes.length}`
        : 'daily contract';

    return (
        // The page variant is the same panel; it just does not scroll inside a fixed-height column.
        <article className="bg-steel-800 border border-line-800 flex flex-col min-h-0">
            <div className="flex-none flex items-center justify-between gap-3 bg-steel-900 border-b border-line-900 px-4 py-2.5">
                <span className="micro-label truncate">
                    {face.org}{face.merchant && ` / ${face.merchant}`} — {position}
                </span>
                <Button variant="quiet" size="micro" onClick={share} className="flex-none">
                    <Share2 />
                    Share
                </Button>
            </div>

            <div className={cn('px-4 pt-4 shell:px-5 shell:pt-5', variant === 'pane' && 'flex-1 min-h-0 overflow-y-auto')}>
                <div className="flex flex-wrap items-center gap-1.5">
                    {state === 'completed' && <Chip tone="good"><Check size={10} />Done</Chip>}
                    {state === 'locked' && <Chip tone="muted"><Lock size={10} />Locked</Chip>}
                    {state === 'open' && <Chip tone={isNext ? 'ember' : 'neutral'}>{isNext ? 'Next up' : 'Open'}</Chip>}
                    <TrustChip task={task} progress={progress} />

                    {task.map.map((map) => (
                        <Chip key={map} tone="neutral"><MapPin size={10} />{map}</Chip>
                    ))}
                    {task.type.map((type) => (
                        <Chip key={type} tone="info">{getTaskTypeIcon(type, 10)}{type}</Chip>
                    ))}

                    {/* Shown, never enforced: the app cannot see a player's level or loyalty. */}
                    {gates.playerLevel !== null && (
                        <Chip tone="warn"><TrendingUp size={10} />Level {gates.playerLevel}</Chip>
                    )}
                    {gates.trust !== null && (
                        <Chip tone="warn"><Award size={10} />Requires {ownerFace(gates.trust.owner).short} trust {gates.trust.level}</Chip>
                    )}
                </div>

                <Heading className="mt-3.5 font-display text-2xl shell:text-3xl font-extrabold uppercase tracking-tight text-ink-hi leading-none">
                    {task.name}
                </Heading>

                {task.description && (
                    <p className="mt-3 text-[12.5px] leading-relaxed text-ink-400 max-w-[70ch]">
                        {quickHighlight(task.description)}
                    </p>
                )}

                <div className={cn(
                    'grid grid-cols-1 gap-5 shell:gap-6 mt-5',
                    variant === 'page' ? 'shell:grid-cols-2' : 'xl:grid-cols-2',
                )}>
                    <div className="min-w-0 flex flex-col gap-5">
                        {task.objectives.length > 0 && (
                            <Section label={`Objectives · ${ticks.filter(Boolean).length}/${task.objectives.length}`}>
                                <ul className="flex flex-col gap-2">
                                    {task.objectives.map((objective, index) => (
                                        <li key={index}>
                                            <button
                                                type="button"
                                                disabled={!editable}
                                                onClick={(event) => requestEdit(event.currentTarget, index)}
                                                aria-pressed={ticks[index]}
                                                className="w-full flex items-center justify-start gap-2.5 text-left group disabled:cursor-default"
                                            >
                                                <span className={cn(
                                                    'w-[17px] h-[17px] flex-none border flex items-center justify-center transition-colors',
                                                    ticks[index] ? 'bg-good border-good' : 'border-ink-800',
                                                    editable && !ticks[index] && 'group-hover:border-ink-500',
                                                )}>
                                                    {ticks[index] && <Check size={12} className="text-steel-950" />}
                                                </span>
                                                <span className={cn(
                                                    'text-[12.5px] leading-snug',
                                                    ticks[index] ? 'text-ink-600 line-through decoration-line-500' : 'text-ink-300',
                                                )}>
                                                    {objective}
                                                    {(task.objectiveTotals?.[index] ?? 1) > 1 && (
                                                        <span className="ml-1.5 font-mono tabular whitespace-nowrap">
                                                            ×{task.objectiveTotals?.[index]}
                                                        </span>
                                                    )}
                                                </span>
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            </Section>
                        )}

                        {task.requiredTasks.length > 0 && (
                            <Section label="Unlocked by">
                                <div className="flex flex-col gap-1.5">
                                    {task.requiredTasks.map((id) => (
                                        <RelatedTask key={id} taskId={id} progress={progress} onSelectTask={onSelectTask} />
                                    ))}
                                </div>
                            </Section>
                        )}

                        {task.tips && (
                            <Section label="Tips">
                                <div className="border-l-2 border-info bg-steel-850 px-3 py-2.5 text-[12px] leading-relaxed text-ink-400">
                                    <RenderTipsContent content={task.tips} />
                                </div>
                            </Section>
                        )}
                    </div>

                    <div className="min-w-0 flex flex-col gap-5">
                        {task.preReward.length > 0 && (
                            <Section label="Provided upfront">
                                <Rewards rewards={task.preReward} />
                            </Section>
                        )}

                        {task.reward.length > 0 && (
                            <Section label="Rewards">
                                <Rewards rewards={task.reward} />
                            </Section>
                        )}

                        <Suspense fallback={null}>
                            <ShopOffers taskId={task.id} />
                        </Suspense>

                        {task.videoGuides.length > 0 && (
                            <Section label="Video guides">
                                <div className="flex flex-col gap-1.5">
                                    {task.videoGuides.map(({ author, ytId, startTs }, index) => {
                                        const creator = author in communityCreatorMap
                                            ? communityCreatorMap[author as keyof typeof communityCreatorMap]
                                            : null;
                                        return (
                                            <Link
                                                key={`${author}-${ytId}-${index}`}
                                                href={getYouTubeUrl(ytId, startTs)}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="flex items-center gap-2.5 bg-steel-850 border border-line-900 px-2.5 py-2 hover:border-line-600 transition-colors"
                                            >
                                                <span className="w-5 h-5 flex-none bg-steel-600 border border-line-600 flex items-center justify-center overflow-hidden">
                                                    {creator
                                                        ? <Image src={creator.logo} alt="" width={20} height={20} unoptimized className="w-full h-full object-cover" />
                                                        : <Play size={10} className="text-ink-600" />}
                                                </span>
                                                <span className="flex-1 min-w-0 truncate text-[12px] text-ink-300">
                                                    <span className="font-semibold">{creator?.name ?? author}</span>
                                                    <span className="text-ink-700"> — walkthrough</span>
                                                </span>
                                                <ExternalLink size={12} className="text-ink-700 flex-none" />
                                            </Link>
                                        );
                                    })}
                                </div>
                            </Section>
                        )}
                    </div>
                </div>
            </div>

            {/*
              * On a phone the panel is as tall as its content and the page scrolls, so the action
              * is pinned to the foot of the screen rather than to the end of the briefing — clearing
              * the bottom bar, which is fixed over it. On the desktop the column already ends here.
              */}
            <div className="sticky bottom-bottomnav z-10 shell:static flex-none flex flex-wrap items-center justify-end gap-2 bg-steel-800 border-t border-line-900 mt-4 px-4 py-3 shell:px-5">
                {/* What this leads to is worth a line on a desktop and a wrapped third row on a
                    phone, where the chain underneath already says it. */}
                {unlocks.length > 0 && (
                    <span className="hidden xl:flex flex-1 items-center gap-2 min-w-0">
                        <span className="micro-label flex-none">Unlocks</span>
                        <ArrowRight size={11} className="text-ink-700 flex-none" />
                        <span className="text-[12px] text-ink-500 truncate">
                            {unlocks[0].name}
                            {unlocks.length > 1 && <span className="text-ink-700"> +{unlocks.length - 1} more</span>}
                        </span>
                    </span>
                )}

                {state === 'locked' ? (
                    missing?.length ? (
                        <UnlockTaskButton
                            task={task}
                            missing={missing}
                            disabled={!hydrated}
                            onConfirm={onCompletePrerequisites}
                            completeButton={completeButton}
                        />
                    ) : <span className="text-sm text-bad">Could not load all prerequisites.</span>
                ) : undoBatch?.taskId === task.id ? (
                    <Button variant="quiet" size="micro" className="h-11 tracking-wide" onClick={undoBatch.restore}>
                        <Undo2 />{undoBatch.kind === 'unlock' ? 'Undo catch-up' : 'Undo reset'}
                    </Button>
                ) : (
                    <span className="micro-label">{ticks.filter(Boolean).length}/{task.objectives.length} objectives</span>
                )}
                <Button
                    ref={completeButton}
                    variant={state === 'locked' ? 'quiet' : 'ember'}
                    size="micro"
                    className="h-11 px-3 text-[10px] font-semibold tracking-wide"
                    disabled={!editable}
                    onClick={(event) => requestEdit(event.currentTarget)}
                >
                    {state === 'locked' ? <Lock /> : <Check />}
                    {state === 'completed' ? 'Mark incomplete' : 'Mark complete'}
                </Button>
            </div>
            {pending && (
                <AlertDialog open onOpenChange={(open) => { if (!open) setPending(null); }}>
                    <ProgressConfirmation
                        title={`Mark ${task.name} incomplete?`}
                        action="Mark incomplete"
                        onConfirm={() => applyEdit(pending.index)}
                        onCloseAutoFocus={(event) => {
                            event.preventDefault();
                            pending.trigger.focus();
                        }}
                    >
                        This will also lock <strong>{pending.count} dependent {pending.count === 1 ? 'task' : 'tasks'}</strong>
                        {pending.vendors > 1 && ` across ${pending.vendors} vendors`} and clear all progress on
                        {pending.count === 1 ? ' it' : ' them'}, including checked objectives.
                    </ProgressConfirmation>
                </AlertDialog>
            )}
        </article>
    );
}
