import type { Item } from '@/types/items';
import type { Loadout } from './loadout';
import { LABEL_OF_BONE, type TargetZone } from './target-model';
import { isAmmunition, isArmor } from './types';

/** The plate meets the round at its pre-hit durability. Round only for display. */
export function damageGuideHref(
    zone: TargetZone,
    loadout: Loadout,
    range: number,
    durabilityBefore: number | null,
): string {
    const params = new URLSearchParams({
        armor: zone.armour?.item.id ?? 'none',
        bone: zone.bone,
        fp: String(loadout.build.sim.firingPower),
        range: String(range),
    });
    if (loadout.ammo) params.set('ammo', loadout.ammo.id);
    if (durabilityBefore !== null) params.set('dur', String(durabilityBefore));
    return `/guides/damage-model?${params}`;
}

/** Preserve the guide's worked example for direct visits. An uncovered shot explicitly opts out. */
export function readShotSeed(params: Pick<URLSearchParams, 'get'>, items: Item[]) {
    const byId = new Map(items.map((item) => [item.id, item]));
    const number = (key: string) => {
        const raw = params.get(key);
        if (!raw?.trim()) return null;
        const parsed = Number(raw);
        return Number.isFinite(parsed) ? parsed : null;
    };
    const round = byId.get(params.get('ammo') ?? '') ?? byId.get('ammo-556x45-tracerv2');
    const armor = params.get('armor');
    const plate = armor === 'none' ? null : byId.get(armor ?? '') ?? byId.get('armor-6b45');
    const bone = params.get('bone');
    const range = number('range');
    const durability = number('dur');
    return {
        round: round && isAmmunition(round) ? round : items.find(isAmmunition) ?? null,
        plate: plate && isArmor(plate) ? plate : null,
        bone: bone && Object.hasOwn(LABEL_OF_BONE, bone) ? bone : 'spine_03',
        durability: durability !== null && durability >= 0 ? durability : null,
        fp: number('fp'),
        range: range !== null && range >= 0 && range <= 600 ? range : 0,
    };
}
