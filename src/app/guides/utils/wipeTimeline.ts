const DAY_IN_MS = 24 * 60 * 60 * 1000;

export type WipeDurationStatus = 'within-reference' | 'at-reference' | 'past-reference';

export interface WipeSource {
    label: string;
    url: string;
}

// Compare consecutive game builds, not wiki releases. Freeze the values here so later
// catalogue updates can't rewrite a historical comparison.
export interface WipePatch {
    previousVersion: string;
    version: string;
    changes: readonly {
        subject: string;
        before: string;
        after: string;
        verifiedInGame?: boolean;
    }[];
}

interface WipeRelease {
    id: string;
    title: string;
    startDate: string;
    /** Opening game build. Earlier wipes predate version tracking. */
    wipeVersion?: string;
    additions: readonly (string | { text: string; unverified: true })[];
    sources: readonly WipeSource[];
    undocumentedChanges?: readonly WipePatch[];
}

export type WipePeriod = WipeRelease & (
    | { kind: 'launch'; endDate: string }
    | { kind: 'wipe'; ordinal: number; endDate?: string }
);

export interface WipeDurationState {
    days: number;
    overflowDays: number;
    progressPercentage: number;
    referenceDays: number;
    status: WipeDurationStatus;
}

// Append only shipped wipes, oldest first. Each release closes the preceding period.
const releases: readonly WipeRelease[] = [
    {
        id: 'alpha-launch',
        title: 'Public alpha launch',
        startDate: '2024-12-19',
        additions: ['Initial ExfilZone Alpha availability'],
        sources: [
            {
                label: 'Official Steam announcement',
                url: 'https://steamcommunity.com/ogg/2719160/announcements/detail/524204130710847498',
            },
        ],
    },
    {
        id: 'first-wipe',
        title: 'Resort',
        startDate: '2025-04-24',
        additions: [
            'Resort deployment zone',
            'Safe Containers',
            'Hideout overhaul',
            'Expanded Tasks and medical system',
        ],
        sources: [
            {
                label: 'First wipe announcement',
                url: 'https://www.contractorsvr.com/single-post/situation-report-exfilzone-wipe-update',
            },
        ],
    },
    {
        id: 'second-wipe',
        title: 'Gunsmith',
        startDate: '2025-09-25',
        additions: [
            'Gunsmith system',
            'Smuggling Tunnel',
            'Hideout workshop',
            'Unreal Engine 5 upgrade',
        ],
        sources: [
            {
                label: 'Second wipe target and numbering',
                url: 'https://www.contractorsvr.com/single-post/sitrep-exfilzone-wipe-date-battle-royale-update',
            },
            {
                label: 'Second wipe release',
                url: 'https://www.contractorsvr.com/single-post/sitrep-showdown-massive-update',
            },
        ],
    },
    {
        id: 'third-wipe',
        title: 'Balance and weapons',
        startDate: '2025-12-22',
        additions: [
            'SVD, VSS, AS Val, SR-3M and M1928',
            'Physical gunstock calibration',
            'Task and map UI changes',
            'Vendor offer and Task line balancing',
        ],
        sources: [
            {
                label: 'Third wipe announcement',
                url: 'https://www.contractorsvr.com/single-post/sitrep-exfilzone-3rd-wipe-update',
            },
        ],
    },
    {
        id: 'fourth-wipe',
        title: 'PvE and economy',
        startDate: '2026-04-21',
        additions: [
            'Separate PvE progression',
            'Upgraded Scav and PMC AI',
            'Economy overhaul and dynamic weather',
            'Dog tags and new protective gear',
        ],
        sources: [
            {
                label: 'Fourth wipe announcement',
                url: 'https://www.contractorsvr.com/single-post/sitrep-exfilzone-4th-wipe-update-live',
            },
        ],
    },
    {
        id: 'fifth-wipe',
        title: 'Season 6',
        startDate: '2026-09-23',
        wipeVersion: '1.7.0.0',
        additions: [
            'Reworked task chains and hideout upgrades',
            'PvE progress carried over. Task progress was recalculated from Season 5 completions per vendor.',
            'Optional PvE Rebirth and a special store for players at level 20 or above',
            'MX338, SES-A2, ASH-12 and GP100',
            'Trupiks Mall, North Camp and Dam Factory overhauls',
        ],
        sources: [
            {
                label: 'Season 6 release notes',
                url: 'https://store.steampowered.com/news/app/2719160/view/694273194214818884',
            },
        ],
    },
    {
        id: 'sixth-wipe',
        title: 'Season 7 · Operation Health Care',
        startDate: '2026-12-23',
        wipeVersion: '1.8.0.0',
        additions: [
            'The wipe affects PvP. Players keep their in-game PvE progress.',
            'The wiki resets task and hideout progress on every wipe, including for PvE players. Saved builds and preferences carry over.',
            'Arena Mode adds a VSC Exchange Store with equipment vouchers and high-value items.',
            'A waiting phase lets everyone start the raid together. Bosses can now drop loot.',
            'The patch fixes excessive damage from armor penetration.',
            'Gunsmith recoil values fell for the SECA17 and 5.56 mm AUGs. The 9 mm AUG Para stayed the same.',
            { text: 'The new 12.7×55mm and .338 Lapua ammo boxes hold 720 rounds each.', unverified: true },
            'The Bitcoin Farm earns more, but unclaimed earnings now have a cap.',
        ],
        sources: [
            {
                label: 'Official patch notes on Discord',
                url: 'https://discord.com/channels/1166950051009003571/1167675298863665162/1585313602590736545',
            },
        ],
        undocumentedChanges: [
            {
                // The Dec 20 Steam rehearsal captured armor_protection.csv for 1.7.7.0.
                // Its weapon and holster CSVs predate that build.
                previousVersion: '1.7.7.0',
                version: '1.8.0.0',
                changes: [
                    {
                        subject: 'JPC Plate Carrier, lower chest',
                        before: 'Armor class 3.5',
                        after: 'Armor class 4',
                    },
                ],
            },
        ],
    },
];

export function buildWipeTimeline(entries: readonly WipeRelease[]): readonly WipePeriod[] {
    if (entries.length < 2) throw new Error('Expected the alpha launch and at least one wipe');

    return entries.map((entry, index) => {
        const endDate = entries[index + 1]?.startDate;
        if (endDate && differenceInUtcCalendarDays(entry.startDate, endDate) === 0) {
            throw new Error(`Duplicate wipe date: ${endDate}`);
        }
        return index === 0
            ? { ...entry, kind: 'launch', endDate: entries[1].startDate }
            : { ...entry, kind: 'wipe', ordinal: index, endDate };
    });
}

export const WIPE_PERIODS = buildWipeTimeline(releases);

function parseIsoCalendarDate(value: string): number {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

    if (!match) {
        throw new Error(`Expected an ISO calendar date, received "${value}"`);
    }

    const [, year, month, day] = match;
    const timestamp = Date.UTC(Number(year), Number(month) - 1, Number(day));

    if (new Date(timestamp).toISOString().slice(0, 10) !== value) {
        throw new Error(`Invalid ISO calendar date "${value}"`);
    }

    return timestamp;
}

export function differenceInUtcCalendarDays(startDate: string, endDate: string): number {
    const days = (parseIsoCalendarDate(endDate) - parseIsoCalendarDate(startDate)) / DAY_IN_MS;

    if (days < 0) {
        throw new Error(`End date ${endDate} precedes start date ${startDate}`);
    }

    return days;
}

export const LONGEST_COMPLETED_WIPE_DAYS = Math.max(
    ...WIPE_PERIODS.flatMap((period) =>
        period.kind === 'wipe' && period.endDate
            ? [differenceInUtcCalendarDays(period.startDate, period.endDate)]
            : [],
    ),
);

export function getWipeDurationState(
    startDate: string,
    endDate: string,
    referenceDays: number = LONGEST_COMPLETED_WIPE_DAYS,
): WipeDurationState {
    if (referenceDays <= 0) {
        throw new Error('Reference duration must be greater than zero');
    }

    const days = differenceInUtcCalendarDays(startDate, endDate);
    const overflowDays = Math.max(days - referenceDays, 0);
    const status: WipeDurationStatus = days < referenceDays
        ? 'within-reference'
        : days === referenceDays
            ? 'at-reference'
            : 'past-reference';

    return {
        days,
        overflowDays,
        progressPercentage: Math.min((days / referenceDays) * 100, 100),
        referenceDays,
        status,
    };
}

export function toUtcIsoCalendarDate(date: Date): string {
    return date.toISOString().slice(0, 10);
}
