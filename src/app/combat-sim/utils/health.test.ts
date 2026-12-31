import { describe, expect, it } from 'vitest';
import { PART_HP, TOTAL_HP } from '@/lib/protection/bodyModel';
import { applyBodyDamage, isDead, overflowMultiplier, scaledOverflow, totalHealth } from './health';

describe('damage after armour', () => {
    it.each([
        ['upperarm_l', 60, 1.25], ['lowerarm_r', 60, 1.25],
        ['thigh_r', 65, 0.7], ['calf_r', 65, 0.85],
        ['pelvis', 70, 1.4], ['spine_01', 70, 1.4],
    ] as const)('scales only the excess on %s', (bone, hp, scale) => {
        expect(overflowMultiplier(bone)).toBe(scale);
        expect(scaledOverflow(bone, 10)).toBeCloseTo(10 * scale);
        const after = applyBodyDamage(PART_HP, bone, hp + 10);
        expect(totalHealth(after)).toBeCloseTo(TOTAL_HP - hp - 10 * scale);
        expect(isDead(after)).toBe(false);
    });

    it('reports the scaled excess before the remaining HP limits the loss', () => {
        expect(scaledOverflow('spine_01', -1)).toBe(0);
        expect(scaledOverflow('head', 64)).toBe(0);
        expect(scaledOverflow('calf_l', 900)).toBeCloseTo(765);
    });

    it('uses current shares, skips depleted pools and leaves the input intact', () => {
        const before: typeof PART_HP = { ...PART_HP, LeftArm: 0, RightArm: 0, UpperChest: 70 };
        const after = applyBodyDamage(before, 'lowerarm_l', 20);
        expect(totalHealth(before) - totalHealth(after)).toBeCloseTo(25);
        expect(after.UpperChest).toBeCloseTo(2 * after.Head);
        expect(after.RightArm).toBe(0);
        expect(before.Head).toBe(35);
    });

    it('checks both vitals after redistribution and snaps below half an HP', () => {
        const before = { ...PART_HP, Head: 0.6, LeftLeg: 0 };
        expect(isDead(applyBodyDamage(before, 'calf_l', 100))).toBe(true);
        expect(isDead(applyBodyDamage(PART_HP, 'spine_02', 85))).toBe(true);
        expect(overflowMultiplier('head')).toBe(0);
        expect(totalHealth(applyBodyDamage(PART_HP, 'head', 99))).toBe(TOTAL_HP - 35);
        expect(totalHealth(applyBodyDamage(before, 'calf_l', 900))).toBe(0);
    });
});
