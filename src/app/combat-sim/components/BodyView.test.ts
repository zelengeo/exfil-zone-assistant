import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import type { BodyModel } from '@/lib/protection/bodyModel';
import { loadDataFile } from '@/services/dataFiles';
import { getGunsmithData } from '@/services/GunsmithService';
import type { Item } from '@/types/items';
import { formatSeconds, formatShots, runScenario, zoneName } from '../utils/scenario';
import { seedFrom } from '../utils/setup';
import { buildTargetModel } from '../utils/target-model';
import { isAmmunition } from '../utils/types';
import BodyView from './BodyView';

const [guns, items, model] = await Promise.all([
    getGunsmithData(),
    loadDataFile<Item[]>('catalogue.json'),
    loadDataFile<BodyModel>('body-model.json'),
]);
const ammo = items.filter(isAmmunition);

describe('Body view', () => {
    it.each([
        { target: 'bare', query: 'r=0', readings: 1, noKill: false },
        {
            target: 'helmet, shield and exposed head',
            query: 'dh=helmet-ach-black&df=mask-ach-faceshield&da=armor-6b45&r=130',
            readings: 3, noKill: false,
        },
        {
            target: 'both a lethal 99th hit and a surviving zone',
            query: 'a0w=weapon-m1911&a0a=ammo-45acp-hpv3&da=armor-6b45&r=600',
            readings: 1, noKill: true,
        },
    ])('shows only the selected metric on every zone for $target', ({ query, readings, noKill }) => {
        const { loadouts, defender, range } = seedFrom(new URLSearchParams(query), guns, items, ammo);
        const outcome = runScenario(loadouts[0], buildTargetModel(model, defender), range)!;
        expect(outcome.body).toHaveLength(12);
        expect(outcome.head).toHaveLength(readings);
        expect(outcome.zones.some((entry) => entry.shotsToKill === Infinity)).toBe(noKill);

        for (const metric of ['shots', 'time'] as const) {
            const html = renderToStaticMarkup(createElement(BodyView, {
                outcome, range, metric, onMetricChange: () => {}, onSelectZone: () => {},
            }));
            const labels = Array.from(html.matchAll(/<button\b[^>]*\baria-label="([^"]*)"/g), (match) => match[1]);
            for (const { zone, shotsToKill, ttk } of outcome.zones) {
                const value = !Number.isFinite(ttk) ? 'no kill' : metric === 'time'
                    ? formatSeconds(ttk)
                    : `${formatShots(shotsToKill)} ${shotsToKill === 1 ? 'shot' : 'shots'}`;
                const prefix = `${zoneName(zone)}, ${value},`;
                expect(labels.filter((label) => label.startsWith(prefix)), prefix).toHaveLength(1);
            }
            const times = html.match(/>\d+\.\d\ds</g) ?? [];
            expect(times).toHaveLength(metric === 'time' ? outcome.zones.filter(({ ttk }) => Number.isFinite(ttk)).length : 0);
            expect(html).not.toMatch(metric === 'time' ? /\d+ shots?\b/i : /\d+\.\d\ds\b/);
            expect(html).not.toMatch(/facing/i);
        }
    });
});
