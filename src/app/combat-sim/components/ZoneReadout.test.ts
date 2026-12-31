import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import type { BodyModel } from '@/lib/protection/bodyModel';
import { loadDataFile } from '@/services/dataFiles';
import { getGunsmithData } from '@/services/GunsmithService';
import type { Item } from '@/types/items';
import { DEFAULT_PRESET_ID, loadoutFromPreset } from '../utils/loadout';
import { outcomeFor } from '../utils/scenario';
import { damageGuideHref, readShotSeed } from '../utils/shot-link';
import { buildTargetModel, EMPTY_DEFENDER } from '../utils/target-model';
import { isAmmunition, isBodyArmor } from '../utils/types';
import ShotInspector from './ShotInspector';
import ZoneReadout from './ZoneReadout';

vi.mock('@/hooks/useFetchItems', () => ({ useFetchItems: () => ({ items }) }));
vi.mock('next/navigation', () => ({ useSearchParams: () => inspectorParams }));

const [{ presets, index }, items, model] = await Promise.all([
    getGunsmithData(),
    loadDataFile<Item[]>('catalogue.json'),
    loadDataFile<BodyModel>('body-model.json'),
]);
const preset = presets.find((entry) => entry.id === DEFAULT_PRESET_ID)!;
const ammo = items.filter(isAmmunition).find((entry) => entry.stats.caliber === preset.stats.caliber)!;
const loadout = loadoutFromPreset('0', preset, index, ammo)!;
const vest = items.filter(isBodyArmor).find((entry) => entry.id === 'armor-6b45')!;
const target = buildTargetModel(model, { ...EMPTY_DEFENDER, vest });
const chest = target.body.find((zone) => zone.bone === 'spine_03')!;
const range = 130;
const forearm = target.body.find((zone) => zone.bone === 'lowerarm_r')!;
const forearmHref = damageGuideHref(forearm, loadout, range, null);
const inspectorParams = new URL(forearmHref, 'https://example.com').searchParams;

describe('shot sequence', () => {
    it('starts on the first hit and marks a fatal hit even when the other HP pools survive', () => {
        const outcome = outcomeFor(target.head[0], loadout, range);
        expect(outcome.shots.at(-1)!.remainingHp).toBeGreaterThan(0);
        const html = renderToStaticMarkup(createElement(ZoneReadout, { outcome, loadout, range }));
        expect(html).toContain('0.00s');
        expect(html).toContain('Fatal');
        expect(html).toContain('Open');
        expect(html).not.toContain('Through');
        expect(html).not.toContain('Wear');
    });

    it('distinguishes bypassed armour from a penetration roll and suppresses missing prices', () => {
        const unpriced = { ...loadout, ammo: { ...ammo, stats: { ...ammo.stats, buyOffers: [] } } };
        const broken = { ...chest, armour: { ...chest.armour!, condition: 0 } };
        const outcome = outcomeFor(broken, unpriced, range);
        const html = renderToStaticMarkup(createElement(ZoneReadout, { outcome, loadout: unpriced, range }));
        expect(html).toContain('Bypassed');
        expect(html).not.toContain('Through');
        expect(html).not.toContain('Ammo cost');
    });

    it('keeps the shot outcome when gear has no usable durability data', () => {
        const armour = chest.armour!;
        const item = { ...armour.item, stats: { ...armour.item.stats, maxDurability: 0 } };
        const outcome = outcomeFor({ ...chest, armour: { ...armour, item } }, loadout, range);
        const html = renderToStaticMarkup(createElement(ZoneReadout, { outcome, loadout, range }));
        expect(html).toContain('No durability data');
        expect(html).toContain(outcome.shots[0].isPenetrating ? 'Through' : 'Stopped');
        expect(html).not.toContain('Bypassed');
        expect(html).not.toContain('NaN');
    });

    it('counts a lethal 99th shot at the safety limit', () => {
        const pistol = presets.find((entry) => entry.id === 'weapon-m1911')!;
        const rip = items.filter(isAmmunition).find((entry) => entry.id === 'ammo-45acp-hpv3')!;
        const pistolLoadout = loadoutFromPreset('0', pistol, index, rip)!;
        const pelvis = target.body.find((zone) => zone.bone === 'pelvis')!;
        const outcome = outcomeFor(pelvis, pistolLoadout, 480);
        expect(outcome.shots).toHaveLength(99);
        expect(outcome.shots[97].remainingHp).toBeGreaterThan(0);
        expect(outcome.shots[98].remainingHp).toBe(0);
        expect(outcome.shotsToKill).toBe(99);
        expect(outcome.ttk).toBeCloseTo(98 * 60 / pistolLoadout.build.sim.fireRate);
        expect(Number.isFinite(outcome.costToKill)).toBe(true);
    });

    it('keeps the safety limit distinct from a kill', () => {
        const outcome = outcomeFor({ ...chest, scalar: 0 }, loadout, range);
        const html = renderToStaticMarkup(createElement(ZoneReadout, { outcome, loadout, range }));
        expect(html).toContain('No kill within 99 shots');
        expect(html).toContain('Show all 99 shots');
        expect(html).not.toContain('Fatal');
    });
});

describe('shot inspector links', () => {
    it('preserves the exact durability at impact and a range between presets', () => {
        const before = outcomeFor(chest, loadout, range).shots[0].remainingArmorDurability;
        const href = damageGuideHref(chest, loadout, range, before);
        const url = new URL(href, 'https://example.com');
        expect(url.pathname).toBe('/guides/damage-model');
        const seed = readShotSeed(url.searchParams, items);
        expect(seed.plate).toBe(vest);
        expect(seed.round).toBe(ammo);
        expect(seed.bone).toBe(chest.bone);
        expect(seed.range).toBe(range);
        expect(seed.durability).toBe(before);
        expect(seed.fp).toBe(loadout.build.sim.firingPower);
    });

    it('does not silently replace a bare right limb with the guide’s default vest and chest', () => {
        const seed = readShotSeed(inspectorParams, items);
        expect(seed.plate).toBeNull();
        expect(seed.bone).toBe(forearm.bone);
        expect(seed.durability).toBeNull();
        expect(readShotSeed(new URLSearchParams(), items).plate).toBe(vest);
    });

    it('shows the linked controls as selected in the inspector', () => {
        const html = renderToStaticMarkup(createElement(ShotInspector));
        expect(html).toMatch(/aria-pressed="true"[^>]*>Right forearm</);
        expect(html).toMatch(/aria-pressed="true"[^>]*>130 m</);
        expect(html).toContain('Nothing covers the right forearm');
    });
});
