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
import ShotBreakdown from './ShotBreakdown';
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

        const details = renderToStaticMarkup(createElement(ShotBreakdown, { outcome, loadout, range, index: 0 }));
        expect(details).toMatch(/durability data/i);
        expect(details).not.toMatch(/NaN|Infinity|bypassed/i);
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

describe('expanded shot details', () => {
    const bt = items.filter(isAmmunition).find((entry) => entry.id === 'ammo-545x39-tracerv2')!;
    const rifle = loadoutFromPreset('0', preset, index, bt)!;
    const lowerChest = target.body.find((zone) => zone.bone === 'spine_01')!;
    const sequence = outcomeFor(lowerChest, rifle, 0);

    function details(shot: number, outcome = sequence, distance = 0, loadout = rifle) {
        return renderToStaticMarkup(createElement(ShotBreakdown, {
            outcome, loadout, range: distance, index: shot - 1,
        })).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    }

    it('shows the worn class, chance and wear factors for a stop and a penetration', () => {
        const stopped = details(11);
        expect(stopped).toMatch(/4\.61.*3\.8.*0\.81/);
        expect(stopped).toContain('12%');
        expect(stopped).toMatch(/0\.222.*0\.55.*1\.25.*6\.8/);
        expect(stopped).toMatch(/0\.28.*0\.62/);
        expect(stopped).toContain('7.7');

        const through = details(14);
        expect(through).toContain('76%');
        expect(through).toMatch(/58\.5%.*26\.0/);
        expect(through).toMatch(/0\.28.*0\.75/);
        expect(through).toContain('9.3');
    });

    it('scales only the excess on depletion and the whole hit once the lower chest is empty', () => {
        const partial = details(11);
        expect(partial).toMatch(/2\.1.*4\.7.*1\.4/);
        expect(partial).toContain('HP lost 8.7');

        const depleted = details(19);
        expect(depleted).toMatch(/lower chest/i);
        expect(depleted).toMatch(/overflow/i);
        expect(depleted).toMatch(/54.*1\.03.*0\.8.*44\.5.*1\.4/);
        expect(depleted).toContain('HP lost 62.3');
        expect(details(20)).toContain('HP lost 11.0');
    });

    it('caps armour wear on the last protected hit and skips the next roll', () => {
        const breaking = details(18);
        expect(breaking).toContain('9.3');
        expect(breaking).toContain('Armour wear 2.2');
        const bypassed = details(19);
        expect(bypassed).toMatch(/bypass|broken/i);
        expect(bypassed).not.toMatch(/penetration chance|9\.3/i);
    });

    it('shows the shared lower chest pool on pelvis hits and the actual HP lost on overflow', () => {
        const pelvis = target.body.find((zone) => zone.bone === 'pelvis')!;
        const bs = items.filter(isAmmunition).find((entry) => entry.id === 'ammo-545x39-apv1')!;
        const loadout = loadoutFromPreset('0', preset, index, bs)!;
        const outcome = outcomeFor(pelvis, loadout, 0);
        const html = details(3, outcome, 0, loadout);
        expect(html).toMatch(/pelvis.*lower chest/i);
        expect(html).toMatch(/46.*1\.03.*0\.8.*37\.9.*1\.4/);
        expect(html).toContain('HP lost 53.1');
    });

    it('uses the round’s damage at range and limits a bare head hit to its remaining HP', () => {
        const bare = details(1, outcomeFor(target.head[0], rifle, 480), 480);
        expect(bare).toContain('480 m');
        expect(bare).toMatch(/37\.8.*38\.9/);
        expect(bare).toContain('HP lost 35.0');
        expect(bare).not.toMatch(/overflow|penetration chance|armour wear/i);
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
