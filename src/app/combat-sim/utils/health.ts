import { PART_ORDER, resolveBone, VITAL_PARTS, type ResolvedBone } from '@/lib/protection/bodyModel';

type Pools = Record<string, number>;

// Steam 27626852, WarfareCharacter HealthConfig. These scale excess HP only.
// The calf entries are asset-backed but still lack a clean raid comparison.
const EXCESS: Record<string, number> = {
    LowerChest: 1.4,
    LeftUpperArm: 1.25, RightUpperArm: 1.25,
    LeftLowerArm: 1.25, RightLowerArm: 1.25,
    LeftUpperLeg: 0.7, RightUpperLeg: 0.7,
    LeftLowerLeg: 0.85, RightLowerLeg: 0.85,
};

export function overflowMultiplier(bone: string | ResolvedBone): number {
    const { detail, vital } = typeof bone === 'string' ? resolveBone(bone) : bone;
    return vital ? 0 : EXCESS[detail] ?? 1;
}

/** Damage to distribute before each receiving pool is capped or rounded down. */
export function scaledOverflow(bone: string | ResolvedBone, excess: number): number {
    return excess > 0 ? excess * overflowMultiplier(bone) : 0;
}

export function totalHealth(hp: Pools): number {
    return PART_ORDER.reduce((sum, part) => sum + hp[part], 0);
}

export function isDead(hp: Pools): boolean {
    for (const part of VITAL_PARTS) if (hp[part] <= 0) return true;
    return false;
}

/** Apply post-gear damage. An already depleted part passes the entire hit on. */
export function applyBodyDamage(before: Pools, bone: string, damage: number): Pools {
    const hit = resolveBone(bone);
    const { part } = hit;
    if (!Object.hasOwn(before, part)) throw new Error(`Unknown hit bone: ${bone}`);
    const after = { ...before, [part]: Math.max(0, before[part] - damage) };
    const overflow = scaledOverflow(hit, damage - before[part]);
    if (!overflow) return after;

    // Distribute once in proportion to current HP, before rounding any pool.
    const remaining = totalHealth(after);
    if (!remaining) return after;
    const fraction = 1 - overflow / remaining;
    for (const pool of PART_ORDER) {
        const value = after[pool] * fraction;
        after[pool] = value < 0.5 ? 0 : value;
    }
    return after;
}
