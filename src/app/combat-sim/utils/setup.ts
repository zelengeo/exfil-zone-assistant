import type { Ammunition, Item } from '@/types/items';
import type { GunsmithData } from '@/services/GunsmithService';
import {
    DEFAULT_PRESET_ID, MAX_LOADOUTS, ammoFits, encodeLoadout, loadoutFromEncoded, loadoutFromPreset, type Loadout,
} from './loadout';
import type { Defender, TargetModel } from './target-model';
import { isAmmunition, isBodyArmor, isFaceShield, isHelmet } from './types';

export interface Setup {
    loadouts: Loadout[];
    selectedId: string;
    selectedZoneId: string;
    defender: Defender;
    range: number;
    view: SimView;
    metric: BodyMetric;
}

const VIEWS = ['body', 'read', 'compare', 'numbers'] as const;
export type SimView = typeof VIEWS[number];
export type BodyMetric = 'shots' | 'time';

/** The round a preset is offered with when a link does not name one: the first that fits. */
function defaultAmmo(caliber: string | null, ammo: Ammunition[]): Ammunition | null {
    if (!caliber) return null;
    return ammo.find((round) => round.stats.caliber === caliber) ?? null;
}

/**
 * The link, read back.
 *
 * The parameter names are the old ones on purpose. `a0w` was a weapon id and a preset *is* a
 * weapon, so every link the guides already carry resolves unchanged; `a0b` and `a0n` are the two
 * new ones, and they reuse the gunsmith's own build encoding rather than inventing a second.
 */
export function seedFrom(
    params: URLSearchParams,
    data: GunsmithData,
    items: Item[],
    ammo: Ammunition[],
): Setup {
    const byId = new Map(items.map((item) => [item.id, item]));
    const ammoFor = (raw: string | null): Ammunition | null => {
        const item = raw ? byId.get(raw) : undefined;
        return item && isAmmunition(item) ? item : null;
    };

    const restored: Loadout[] = [];
    for (let slot = 0; slot < MAX_LOADOUTS; slot++) {
        const encoded = params.get(`a${slot}b`);
        const presetId = params.get(`a${slot}w`);
        const round = ammoFor(params.get(`a${slot}a`));
        const withRound = (loadout: Loadout): Loadout =>
            ammoFits(loadout) ? loadout : { ...loadout, ammo: defaultAmmo(loadout.build.sim.caliber, ammo) };

        const shared = encoded
            ? loadoutFromEncoded(String(slot), encoded, params.get(`a${slot}n`), data.index, round)
            : null;
        if (shared) {
            restored.push(withRound(shared));
            continue;
        }

        const preset = presetId ? data.presets.find((weapon) => weapon.id === presetId) : undefined;
        const fromPreset = preset ? loadoutFromPreset(String(slot), preset, data.index, round) : null;
        if (fromPreset) restored.push(withRound(fromPreset));
    }

    if (restored.length === 0) {
        const preset = data.presets.find((weapon) => weapon.id === DEFAULT_PRESET_ID) ?? data.presets[0];
        const loadout = preset ? loadoutFromPreset('0', preset, data.index, null) : null;
        if (loadout) restored.push({ ...loadout, ammo: defaultAmmo(loadout.build.sim.caliber, ammo) });
    }

    // A display preference alone keeps the fresh visit's vest. Legacy bare-target links omit da.
    const fresh = [...params.keys()].every((key) => key === 'metric');
    const vest = byId.get(fresh ? 'armor-6b45' : params.get('da') ?? '');
    const helmet = byId.get(params.get('dh') ?? '');
    const shield = byId.get(params.get('df') ?? '');
    const percent = (raw: string | null, fallback: number): number => {
        const value = raw === null ? NaN : Number.parseInt(raw, 10);
        return Number.isFinite(value) ? Math.min(100, Math.max(0, value)) / 100 : fallback;
    };

    const parsedRange = Number.parseInt(params.get('r') ?? '', 10);
    const selected = restored.findIndex((entry) => entry.id === params.get('slot'));
    const selectedZoneId = params.get('zone') ?? '';
    const parsedView = params.get('v');

    return {
        // Slots are renumbered so the ids stay 0..n-1 whatever the link left out.
        loadouts: restored.map((loadout, index) => ({ ...loadout, id: String(index) })),
        selectedId: String(Math.max(0, selected)),
        selectedZoneId,
        defender: {
            vest: vest && isBodyArmor(vest) ? vest : null,
            vestCondition: percent(params.get('dad'), 1),
            helmet: helmet && isHelmet(helmet) ? helmet : null,
            helmetCondition: percent(params.get('dhd'), 1),
            // A shield only ever fills a helmet's holes; worn alone it protects nothing at all.
            faceShield: shield && isFaceShield(shield) && helmet && isHelmet(helmet)
                && helmet.stats.canAttach?.includes(shield.id) ? shield : null,
        },
        range: Number.isFinite(parsedRange) ? Math.min(600, Math.max(0, parsedRange)) : 0,
        metric: params.get('metric') === 'time' ? 'time' : 'shots',
        // Older shot links carried a zone but no tab. Ignore legacy facing on the frontal target.
        view: VIEWS.find((view) => view === parsedView) ?? (selectedZoneId ? 'read' : 'body'),
    };
}

export function buildParams({
    loadouts, selectedId, selectedZoneId, defender, range, view, metric,
}: Setup): URLSearchParams {
    const params = new URLSearchParams();
    loadouts.forEach((loadout, index) => {
        if (loadout.source.kind === 'preset') {
            params.set(`a${index}w`, loadout.source.presetId);
        } else {
            params.set(`a${index}b`, encodeLoadout(loadout));
            params.set(`a${index}n`, loadout.name);
        }
        if (loadout.ammo) params.set(`a${index}a`, loadout.ammo.id);
    });
    if (defender.vest) {
        params.set('da', defender.vest.id);
        params.set('dad', String(Math.round(defender.vestCondition * 100)));
    }
    if (defender.helmet) {
        params.set('dh', defender.helmet.id);
        params.set('dhd', String(Math.round(defender.helmetCondition * 100)));
        if (defender.faceShield) params.set('df', defender.faceShield.id);
    }
    params.set('r', String(range));
    // Body also remembers a zone, so a zone alone cannot identify the active tab.
    params.set('v', view);
    if (metric === 'time') params.set('metric', metric);
    if (selectedId !== '0') params.set('slot', selectedId);
    if (selectedZoneId) params.set('zone', selectedZoneId);
    return params;
}

// Resolve by bone, since the model's array order and capsule indices aren't anatomical.
// Stay on the head when switching helmets removes the selected reading.
export function resolveZoneId(target: TargetModel, id: string): string {
    if (target.zones.some((zone) => zone.id === id)) return id;
    if (id.startsWith('head:') && target.head.length) {
        return (target.head.find((zone) => zone.short === 'shell') ?? target.head[0]).id;
    }
    return (target.body.find((zone) => zone.bone === 'spine_03') ?? target.zones[0])?.id ?? '';
}

/** Commit edits only on confirmation. Removing the active slot selects its nearest neighbour. */
export function editLoadout(setup: Setup, loadout: Loadout | null): Setup {
    const { loadouts, selectedId } = setup;
    if (loadout) {
        const adding = loadout.id === String(loadouts.length);
        if (adding && loadouts.length >= MAX_LOADOUTS) return setup;
        return {
            ...setup,
            loadouts: adding ? [...loadouts, loadout] : loadouts.map((item) => item.id === loadout.id ? loadout : item),
            selectedId: loadout.id,
        };
    }
    if (loadouts.length < 2) return setup;
    const remaining = loadouts.filter((item) => item.id !== selectedId);
    return {
        ...setup,
        loadouts: remaining.map((item, index) => ({ ...item, id: String(index) })),
        selectedId: String(Math.min(Number(selectedId), remaining.length - 1)),
    };
}
