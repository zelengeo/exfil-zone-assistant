import { describe, expect, it } from 'vitest';

import type { BodyModel } from '@/lib/protection/bodyModel';
import { loadDataFile } from '@/services/dataFiles';
import { getGunsmithData } from '@/services/GunsmithService';
import type { Item } from '@/types/items';
import { encodeLoadout } from './loadout';
import { outcomeFor, runScenario, zoneSections } from './scenario';
import { buildParams, editLoadout, resolveZoneId, seedFrom } from './setup';
import { buildTargetModel, EMPTY_DEFENDER } from './target-model';
import { isAmmunition } from './types';

const [guns, items, model] = await Promise.all([
    getGunsmithData(),
    loadDataFile<Item[]>('catalogue.json'),
    loadDataFile<BodyModel>('body-model.json'),
]);
const ammo = items.filter(isAmmunition);
const open = (query = '') => seedFrom(new URLSearchParams(query), guns, items, ammo);
const rifle = 'a0w=weapon-ak74n-factory';
const helmet = 'dh=helmet-ach-black';
const shield = 'df=mask-ach-faceshield';

describe('combat simulator links', () => {
    it('demonstrates armour on a fresh visit and keeps legacy bare targets bare after sharing', () => {
        expect(open().defender.vest?.id).toBe('armor-6b45');
        const legacy = open(rifle);
        expect(legacy.defender.vest).toBeNull();
        expect(open(buildParams(legacy).toString()).defender.vest).toBeNull();
    });

    it('opens Body by default and preserves legacy links straight to a shot', () => {
        expect(open().view).toBe('body');
        expect(open(rifle).view).toBe('body');
        expect(open(`${rifle}&zone=capsule:2`).view).toBe('read');
        expect(open(`${rifle}&v=read`).view).toBe('read');
    });

    it('keeps the initial vest when only the Body metric changes', () => {
        expect(open('metric=time')).toMatchObject({ metric: 'time', defender: { vest: { id: 'armor-6b45' } } });
        expect(open(`${rifle}&metric=time`).defender.vest).toBeNull();
    });

    it.each(['', 'metric=shots', 'metric=invalid'])('defaults to shots and omits the metric for "%s"', (query) => {
        const setup = open(query);
        expect(setup.metric).toBe('shots');
        expect(buildParams(setup).has('metric')).toBe(false);
    });

    it.each(['body', 'read', 'compare', 'numbers'])('round-trips the %s tab, zone and Body metric', (view) => {
        const setup = open(`${rifle}&zone=capsule:2&v=${view}&metric=time`);
        const params = buildParams(setup);
        expect(params.get('v')).toBe(view);
        expect(params.get('metric')).toBe('time');
        expect(open(params.toString())).toMatchObject({ view, selectedZoneId: 'capsule:2', metric: 'time' });
    });

    it.each([
        ['-10', 0], ['0', 0], ['130', 130], ['600', 600], ['610', 600], ['bad', 0],
    ] as const)('normalises range %s and drops legacy facing on share', (input, range) => {
        const setup = open(`${rifle}&r=${input}&f=rear`);
        expect(setup).not.toHaveProperty('facing');
        expect(setup.range).toBe(range);
        const params = buildParams(setup);
        expect(params.has('f')).toBe(false);
        expect(open(params.toString()).range).toBe(range);
    });

    it('preserves the selected build and head reading when sharing a setup with a gap in its slots', () => {
        const build = encodeLoadout(open(rifle).loadouts[0]);
        const original = open(`${rifle}&${helmet}&${shield}&dhd=55&da=armor-6b45&dad=0`
            + `&a2b=${encodeURIComponent(build)}&a2n=Bench+AK&a2a=ammo-545x39-fmj`
            + '&slot=2&zone=head:mask&f=flank&r=130&v=compare');
        const shared = open(buildParams(original).toString());
        expect(shared).toMatchObject({
            selectedId: '1', selectedZoneId: 'head:mask', range: 130, view: 'compare',
            defender: { vestCondition: 0, helmetCondition: 0.55, faceShield: { id: 'mask-ach-faceshield' } },
        });
        expect(shared.loadouts[1]).toMatchObject({
            id: '1', name: 'Bench AK', source: { kind: 'build' }, ammo: { id: 'ammo-545x39-fmj' },
        });
        expect(encodeLoadout(shared.loadouts[1])).toBe(build);
    });

    it('replaces incompatible rounds and rejects an unattached or mismatched shield', () => {
        const setup = open(`${rifle}&a0a=ammo-556x45-fmj&dh=helmet-kiver-m&${shield}`);
        expect(setup.loadouts[0].ammo?.stats.caliber).toBe('5.45x39');
        expect(setup.defender.helmet?.id).toBe('helmet-kiver-m');
        expect(setup.defender.faceShield).toBeNull();
        expect(open(shield).defender.faceShield).toBeNull();
    });
});

it('tracks lower chest HP and overflow as the factory AK-74N fires BT through a fresh 6B45', () => {
    const setup = open(`${rifle}&a0a=ammo-545x39-tracerv2&da=armor-6b45&dad=100&r=0`);
    const target = buildTargetModel(model, setup.defender);
    const chest = target.body.find((zone) => zone.bone === 'spine_01')!;
    const { shots } = outcomeFor(chest, setup.loadouts[0], setup.range);

    expect(shots[0].partHpBefore).toBe(70);
    const partial = shots[10];
    expect(partial.partHpBefore).toBeCloseTo(2.09);
    expect(partial.damageToBodyPart).toBeCloseTo(6.79);
    expect(shots[9].remainingHp - partial.remainingHp).toBeCloseTo(8.67);

    const full = shots[18];
    expect(full.partHpBefore).toBe(0);
    expect(full.damageToBodyPart).toBeCloseTo(44.5, 1);
    expect(shots[17].remainingHp - full.remainingHp).toBeCloseTo(62.3, 1);

    expect(shots).toHaveLength(20);
    expect(full.remainingHp).toBeCloseTo(11, 1);
    expect(shots[19].damageToBodyPart).toBeCloseTo(44.5, 1);
    expect(shots[19].remainingHp).toBe(0);
});

describe('simulator selections', () => {
    it('keeps separate head readings and falls back to shell, then exposed head as gear is removed', () => {
        const setup = open(`${helmet}&${shield}`);
        const target = buildTargetModel(model, setup.defender);
        const result = runScenario(setup.loadouts[0], target, 0)!;
        expect(result.zones.map(({ zone }) => zone.id).sort()).toEqual(target.zones.map((zone) => zone.id).sort());
        const initialZone = resolveZoneId(target, '');
        const sections = zoneSections(result, initialZone);
        expect(sections[0].entries[0].label).toBe('Upper chest');
        expect(sections[0].entries[0].reading.zone.id).toBe(initialZone);
        expect(sections.find(({ name }) => name === 'Head')!.entries.map(({ reading }) => reading.zone.id))
            .toEqual(target.head.map(({ id }) => id));
        expect(resolveZoneId(target, 'head:mask')).toBe('head:mask');
        expect(resolveZoneId(buildTargetModel(model, open(helmet).defender), 'head:mask')).toBe('head:helmet');
        expect(resolveZoneId(buildTargetModel(model, EMPTY_DEFENDER), 'head:helmet')).toBe('head:open');
    });

    it('selects new slots, caps at four and keeps a valid neighbour after removal', () => {
        const single = open(rifle);
        expect(editLoadout(single, null)).toBe(single);
        const second = open('a0w=weapon-m4a1-factory').loadouts[0];
        let setup = editLoadout(single, { ...second, id: '1' });
        setup = editLoadout(setup, { ...single.loadouts[0], id: '2' });
        setup = editLoadout(setup, { ...second, id: '3' });
        expect(setup.selectedId).toBe('3');
        expect(setup.loadouts).toHaveLength(4);
        expect(editLoadout(setup, { ...second, id: '4' })).toBe(setup);
        const trimmed = editLoadout(setup, null);
        expect(trimmed.selectedId).toBe('2');
        const compact = editLoadout({ ...trimmed, selectedId: '1' }, null);
        expect(compact.loadouts.map((entry) => entry.id)).toEqual(['0', '1']);
        expect(compact.loadouts[1].source).toEqual(single.loadouts[0].source);
        expect(compact.selectedId).toBe('1');
    });
});
