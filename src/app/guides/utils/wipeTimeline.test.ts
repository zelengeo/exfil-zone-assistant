import { describe, expect, it } from 'vitest';
import { GAME_VERSION } from '@/config/gameVersion';
import {
    buildWipeTimeline,
    differenceInUtcCalendarDays,
    getWipeDurationState,
    LONGEST_COMPLETED_WIPE_DAYS,
    WIPE_PERIODS,
} from './wipeTimeline';

describe('wipe timeline', () => {
    it('requires the wiki reset to match the latest wipe, even after later patches', () => {
        const latest = WIPE_PERIODS.at(-1)?.wipeVersion;
        expect(latest, 'Record the opening game build on the latest wipe').toBeTruthy();
        expect(latest).not.toBe(WIPE_PERIODS.at(-2)?.wipeVersion);
        expect(GAME_VERSION, 'Run node tools/publishGameVersion.js --wipe on the wipe build')
            .toMatchObject({ lastWipe: latest, wipeId: latest });
    });

    it('calculates every completed period from UTC calendar dates', () => {
        const completedDurations = WIPE_PERIODS
            .filter((period) => period.endDate)
            .map((period) => differenceInUtcCalendarDays(period.startDate, period.endDate!));

        expect(completedDurations).toEqual([126, 154, 88, 120, 155, 91]);
        expect(LONGEST_COMPLETED_WIPE_DAYS).toBe(155);
    });

    it('moves the previous wipe into history when the next release is added', () => {
        expect(WIPE_PERIODS[5]).toMatchObject({ title: 'Season 6', ordinal: 5, endDate: '2026-12-23' });
        expect(WIPE_PERIODS.filter(period => !period.endDate)).toEqual([
            expect.objectContaining({
                title: 'Season 7 · Operation Health Care', kind: 'wipe', ordinal: 6, startDate: '2026-12-23',
            }),
        ]);
        expect(getWipeDurationState(WIPE_PERIODS[6].startDate, '2026-12-23').days).toBe(0);
    });

    it('rejects duplicate or out-of-order release dates', () => {
        const [launch, first] = WIPE_PERIODS;
        expect(() => buildWipeTimeline([launch, first, first])).toThrow('Duplicate wipe date');
        expect(() => buildWipeTimeline([first, launch])).toThrow('precedes');
    });

    it('stays within the reference duration before the historical maximum', () => {
        const duration = getWipeDurationState('2025-04-24', '2025-09-24', 154);

        expect(duration).toEqual({
            days: 153,
            overflowDays: 0,
            progressPercentage: (153 / 154) * 100,
            referenceDays: 154,
            status: 'within-reference',
        });
    });

    it('marks the exact historical maximum without overflow', () => {
        const duration = getWipeDurationState('2025-04-24', '2025-09-25', 154);

        expect(duration.status).toBe('at-reference');
        expect(duration.progressPercentage).toBe(100);
        expect(duration.overflowDays).toBe(0);
    });

    it('clamps the bar and exposes elapsed days after the maximum', () => {
        const duration = getWipeDurationState('2025-04-24', '2025-09-26', 154);

        expect(duration.status).toBe('past-reference');
        expect(duration.days).toBe(155);
        expect(duration.progressPercentage).toBe(100);
        expect(duration.overflowDays).toBe(1);
    });

    it('keeps the real duration for a far-overdue period', () => {
        const duration = getWipeDurationState('2025-04-24', '2026-04-24', 154);

        expect(duration.days).toBe(365);
        expect(duration.overflowDays).toBe(211);
        expect(duration.progressPercentage).toBe(100);
    });
});
