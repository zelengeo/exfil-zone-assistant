import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import type { BodyModel } from '@/lib/protection/bodyModel';
import { loadDataFile } from '@/services/dataFiles';
import { getGunsmithData } from '@/services/GunsmithService';
import type { Item } from '@/types/items';
import { runScenarios, zoneSections, type ZoneOutcome } from '../utils/scenario';
import { seedFrom } from '../utils/setup';
import { buildTargetModel } from '../utils/target-model';
import { isAmmunition } from '../utils/types';
import CompareView from './CompareView';
import TargetView from './TargetView';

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
    return zoneSections(selected, right.zone.id, [selected, { ...other, byZoneId }])
        .flatMap(({ entries }) => entries)
        .filter(({ reading }) => reading.zone.group === 'upperArm')
        .map(({ label }) => label);
}

describe('Hit zone picker', () => {
    const forearms = selected.body.filter(({ zone }) => zone.group === 'forearm');

    it.each(forearms)('groups matching limbs and keeps $zone.label selected', ({ zone }) => {
        const sections = zoneSections(selected, zone.id);
        const arms = sections.find(({ name }) => name === 'Arms')!.entries;
        const legs = sections.find(({ name }) => name === 'Legs')!.entries;
        expect(arms.map(({ label }) => label)).toEqual(['Upper arm', 'Forearm']);
        expect(legs.map(({ label }) => label)).toEqual(['Thigh', 'Calf']);
        expect(arms[1].reading.zone.id).toBe(zone.id);

        const html = renderToStaticMarkup(createElement(TargetView, {
            outcome: selected, selectedZoneId: zone.id, onSelectZone: () => {},
        }));
        expect(html).toContain('>Forearm<');
    });

    it('keeps both sides named when protection differs on the active loadout', () => {
        const changed = { ...right, zone: { ...right.zone, covered: 0.5 } };
        const readings = selected.zones.map((entry) => entry === right ? changed : entry);
        const outcome = {
            ...selected,
            zones: readings,
            body: selected.body.map((entry) => entry === right ? changed : entry),
            byZoneId: new Map(selected.byZoneId).set(right.zone.id, changed),
        };
        const arms = zoneSections(outcome, right.zone.id).find(({ name }) => name === 'Arms')!;
        expect(arms.entries.map(({ label }) => label)).toEqual(['Left upper arm', 'Right upper arm', 'Forearm']);
    });
});

describe('Compare', () => {
    it('folds matching arms and legs, preserving every torso and head reading', () => {
        expect(left.isProtected).toBe(true);
        const rows = zoneSections(selected, selected.head[0].zone.id, outcomes).flatMap(({ entries }) => entries);
        expect(rows.map(({ label }) => label)).toEqual([
            'Upper chest', 'Mid chest', 'Lower chest', 'Pelvis',
            'Face shield', 'Helmet shell', 'Exposed head', 'Upper arm', 'Forearm', 'Thigh', 'Calf',
        ]);
        expect(rows.find(({ label }) => label === 'Upper arm')?.reading).toBe(left);
    });

    it.each([left, right])('keeps $zone.label selected for inspection', ({ zone }) => {
        const rows = zoneSections(selected, zone.id, outcomes).flatMap(({ entries }) => entries);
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
