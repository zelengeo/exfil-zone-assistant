'use client';

import { useCallback, useSyncExternalStore } from 'react';
import { trackAnalyticsEvent } from '@/lib/analytics';
import { StorageService } from '@/services/StorageService';
import type { StartingTrust, Task, TaskProgress } from '@/types/tasks';
import {
    EMPTY_PROGRESS, completePrerequisites as applyPrerequisites, isDone,
    setDone as applyDone, toggleObjective as applyObjective,
} from '../utils/progress';

/**
 * The player's progress — one store, read from `localStorage` once and written back as it changes.
 *
 * A module-level store rather than component state because the route reads progress in three places
 * at once: the vendor rail counts it, the chain column paints every row from it, and the detail pane
 * acts on it. Sharing one external store keeps them in step without threading a value and a setter
 * through the tree, and without a context whose every write re-renders the whole page.
 *
 * `useSyncExternalStore` is also what makes the hydration honest. The server has no storage, so it
 * renders `hydrated: false` and an empty record; the client's first snapshot reads storage and
 * re-renders. Callers use `hydrated` to tell "nothing done yet" from "not read yet" — the difference
 * between a legitimately empty chain and a flash of one.
 */

interface ProgressSnapshot {
    progress: TaskProgress;
    hydrated: boolean;
    undoBatch?: { taskId: string; kind: 'unlock' | 'reopen'; restore: () => void };
}

/** Referentially stable, so `useSyncExternalStore` does not see a new value on every render. */
const SERVER_SNAPSHOT: ProgressSnapshot = { progress: EMPTY_PROGRESS, hydrated: false };

let snapshot: ProgressSnapshot | null = null;
const listeners = new Set<() => void>();

function getSnapshot(): ProgressSnapshot {
    if (snapshot === null) {
        const progress = { ...StorageService.getTaskProgress(), startingTrust: StorageService.getStartingTrust() };
        snapshot = { progress, hydrated: true };
    }
    return snapshot;
}

function getServerSnapshot(): ProgressSnapshot {
    return SERVER_SNAPSHOT;
}

function subscribe(onChange: () => void): () => void {
    listeners.add(onChange);
    return () => { listeners.delete(onChange); };
}

function write(next: TaskProgress, undoBatch?: ProgressSnapshot['undoBatch']): boolean {
    snapshot = { progress: next, hydrated: true, undoBatch };
    let persisted = true;
    try {
        StorageService.setTaskProgress(next);
    } catch {
        persisted = false;
        // A full or disabled store must not take the route down with it: the session keeps working
        // from memory and the next write gets another go.
    }
    listeners.forEach((listener) => listener());
    return persisted;
}

/** Keep the exact task order and partial ticks until the next task edit, even if trust changes. */
function writeBatch(task: Task, next: TaskProgress, kind: 'unlock' | 'reopen'): void {
    const before = getSnapshot().progress.tasks;
    write(next, {
        taskId: task.id, kind,
        restore: () => {
            const live = getSnapshot().progress;
            if (live.tasks === next.tasks) write({ ...live, tasks: before });
        },
    });
}

/** Both completion controls use the same transition, read from the live shared store. */
function recordAction(task: Task, next: TaskProgress): void {
    const before = getSnapshot().progress;
    if (before === next) return;
    if (isDone(before, task.id) && !isDone(next, task.id)
        && Object.keys(before.tasks).some(id => id !== task.id && !next.tasks[id])) {
        writeBatch(task, next, 'reopen');
        return;
    }
    const completed = !isDone(before, task.id) && isDone(next, task.id);
    if (write(next) && completed) {
        // Published game ids distinguish research from Anna's standard gunsmith tasks.
        const kind = task.gameId.startsWith('task.daily.') ? 'daily'
            : task.gameId.startsWith('task.research.') ? 'research' : 'standard';
        trackAnalyticsEvent({name: 'task_completed', properties: {kind}});
    }
}

export interface UseTaskProgress extends ProgressSnapshot {
    setStartingTrust: (level: StartingTrust) => void;
    completePrerequisites: (task: Task) => void;
    setDone: (task: Task, done: boolean) => void;
    toggleObjective: (task: Task, index: number) => void;
    reset: () => void;
}

export function useTaskProgress(): UseTaskProgress {
    const current = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

    const setStartingTrust = useCallback((startingTrust: StartingTrust) => {
        const previous = getSnapshot();
        snapshot = { ...previous, progress: { ...previous.progress, startingTrust } };
        try {
            StorageService.setStartingTrust(startingTrust);
        } catch {
            // Keep the selection for this session when storage is full or disabled.
        }
        listeners.forEach((listener) => listener());
    }, []);

    const completePrerequisites = useCallback((task: Task) => {
        const before = getSnapshot().progress;
        const next = applyPrerequisites(before, task);
        if (next === before) return;
        writeBatch(task, next, 'unlock');
    }, []);

    const setDone = useCallback((task: Task, done: boolean) => {
        recordAction(task, applyDone(getSnapshot().progress, task, done));
    }, []);

    const toggleObjective = useCallback((task: Task, index: number) => {
        recordAction(task, applyObjective(getSnapshot().progress, task, index));
    }, []);

    const reset = useCallback(() => write({ ...getSnapshot().progress, tasks: {} }), []);

    return { ...current, setStartingTrust, completePrerequisites, setDone, toggleObjective, reset };
}
