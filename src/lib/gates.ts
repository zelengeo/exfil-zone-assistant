import type { Task } from '@/types/tasks';
import type { BuyOffer, TaskGate } from '@/types/trade';

/**
 * What stands between a player and an offer.
 *
 * Player level, tasks and DLC are independent requirements. Vendor loyalty stays on the tag.
 *
 * A gate always carries the raw id the goods data names, so an unresolved one can still be printed
 * as an id. An id rendered in mono reads as an id, which is honest; a guessed name would not be.
 */

/**
 * As much of a task as a gate ever shows: a mark, a name, and somewhere to go.
 *
 * Deliberately not the whole `Task`. Naming a gate used to mean holding the task database in the
 * client, and these three fields are all `TaskChip` has ever read from it.
 */
export type GatedTask = Pick<Task, 'id' | 'name' | 'corpId'>;

export type Gate =
    | { kind: 'player'; id: string; level: number }
    | {
          kind: 'task';
          /** The in-game id the offer names, e.g. `task.marc.part2.01`. */
          id: string;
          /** The task, where the extraction resolved it. Null means print the id. */
          task: GatedTask | null;
      }
    | {
          kind: 'dlc';
          /** The in-game id the offer names, e.g. `dlc.s5.brokencontact`. */
          id: string;
          /** A readable name, where one is known. Null means print the id. */
          label: string | null;
      };

/* --------------------------------------------------------------------------
 * Tasks
 *
 * `requiresTasks` names a task by its in-game id and carries the wiki id, name and corp beside it,
 * resolved by the extraction at publish time. This file used to do that join itself, against the
 * whole task database — which meant every route that drew a gate shipped 431 KB of tasks to name
 * one. Reading what the offer already carries costs nothing and cannot go stale against a task
 * list this repo no longer holds.
 *
 * The join it replaced was dead for a season without anyone noticing, because an unresolved gate
 * still renders as a legible id. `scripts/validate-data.ts` is the alarm now, and it checks the
 * published files rather than a join.
 * ----------------------------------------------------------------------- */

function taskGate({ gameId, id, name, corpId }: TaskGate): Gate {
    return {
        kind: 'task',
        id: gameId,
        // All four or none: a half-resolved gate prints as an id rather than as a partial name.
        task: id && name && corpId !== undefined ? { id, name, corpId } : null,
    };
}

/* --------------------------------------------------------------------------
 * DLC
 *
 * Four ids across 14 offers, all of the form `dlc.<season>.<pack>`. Nothing else in the app
 * describes them, so the names below are transcribed from the ids themselves rather than taken
 * from anywhere authoritative — REPLACE THEM with the published store names when those are to
 * hand. An id with no entry prints as an id, the same as an unresolved task.
 * ----------------------------------------------------------------------- */

const DLC_NAMES: Record<string, string> = {
    'dlc.s5.brokencontact': 'Broken Contact',
    'dlc.s3.ak': 'AK',
    'dlc.s3.m4': 'M4',
    'dlc.s3.zombie': 'Zombie',
};

/** `s5` → `Season 5`. Only the season segment is derived; the pack name is never guessed. */
function seasonOf(dlcId: string): string | null {
    const match = /^dlc\.s(\d+)\./.exec(dlcId);
    return match ? `Season ${match[1]}` : null;
}

function dlcGate(dlcId: string): Gate {
    const name = DLC_NAMES[dlcId];
    if (!name) return { kind: 'dlc', id: dlcId, label: null };
    const season = seasonOf(dlcId);
    return { kind: 'dlc', id: dlcId, label: season ? `${season} · ${name}` : name };
}

/* ----------------------------------------------------------------------- */

/** Every gate one offer names, tasks first — playtime before money. */
export function offerGates(offer: BuyOffer | undefined): Gate[] {
    if (!offer) return [];
    return [
        ...(offer.requiresTasks ?? []).map(taskGate),
        ...(offer.requiresDlc ?? []).map(dlcGate),
        ...(offer.playerLevel === undefined ? [] : [
            { kind: 'player' as const, id: `player:${offer.playerLevel}`, level: offer.playerLevel },
        ]),
    ];
}

/** Every distinct gate across a set of offers, for one summary section. */
export function collectGates(offers: readonly BuyOffer[]): Gate[] {
    const seen = new Set<string>();
    const gates: Gate[] = [];
    for (const offer of offers) {
        for (const gate of offerGates(offer)) {
            if (seen.has(gate.id)) continue;
            seen.add(gate.id);
            gates.push(gate);
        }
    }
    // Tasks before DLC across the whole set, not just within each offer.
    return [
        ...gates.filter((gate) => gate.kind === 'task'),
        ...gates.filter((gate) => gate.kind === 'dlc'),
        ...gates.filter((gate) => gate.kind === 'player'),
    ];
}
