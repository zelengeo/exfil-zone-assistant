import { afterEach, describe, expect, it, vi } from 'vitest';

import { compareVersions, GAME_VERSION } from '@/config/gameVersion';

const progress = { tasks: { ark_1: { objectives: [true], done: true } } };
const hideout = ['GeneratorLv1'];
const builds = [{ id: 'one', name: 'Raid', receiverId: 'receiver', parts: [] }];
const consent = { essential: true, analytics: false, thirdParty: false };

function seedStorage(version: string, wipeId: string) {
    const values = new Map([
        ['exfilzone_app_version', version],
        ['exfilzone_progress_wipe', wipeId],
        ['exfilzone-tasks', JSON.stringify(progress)],
        ['exfilzone-hideout-progress', JSON.stringify(hideout)],
        ['exfilzone-gunsmith-builds', JSON.stringify(builds)],
        ['cookie-consent', JSON.stringify(consent)],
        ['cookie-consent-date', '2026-09-23T00:00:00.000Z'],
    ]);
    vi.stubGlobal('window', {});
    vi.stubGlobal('localStorage', {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
        removeItem: (key: string) => values.delete(key),
    });
}

async function newSession() {
    vi.resetModules();
    return (await import('./StorageService')).StorageService;
}

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('game wipe', () => {
    it('keeps starting trust across wipes and defaults invalid values to Trust 1', async () => {
        seedStorage(GAME_VERSION.current, GAME_VERSION.wipeId);
        const storage = await newSession();
        expect(storage.getStartingTrust()).toBe(1);
        storage.setStartingTrust(2);
        expect(storage.getTaskProgress()).toEqual(progress);
        localStorage.setItem('exfilzone_progress_wipe', 'previous-wipe');
        const reopened = await newSession();
        expect(reopened.getTaskProgress()).toEqual({ tasks: {} });
        expect(reopened.getStartingTrust()).toBe(2);
        localStorage.setItem('exfilzone-starting-trust', '3');
        expect(reopened.getStartingTrust()).toBe(1);
    });

    it('never publishes a version that would reset progress every session', () => {
        expect(compareVersions(GAME_VERSION.current, GAME_VERSION.lastWipe)).toBeGreaterThanOrEqual(0);
    });

    it.each([
        ['1.7.3.1', '1.7.0.0'],
        ['1.8.0.0', '1.7.0.0'],
        ['1.14.0.0', 'previous-wipe'],
    ])('resets progress once from version %s with wipe ID %s', async (version, wipeId) => {
        seedStorage(version, wipeId);
        const storage = await newSession();
        expect(storage.getBuilds()).toEqual(builds);
        expect(storage.getCookieConsent()).toEqual(consent);
        expect(storage.getCookieConsentDate()?.toISOString()).toBe('2026-09-23T00:00:00.000Z');
        expect(storage.getTaskProgress()).toEqual({ tasks: {} });
        expect(storage.getHideout()).toEqual([]);

        storage.setTaskProgress(progress);
        storage.setHideout(hideout);
        const reopened = await newSession();
        expect(reopened.getTaskProgress()).toEqual(progress);
        expect(reopened.getHideout()).toEqual(hideout);
    });

    it('preserves progress across patches within the same wipe', async () => {
        seedStorage(GAME_VERSION.lastWipe, GAME_VERSION.wipeId);
        const storage = await newSession();
        expect(storage.getTaskProgress()).toEqual(progress);
        expect(storage.getHideout()).toEqual(hideout);
    });
});
