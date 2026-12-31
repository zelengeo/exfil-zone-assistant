import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import type { BodyModel } from '@/lib/protection/bodyModel';
import { loadDataFile } from '@/services/dataFiles';
import { getGunsmithData } from '@/services/GunsmithService';
import type { Item } from '@/types/items';
import { runScenarios, type ZoneOutcome } from '../utils/scenario';
import { seedFrom } from '../utils/setup';
import { buildTargetModel } from '../utils/target-model';
import { isAmmunition } from '../utils/types';
import CompareView, { comparisonZones } from './CompareView';

const [guns, items, model] = await Promise.all([
    getGunsmithData(),
    loadDataFile<Item[]>('catalogue.json'),
    loadDataFile<BodyModel>('body-model.json'),
]);
const query = 'a0w=weapon-ak74n-factory&a1w=weapon-m1911&a1a=ammo-45acp-hpv3'
    + '&dh=helmet-ach-black&df=mask-ach-faceshield&da=armor-sd-protector&r=130';
const { loadouts, defender, range } = seedFrom(new URLSearchParams(query), guns, items, items.filter(isAmmunition));
const outcomes = runScenarios(loadouts, buildTargetModel(model, defender), range);
const [selected, other] = outcomes;
const left = selected.body.find(({ zone }) => zone.bone === 'upperarm_l')!;
const right = selected.body.find(({ zone }) => zone.bone === 'upperarm_r')!;
const otherRight = other.byZoneId.get(right.zone.id)!;

function armsWithChange(change: Partial<ZoneOutcome>) {
    const byZoneId = new Map(other.byZoneId).set(right.zone.id, { ...otherRight, ...change });
    return comparisonZones([selected, { ...other, byZoneId }], selected, right.zone)
        .filter(({ reading }) => reading.zone.group === 'upperArm')
        .map(({ label }) => label);
}

describe('Compare', () => {
    it('folds matching arms and legs, preserving every torso and head reading', () => {
        expect(left.isProtected).toBe(true);
        const rows = comparisonZones(outcomes, selected, selected.head[0].zone);
        expect(rows.map(({ label }) => label)).toEqual([
            'Upper chest', 'Mid chest', 'Lower chest', 'Pelvis',
            'Face shield', 'Helmet shell', 'Exposed head', 'Upper arm', 'Forearm', 'Thigh', 'Calf',
        ]);
        expect(rows.find(({ label }) => label === 'Upper arm')?.reading).toBe(left);
    });

    it.each([left, right])('keeps $zone.label selected for inspection', ({ zone }) => {
        const rows = comparisonZones(outcomes, selected, zone);
        expect(rows.find(({ label }) => label === 'Upper arm')?.reading.zone.id).toBe(zone.id);
        const html = renderToStaticMarkup(createElement(CompareView, {
            outcomes, selected, zone, range, onInspect: () => {},
        }));
        expect(html.match(/aria-current="true"/g)).toHaveLength(1);
        expect(html).toMatch(/aria-current="true"[^>]*><span[^>]*>Inspect Upper arm, loadout/);
    });

    it('groups identical displayed coverage but splits different protection or results in any column', () => {
        const { zone, shotsToKill, ttk, armorClass } = otherRight;
        expect(armsWithChange({ zone: { ...zone, covered: zone.covered - 0.001 } })).toEqual(['Upper arm']);
        for (const change of [
            { zone: { ...zone, covered: zone.covered - 0.01 } },
            { armorClass: armorClass + 1 },
            { zone: { ...zone, armour: null }, isProtected: false, armorClass: 0 },
            { shotsToKill: shotsToKill + 1 },
            { ttk: ttk + 0.1 },
        ]) {
            expect(armsWithChange(change)).toEqual(['Left upper arm', 'Right upper arm']);
        }
    });

    it('keeps the exact side and custom distance in the range comparison', () => {
        const html = renderToStaticMarkup(createElement(CompareView, {
            outcomes, selected, zone: right.zone, range, byRange: true, onInspect: () => {},
        }));
        expect(html).toContain('Range · Right upper arm');
        expect(html).toMatch(/aria-current="true"[^>]*><span[^>]*>Inspect 130 m, loadout/);
    });
});
