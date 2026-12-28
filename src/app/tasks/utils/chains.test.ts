/**
 * The chain layout and progress rules, exercised against the real 227 tasks rather than fixtures.
 *
 * The data is the point: a fixture would prove the functions self-consistent while saying nothing
 * about the database they actually run on, and every bug these rules have had so far came from real
 * shapes — a vendor whose chain interleaves with another's, a fan wide enough to strand the spine.
 */
import { describe, expect, it } from 'vitest';
import { fetchTasks, loadedTasks } from '@/services/TaskService';
import {
    ELBOW_RISE, LOCKED_TAIL, MAX_LANE, NODE_GAP, ROW_H, ROW_H_COMPACT,
    buildChains, laneX, locate, rowTextX, visibleRows,
} from '@/app/tasks/utils/chain';
import {
    EMPTY_PROGRESS, completePrerequisites, countsFor, dependentProgress, gatesFor, missingPrerequisites, nextUpIn,
    objectiveTicks, setDone, standingFor, stateOf, toggleObjective, trustMilestones,
} from '@/app/tasks/utils/progress';
import { externalPrereqsOf, ownerOf, populatedOwners, tasksForOwner } from '@/app/tasks/utils/vendors';
import type { TaskProgress } from '@/types/tasks';

// The chain layout reads the database synchronously, so it has to be in memory before the module
// scope below touches it. Vitest runs these files as ESM, so a top-level await is the whole setup.
await fetchTasks();

const tasksData = loadedTasks();
const owners = populatedOwners();
const allTasks = Object.values(tasksData);
const lockedAt = (progress: TaskProgress) => (taskId: string) =>
    stateOf(tasksData[taskId], progress) === 'locked';

// The `gameId` fallback is for a reward the publisher could not resolve to a published item. It
// is currently unused: the last 45 holdouts all pointed at containers and paints, and both became
// real item files on 2026-09-08. So this asserts the shape of the fallback without requiring the
// database to still contain one - a publish that resolves everything is the goal, not a failure.
it('preserves named non-catalogue rewards without inventing item-page ids', () => {
    const rewards = allTasks.flatMap(task => [...task.reward, ...task.preReward]);
    const nonCatalogueRewards = rewards.filter(reward => reward.gameId);
    for (const reward of nonCatalogueRewards) {
        expect(reward.item_name?.trim()).toBeTruthy();
        expect(reward.item_id).toBeUndefined();
    }
    expect(rewards.some(reward => reward.item_id?.startsWith('gds.'))).toBe(false);
});

describe('every task is laid out exactly once', () => {
    it('covers the database with no repeats', () => {
        const placed = owners.flatMap((owner) =>
            buildChains(owner).chains.flatMap((chain) => chain.nodes.map((node) => node.taskId)));

        expect(new Set(placed).size).toBe(placed.length);
        expect(placed).toHaveLength(allTasks.length);
    });
});

describe.each(owners)('%s', (owner) => {
    const { chains, total } = buildChains(owner);
    const nodes = chains.flatMap((chain) => chain.nodes);

    it('lays out one node per task, inside the lane cap', () => {
        expect(nodes).toHaveLength(total);
        expect(Math.max(...nodes.map((node) => node.lane))).toBeLessThanOrEqual(MAX_LANE);
        expect(nodes.every((node) => node.lane >= 0)).toBe(true);
    });

    it('runs every edge downwards, so a prerequisite sits above its dependant', () => {
        for (const chain of chains) {
            for (const edge of chain.edges) {
                expect(edge.fromIndex, `${edge.from}->${edge.to}`).toBeLessThan(edge.toIndex);
            }
        }
    });

    it('numbers each node by its position in the chain', () => {
        for (const chain of chains) {
            expect(chain.nodes.map((node) => node.index)).toEqual(chain.nodes.map((_, i) => i));
        }
    });

    it('opens every chain on something reachable from nothing', () => {
        for (const chain of chains) {
            const root = tasksData[chain.rootTaskId];
            if (stateOf(root, EMPTY_PROGRESS) !== 'locked') continue;
            // A locked root is only legitimate when another vendor holds the key.
            expect(externalPrereqsOf(root), `${owner}: root ${root.id}`).not.toHaveLength(0);
        }
    });

    it('steps a branch out one lane at a time', () => {
        for (const chain of chains) {
            for (const edge of chain.edges) {
                expect(edge.toLane, `${edge.from}->${edge.to}`).toBeLessThanOrEqual(edge.fromLane + 1);
            }
        }
    });

    it('keeps the spine as the main line', () => {
        // Handing lane 0 to whichever successor was drawn first once put 23 of the gunsmith's 25
        // rows on the branch, beside an empty spine.
        for (const chain of chains) {
            // S6 has enough parallel branches that they outnumber the main path.
            // The spine must still retain a complete longest path, not a majority of all nodes.
            const onSpine = chain.nodes.filter((node) => node.lane === 0).length;
            expect(onSpine).toBeGreaterThanOrEqual(Math.max(...chain.nodes.map(node => node.depth)) + 1);
        }
    });

    it('clears every row of its own marker', () => {
        for (const node of nodes) {
            expect(rowTextX(node.lane)).toBeGreaterThan(laneX(node.lane));
        }
    });

    it('loses no rows when the locked tail collapses', () => {
        for (const chain of chains) {
            const { shown, hidden } = visibleRows(chain.nodes, lockedAt(EMPTY_PROGRESS));
            expect(shown.length + hidden).toBe(chain.nodes.length);
            if (hidden > 0) expect(shown.length).toBeGreaterThanOrEqual(LOCKED_TAIL);
        }
    });

    it('never folds the selected task away', () => {
        for (const chain of chains) {
            const last = chain.nodes[chain.nodes.length - 1];
            const { shown } = visibleRows(chain.nodes, lockedAt(EMPTY_PROGRESS), last.taskId);
            expect(shown.map((node) => node.taskId)).toContain(last.taskId);
        }
    });

    it('folds nothing when nothing is locked', () => {
        // Stated as a predicate rather than by walking a chain to completion: several chains cannot
        // be finished from inside themselves, because a task partway down waits on another vendor.
        for (const chain of chains) {
            expect(visibleRows(chain.nodes, () => false).hidden).toBe(0);
        }
    });
});

describe('walking a vendor to a standstill', () => {
    /* Completing next-up in a loop must clear everything the vendor can reach alone. */
    const walk = () => {
        let progress: TaskProgress = EMPTY_PROGRESS;
        const chain = buildChains('ark').chains[0];
        for (let steps = 0; steps < 500; steps += 1) {
            const next = nextUpIn(chain, progress);
            if (!next) return progress;
            progress = setDone(progress, tasksData[next], true);
        }
        throw new Error('ark walk did not terminate');
    };

    it('traces everything still locked back to a cross-vendor gate', () => {
        // ARK stalls at ark_59, which needs Regiment's regiment_16 — the two vendors interleave — so
        // the block is transitive and the check has to walk the prerequisites, not the stuck task.
        const progress = walk();
        const gatedElsewhere = (id: string, seen = new Set<string>()): boolean => {
            if (seen.has(id)) return false;
            seen.add(id);
            if (externalPrereqsOf(tasksData[id]).length > 0) return true;
            return tasksData[id].requiredTasks.some((prereq) => gatedElsewhere(prereq, seen));
        };

        const stuck = tasksForOwner('ark').filter((task) => stateOf(task, progress) === 'locked');
        expect(stuck.filter((task) => !gatedElsewhere(task.id)).map((task) => task.id)).toEqual([]);
    });

    it('leaves ark with progress on the board', () => {
        expect(countsFor(tasksForOwner('ark'), walk()).completed).toBeGreaterThan(0);
    });
});

describe('catching up to a task', () => {
    it('follows shared prerequisites across vendors once, leaving the selected task open', () => {
        const target = tasksData.ark_63;
        const expected = ['ark_1', 'ark_62', 'ark_3', 'trupiks_2', 'trupiks_3', 'trupiks_28', 'trupiks_30'];
        const next = completePrerequisites(EMPTY_PROGRESS, target);
        expect(Object.keys(next.tasks)).toEqual(expected);
        expect(stateOf(target, next)).toBe('open');
        expect(completePrerequisites(next, target)).toBe(next);
        expect(EMPTY_PROGRESS.tasks).toEqual({});
    });

    it('leaves unrelated work alone and ticks every missing objective in dependency order', () => {
        const target = tasksData.ark_52;
        const start = completePrerequisites(EMPTY_PROGRESS, tasksData.ark_57);
        const partial = toggleObjective(start, tasksData.ark_57, 0);
        const before = setDone(partial, tasksData.daily_1, true);
        const missing = missingPrerequisites(target, before)!;
        let manual = before;
        for (const task of missing) {
            expect(stateOf(task, manual)).toBe('open');
            manual = setDone(manual, task, true);
        }
        const next = completePrerequisites(before, target);
        expect(next).toEqual(manual);
        expect(next.tasks.ark_57.objectives).toEqual([true, true, true, true]);
        expect(before.tasks.ark_57.done).toBe(false);
        expect(next.tasks.ark_60).toBeUndefined();
        expect(next.tasks.daily_1).toBe(before.tasks.daily_1);
        expect(stateOf(target, next)).toBe('open');
    });

    it('leaves progress untouched if a requirement is missing or cyclic', () => {
        const task = tasksData.ark_63;
        for (const id of ['unknown', task.id]) {
            const invalid = { ...task, requiredTasks: [...task.requiredTasks, id] };
            expect(completePrerequisites(EMPTY_PROGRESS, invalid)).toBe(EMPTY_PROGRESS);
        }
    });
});

describe('reopening a prerequisite', () => {
    const root = tasksData.ark_1;
    const end = tasksData.ark_67;
    const before = completePrerequisites({ tasks: {}, startingTrust: 2 }, end);

    it('clears only dependent branches across vendors, including a shared descendant once', () => {
        const affected = dependentProgress(root, before).map(task => task.id);
        expect(affected.sort()).toEqual([
            'ark_62', 'ark_3', 'trupiks_30', 'ark_63', 'ark_64', 'ark_65',
            'ntg_56', 'trupiks_29', 'ark_66',
        ].sort());
        const after = setDone(before, root, false);
        expect(Object.keys(after.tasks)).toEqual(['trupiks_2', 'trupiks_3', 'trupiks_28']);
        expect(after.startingTrust).toBe(2);
        expect(stateOf(root, after)).toBe('open');
        for (const id of affected) expect(stateOf(tasksData[id], after)).toBe('locked');
        expect(stateOf(end, before)).toBe('open');
        expect(completePrerequisites(after, end)).toEqual(before);
    });

    it('keeps the other ticks on the reopened task and clears partially checked dependents', () => {
        const parent = tasksData.ark_63;
        const child = tasksData.ark_64;
        const partial = toggleObjective(completePrerequisites(EMPTY_PROGRESS, child), child, 0);
        expect(dependentProgress(parent, partial)).toEqual([child]);
        const after = toggleObjective(partial, parent, 0);
        expect(objectiveTicks(parent, after)).toEqual([false, true]);
        expect(after.tasks[child.id]).toBeUndefined();
        expect(stateOf(child, after)).toBe('locked');
        expect(dependentProgress(parent, after)).toEqual([]);
        expect(stateOf(parent, partial)).toBe('completed');
    });

    it('traverses a gap in an older save without clearing unrelated progress', () => {
        const older = { tasks: { ...before.tasks } };
        delete older.tasks.ark_62;
        const after = setDone(older, root, false);
        expect(after.tasks.ark_66).toBeUndefined();
        expect(after.tasks.trupiks_28).toBe(before.tasks.trupiks_28);
    });
});

describe('trust milestones', () => {
    const boosted: TaskProgress = { tasks: {}, startingTrust: 2 };

    it('starts only tiered vendors at Trust 2 without crediting a task for it', () => {
        for (const owner of owners) {
            const tiered = owner !== 'trupiks' && owner !== 'daily';
            expect(standingFor(owner, boosted)).toMatchObject({
                level: tiered ? 2 : 1, reputation: 0, done: 0,
                levelProgress: tiered ? { earned: 0, required: 200 } : null,
            });
            expect([...trustMilestones(owner, boosted).values()]).toEqual(tiered ? [3, 4] : []);
        }
    });

    it('crosses Trust 3 on Tommy’s Ravager task and carries the extra 15 points into Trust 4', () => {
        const traitor = tasksData.ark_54;
        expect([...trustMilestones('ark', boosted)]).toEqual([['ark_54', 3], ['ark_41', 4]]);
        const before = completePrerequisites(boosted, traitor);
        expect(standingFor('ark', before).levelProgress).toEqual({ earned: 198, required: 200 });
        const after = setDone(before, traitor, true);
        expect(standingFor('ark', after)).toMatchObject({ level: 3, levelProgress: { earned: 15, required: 500 } });
        expect(trustMilestones('ark', after).get(traitor.id)).toBe(3);
        expect(standingFor('ark', { ...after, startingTrust: 1 }).level).toBe(2);
        expect(setDone(after, traitor, false)).toEqual(before);
    });

    it('credits whichever of Igor’s two branches actually brings reputation to 200', () => {
        const drink = tasksData.regiment_14;
        const grooming = tasksData.regiment_41;
        expect(trustMilestones('regiment', boosted).get(drink.id)).toBe(3);
        const required = completePrerequisites(boosted, drink);
        const drinkOnly = setDone(required, drink, true);
        expect(standingFor('regiment', drinkOnly)).toMatchObject({ level: 2, reputation: 183 });
        const ready = completePrerequisites(required, grooming);
        for (const [first, last] of [[drink, grooming], [grooming, drink]]) {
            const both = setDone(setDone(ready, first, true), last, true);
            expect(standingFor('regiment', both)).toMatchObject({ level: 3, reputation: 200 });
            expect(trustMilestones('regiment', both).get(last.id)).toBe(3);
        }
    });

    it('projects crossings in chain order and omits vendors without trust', () => {
        expect([...trustMilestones('ark', EMPTY_PROGRESS)]).toEqual([
            ['ark_67', 2], ['ark_52', 3], ['ark_48', 4],
        ]);
        expect(trustMilestones('daily', EMPTY_PROGRESS).size).toBe(0);
        expect(trustMilestones('trupiks', EMPTY_PROGRESS).size).toBe(0);
    });

    it('credits the task that actually crossed the threshold, including out-of-order branches', () => {
        const start = completePrerequisites(EMPTY_PROGRESS, tasksData.ark_52);
        const partial = toggleObjective(start, tasksData.ark_52, 0);
        const first = setDone(partial, tasksData.ark_60, true);
        const finished = setDone(first, tasksData.ark_52, true);
        expect(standingFor('ark', finished)).toMatchObject({ reputation: 300, level: 3 });
        expect(trustMilestones('ark', finished).get('ark_52')).toBe(3);

        const otherOrder = setDone(partial, tasksData.ark_52, true);
        expect(standingFor('ark', otherOrder).level).toBe(2);
        const last = setDone(otherOrder, tasksData.ark_60, true);
        expect(trustMilestones('ark', last).get('ark_60')).toBe(3);
        expect(trustMilestones('ark', last).has('ark_52')).toBe(false);
    });
});

describe('ticking objectives', () => {
    const sample = allTasks.find(
        (task) => task.objectives.length > 1 && stateOf(task, EMPTY_PROGRESS) === 'open',
    )!;

    it('completes a task once every objective is ticked', () => {
        let progress: TaskProgress = EMPTY_PROGRESS;
        sample.objectives.forEach((_, i) => { progress = toggleObjective(progress, sample, i); });
        expect(stateOf(sample, progress)).toBe('completed');
    });

    it('un-completes on un-ticking, keeping the other ticks', () => {
        let progress: TaskProgress = EMPTY_PROGRESS;
        sample.objectives.forEach((_, i) => { progress = toggleObjective(progress, sample, i); });
        progress = toggleObjective(progress, sample, 0);

        expect(stateOf(sample, progress)).not.toBe('completed');
        expect(objectiveTicks(sample, progress).filter(Boolean))
            .toHaveLength(sample.objectives.length - 1);
    });

    it('ticks every objective when the task is marked done, and leaves no record on undo', () => {
        let progress = setDone(EMPTY_PROGRESS, sample, true);
        expect(objectiveTicks(sample, progress).every(Boolean)).toBe(true);

        progress = setDone(progress, sample, false);
        expect(Object.keys(progress.tasks)).toHaveLength(0);
    });
});

describe('row geometry', () => {
    // The phone raises the row to 44px and the spine is arithmetic on that number rather than on a
    // constant, so both heights have to leave the connectors drawable.
    it.each([['desktop', ROW_H], ['compact', ROW_H_COMPACT]] as const)(
        'leaves %s connectors drawable',
        (_label, rowH) => {
            expect(NODE_GAP * 2).toBeLessThan(rowH);
            expect(ELBOW_RISE).toBeGreaterThan(NODE_GAP);
            expect(ELBOW_RISE).toBeLessThan(rowH - NODE_GAP);
        },
    );

    it('keeps the phone row a thumb target', () => {
        expect(ROW_H_COMPACT).toBeGreaterThanOrEqual(44);
        expect(ROW_H_COMPACT).toBeGreaterThan(ROW_H);
    });
});

describe('the database as a whole', () => {
    // Per-vendor walks stall on purpose, since the vendors interleave, so whether the campaign is
    // finishable can only be asked across all seven at once.
    it('points every prerequisite at a task that exists', () => {
        const dangling = allTasks.flatMap((task) =>
            task.requiredTasks.filter((id) => !tasksData[id]).map((id) => `${task.id}<-${id}`));
        expect(dangling).toEqual([]);
    });

    it('leaves every task reachable', () => {
        const reachable = new Set<string>();
        for (let moved = true; moved;) {
            moved = false;
            for (const task of allTasks) {
                if (reachable.has(task.id)) continue;
                if (task.requiredTasks.every((id) => reachable.has(id))) {
                    reachable.add(task.id);
                    moved = true;
                }
            }
        }
        expect(allTasks.filter((task) => !reachable.has(task.id)).map((task) => task.id)).toEqual([]);
    });

    it('never orders a prerequisite at or after its dependant', () => {
        // `order` is a tiebreak between rows at equal depth, so an inversion would sort a task above
        // something it depends on.
        const inversions = allTasks.flatMap((task) => task.requiredTasks.flatMap((id) => {
            const before = tasksData[id];
            const sameVendor = before && ownerOf(before) === ownerOf(task);
            return sameVendor && before.order >= task.order ? [`${id}>=${task.id}`] : [];
        }));
        expect(inversions).toEqual([]);
    });

    it('holds the published gate counts', () => {
        // A canary on the data rather than on the code: these move only when the database does.
        expect(allTasks.filter((task) => gatesFor(task).trust !== null)).toHaveLength(0);
        expect(allTasks.filter((task) => gatesFor(task).playerLevel !== null)).toHaveLength(217);
    });

    it('locates a known task in its chain', () => {
        expect(locate('gunsmith_2')).not.toBeNull();
    });
});
