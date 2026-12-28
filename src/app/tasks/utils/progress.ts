import { loadedTasks, tasksRequiring } from '@/services/TaskService';
import type { Task, TaskProgress, TaskRecord, TaskState } from '@/types/tasks';
import { buildChains, type Chain } from './chain';
import { type ChainOwner, ownerFace, tasksForOwner } from './vendors';

/**
 * What a player has done, and what that makes each task.
 *
 * Everything here is a pure function of a `TaskProgress` and the task database. Nothing reaches for
 * storage. Catch-up follows prerequisites and reopening follows their dependents.
 *
 * The write helpers return a new `TaskProgress` rather than mutating, because the value is React
 * state and is persisted by watching it change.
 */

export const EMPTY_PROGRESS: TaskProgress = { tasks: {} };

export function recordFor(progress: TaskProgress, taskId: string): TaskRecord | undefined {
    return progress.tasks[taskId];
}

export function isDone(progress: TaskProgress, taskId: string): boolean {
    return progress.tasks[taskId]?.done === true;
}

/**
 * One flag per objective, always the length of `task.objectives`.
 *
 * A completed task reads as fully ticked whatever the array holds, so marking a task done from the
 * chain row — where the objectives are not even on screen — does not leave the pane showing three
 * of four objectives against a completed task.
 */
export function objectiveTicks(task: Task, progress: TaskProgress): boolean[] {
    const record = progress.tasks[task.id];
    if (!record) return task.objectives.map(() => false);
    return task.objectives.map((_, index) => record.done || record.objectives[index] === true);
}

export function objectivesDone(task: Task, progress: TaskProgress): number {
    return objectiveTicks(task, progress).filter(Boolean).length;
}

/**
 * How a task reads right now.
 *
 * Prerequisites are checked across every owner, not just this one: 16 tasks are gated by another
 * vendor's work, and treating those as met would show a task as open that the game will not offer.
 *
 * `requiredPlayerLevel` and `requiredTrust` are deliberately not consulted. The app cannot see a
 * player's level or loyalty, so enforcing them would lock tasks on a guess; they are rendered as
 * gate chips instead — information, not a lock, the rule the rest of the app already follows.
 */
export function stateOf(task: Task, progress: TaskProgress): TaskState {
    if (isDone(progress, task.id)) return 'completed';

    const blocked = task.requiredTasks.some((id) => !isDone(progress, id));
    return blocked ? 'locked' : 'open';
}

export function countsFor(tasks: Task[], progress: TaskProgress): Record<TaskState, number> {
    const counts: Record<TaskState, number> = { completed: 0, open: 0, locked: 0 };
    for (const task of tasks) counts[stateOf(task, progress)] += 1;
    return counts;
}

/**
 * The task a chain is waiting on: its first open one in row order.
 *
 * A property of the chain rather than of a task, which is why it is not a `TaskState` — a task can
 * be open in two chains' worth of context and be "next up" in neither.
 */
export function nextUpIn(chain: Chain, progress: TaskProgress): string | null {
    for (const node of chain.nodes) {
        const task = loadedTasks()[node.taskId];
        if (task && stateOf(task, progress) === 'open') return node.taskId;
    }
    return null;
}

/* --------------------------------------------------------------------------
 * Writes
 *
 * Objectives and completion are kept consistent in one place, so no caller has to remember the
 * rule: finishing the last objective finishes the task, and un-finishing the task clears the ticks.
 * ----------------------------------------------------------------------- */

function putRecord(tasks: TaskProgress['tasks'], taskId: string, record: TaskRecord): void {
    // Task ids are non-numeric. JSON preserves their insertion order, so move a partial record to
    // the end when it finishes. Trust milestones follow completion, not the first objective tick.
    if (record.done && tasks[taskId]?.done === false) delete tasks[taskId];
    tasks[taskId] = record;
}

function withRecord(progress: TaskProgress, taskId: string, record: TaskRecord): TaskProgress {
    const tasks = { ...progress.tasks };
    putRecord(tasks, taskId, record);
    return { ...progress, tasks };
}

/** Walk through gaps in older saves and count shared descendants only once, across all vendors. */
export function dependentProgress(task: Task, progress: TaskProgress): Task[] {
    const visited = new Set([task.id]);
    const affected: Task[] = [];
    for (const id of visited) {
        for (const child of tasksRequiring(id)) {
            if (visited.has(child.id)) continue;
            visited.add(child.id);
            const record = recordFor(progress, child.id);
            if (record && (record.done || record.objectives.some(Boolean))) affected.push(child);
        }
    }
    return affected;
}

function reopen(progress: TaskProgress, task: Task, ticks: boolean[] = []): TaskProgress {
    const tasks = { ...progress.tasks };
    if (isDone(progress, task.id)) {
        for (const child of dependentProgress(task, progress)) delete tasks[child.id];
    }
    // Unticking one objective preserves the others on the task the player is editing.
    if (ticks.some(Boolean)) tasks[task.id] = { done: false, objectives: ticks };
    else delete tasks[task.id];
    return { ...progress, tasks };
}

/**
 * Whether the player can record work on this task yet.
 *
 * A locked task cannot be ticked. Recording one done while its prerequisites are not would leave
 * the chain describing something the game will not let you do, and every count downstream — the
 * vendor's standing, the campaign total, which task is next up — would be counting it.
 *
 * Reopening a completed task clears progress on every task that depends on it.
 */
export function canComplete(task: Task, progress: TaskProgress): boolean {
    return stateOf(task, progress) !== 'locked';
}

function completedRecord(task: Task): TaskRecord {
    return { done: true, objectives: task.objectives.map(() => true) };
}

export function setDone(progress: TaskProgress, task: Task, done: boolean): TaskProgress {
    if (!done) return reopen(progress, task);
    if (!canComplete(task, progress)) return progress;
    return withRecord(progress, task.id, completedRecord(task));
}

/** Walk through completed parents too, since older saves can contain gaps.
 * A missing edge or cycle invalidates the whole action. Never offer a partial unlock. */
export function missingPrerequisites(task: Task, progress: TaskProgress): Task[] | null {
    const database = loadedTasks();
    const visiting = new Set([task.id]);
    const visited = new Set<string>();
    const missing: Task[] = [];

    function visit(id: string): boolean {
        if (visited.has(id)) return true;
        const parent = database[id];
        if (!parent || visiting.has(id)) return false;
        visiting.add(id);
        if (!parent.requiredTasks.every(visit)) return false;
        visiting.delete(id);
        visited.add(id);
        if (!isDone(progress, id)) missing.push(parent);
        return true;
    }

    return task.requiredTasks.every(visit) ? missing : null;
}

export function completePrerequisites(progress: TaskProgress, task: Task): TaskProgress {
    const missing = missingPrerequisites(task, progress);
    if (!missing?.length) return progress;
    const tasks = { ...progress.tasks };
    for (const parent of missing) putRecord(tasks, parent.id, completedRecord(parent));
    return { ...progress, tasks };
}

export function toggleObjective(progress: TaskProgress, task: Task, index: number): TaskProgress {
    if (index < 0 || index >= task.objectives.length) return progress;
    if (!canComplete(task, progress)) return progress;

    const ticks = objectiveTicks(task, progress);
    ticks[index] = !ticks[index];

    if (!ticks.every(Boolean)) return reopen(progress, task, ticks);
    return withRecord(progress, task.id, { done: true, objectives: ticks });
}

/* --------------------------------------------------------------------------
 * Standing with a vendor
 * ----------------------------------------------------------------------- */

export interface Standing {
    owner: ChainOwner;
    done: number;
    total: number;
    /** Reputation earned so far, and the most this vendor's tasks can pay out. */
    reputation: number;
    reputationMax: number;
    /** Loyalty level, 1-4. Always 1 where the vendor publishes no tiers. */
    level: number;
    /** In-game points within the current tier. Absent at maximum trust or without tiers. */
    levelProgress: { earned: number; required: number } | null;
    hasReputation: boolean;
}

export function reputationFor(task: Task, owner: ChainOwner): number {
    return task.reward.reduce((sum, reward) =>
        reward.type === 'reputation' && reward.corpId === owner ? sum + reward.quantity : sum, 0);
}

/** Express cumulative vendor thresholds in points earned from tasks since the start of the wipe.
 * Starting at Trust 2 makes the first threshold zero and leaves the next two at 200 and 700. */
function trustThresholds(owner: ChainOwner, progress: TaskProgress): number[] {
    const { levelCap } = ownerFace(owner);
    if (progress.startingTrust !== 2 || !levelCap.length) return levelCap;
    return levelCap.map(cap => cap - levelCap[0]);
}

/** Replay recorded completions first, then estimate future crossings in unfiltered chain order. */
export function trustMilestones(owner: ChainOwner, progress: TaskProgress): Map<string, number> {
    const milestones = new Map<string, number>();
    const levelCap = trustThresholds(owner, progress);
    if (!levelCap.length) return milestones;

    const database = loadedTasks();
    let reputation = 0;
    let capIndex = levelCap.filter(cap => cap <= 0).length;
    function credit(task: Task) {
        reputation += reputationFor(task, owner);
        while (capIndex < levelCap.length && reputation >= levelCap[capIndex]) {
            milestones.set(task.id, capIndex + 2);
            capIndex++;
        }
    }

    for (const id of Object.keys(progress.tasks)) {
        const task = database[id];
        if (task?.corpId === owner && isDone(progress, id)) credit(task);
    }
    for (const chain of buildChains(owner).chains) {
        for (const { taskId } of chain.nodes) {
            if (!isDone(progress, taskId)) credit(database[taskId]);
        }
    }
    return milestones;
}

/**
 * Where a player stands with one owner.
 *
 * Reputation is summed from the owner's own tasks. Every reputation reward in the database credits
 * the corp that issued the task — all 227 checked — so there is no need to scan the whole database
 * for stray grants. Trupik's pays no reputation and publishes no tiers, which is a fact about the
 * vendor and not a gap: `hasReputation` is false and the rail prints no bar rather than "0/0".
 */
export function standingFor(owner: ChainOwner, progress: TaskProgress): Standing {
    const face = ownerFace(owner);
    const tasks = tasksForOwner(owner);

    let done = 0;
    let reputation = 0;
    let reputationMax = 0;

    for (const task of tasks) {
        const complete = isDone(progress, task.id);
        const points = reputationFor(task, owner);
        reputationMax += points;
        if (complete) {
            done += 1;
            reputation += points;
        }
    }

    const thresholds = trustThresholds(owner, progress);
    const level = thresholds.filter(cap => reputation >= cap).length + 1;
    const floor = thresholds[level - 2] ?? 0;
    const next = thresholds[level - 1];

    return {
        owner,
        done,
        total: tasks.length,
        reputation,
        reputationMax,
        level,
        levelProgress: next === undefined ? null : { earned: reputation - floor, required: next - floor },
        hasReputation: face.hasReputation && reputationMax > 0,
    };
}

/* --------------------------------------------------------------------------
 * Gates
 * ----------------------------------------------------------------------- */

export interface TaskGates {
    /** Character level the game asks for. Null where the task asks for none. */
    playerLevel: number | null;
    /** Loyalty the issuing vendor asks for, 1-4. Null where the task asks for none. */
    trust: { owner: ChainOwner; level: number } | null;
}

/**
 * What the game asks for beyond finished prerequisites.
 *
 * 18 tasks name a character level and 20 a loyalty level; the loyalty one has never been rendered
 * anywhere in the app. Both are shown and neither is enforced — see `stateOf`.
 */
export function gatesFor(task: Task): TaskGates {
    return {
        playerLevel: task.requiredPlayerLevel > 0 ? task.requiredPlayerLevel : null,
        trust: task.requiredTrust > 0 && task.corpId
            ? { owner: task.corpId as ChainOwner, level: task.requiredTrust }
            : null,
    };
}

export function hasGates(task: Task): boolean {
    const gates = gatesFor(task);
    return gates.playerLevel !== null || gates.trust !== null;
}
