/**
 * The shot model, pinned at the points where it has been wrong before.
 *
 * Everything runs with `applyRandom` off and the penetration roll overridden, so a failure here is
 * the model changing rather than a die landing differently.
 *
 * The fixture carries ballistic curves because every one of the published rounds does. Two things
 * follow that are easy to get wrong when reading the code cold: the curve is keyed in centimetres,
 * and past point blank it supplies the damage outright rather than scaling the round's own figure.
 */
import { describe, expect, it } from 'vitest';
import { calculateShotDamage, explainShot, simulateCombat } from '@/app/combat-sim/utils/damage-calculations';
import { CALIBERS, type AmmoProperties, type ArmorProperties, type CurvePoint } from '@/types/items';

/** A straight line between the given points — enough to make a lookup predictable. */
const linear = (points: readonly (readonly [number, number])[]): CurvePoint[] =>
    points.map(([time, value]) => ({
        interpMode: 'linear' as const,
        tangentMode: 'auto' as const,
        time,
        value,
        arriveTangent: 0,
        leaveTangent: 0,
    }));

/** 100 damage at the muzzle falling to 50 at 500 m; the x axis is centimetres. */
const DAMAGE_OVER_DISTANCE = linear([[0, 100], [50_000, 50]]);

const ammo = (extra: Partial<AmmoProperties> = {}): AmmoProperties => ({
    damage: 100,
    penetration: 30,
    caliber: CALIBERS[0],
    bluntDamageScale: 0.2,
    bleedingChance: 0,
    protectionGearPenetratedDamageScale: 1,
    protectionGearBluntDamageScale: 1,
    muzzleVelocity: 800,
    ballisticCurves: {
        damageOverDistance: DAMAGE_OVER_DISTANCE,
        penetrationPowerOverDistance: linear([[0, 30], [50_000, 15]]),
    },
    ...extra,
});

const armor = (extra: Partial<ArmorProperties> = {}): ArmorProperties => ({
    armorClass: 4,
    maxDurability: 100,
    currentDurability: 100,
    durabilityDamageScalar: 1,
    bluntDamageScalar: 1,
    penetrationChanceCurve: linear([[-10, 1], [10, 0]]),
    penetrationDamageScalarCurve: linear([[-2, 1], [0, 0.5]]),
    antiPenetrationDurabilityScalarCurve: linear([[0, 1], [100, 1]]),
    ...extra,
});

/** Firing power of 0.5 makes the scalar exactly 1, so it drops out of the arithmetic. */
const NEUTRAL_FIRING_POWER = 0.5;

const unarmoured = (over: { range?: number; modifier?: number; round?: AmmoProperties } = {}) =>
    calculateShotDamage(
        over.round ?? ammo(),
        null,
        null,
        NEUTRAL_FIRING_POWER,
        over.modifier ?? 1,
        over.range ?? 0,
    );

describe('range samples from older catalogues', () => {
    it.each([60, 120, 240, 480])('uses both current curves at %i m', range => {
        const stale = { '60m': 1, '120m': 1, '240m': 1, '480m': 1 };
        const round = ammo({ damageAtRange: stale, penetrationAtRange: stale });
        const shot = explainShot(round, null, null, NEUTRAL_FIRING_POWER, 1, range);
        expect(shot.rangeDamage).toBeCloseTo(100 - range * 0.1);
        expect(shot.rangePenetration).toBeCloseTo(30 - range * 0.03);
        expect(unarmoured({ range, round }).damageToBodyPart).toBeCloseTo(shot.rangeDamage);
    });
});

describe('an unarmoured hit at point blank', () => {
    // Range zero short-circuits ahead of the curve and uses the round's own damage.
    it('lands the round its full damage', () => {
        expect(unarmoured().damageToBodyPart).toBeCloseTo(100);
    });

    it('counts every pellet of a buckshot round', () => {
        expect(unarmoured({ round: ammo({ pellets: 8, damage: 10 }) }).damageToBodyPart)
            .toBeCloseTo(80);
    });

    it('scales by the body-part modifier', () => {
        expect(unarmoured({ modifier: 2 }).damageToBodyPart).toBeCloseTo(200);
    });

    it('applies firing power once, as 0.9 + 0.2 * fp', () => {
        const shot = calculateShotDamage(ammo(), null, null, 1, 1, 0);

        expect(shot.damageToBodyPart).toBeCloseTo(110);
    });

    it('never penetrates armour that is not there, and never damages it', () => {
        const shot = unarmoured();

        expect(shot.damageToArmor).toBe(0);
        expect(shot.damageToBodyPart).toBeGreaterThan(0);
    });
});

describe('range falloff', () => {
    it('reads the curve in centimetres', () => {
        // 100 m is 10 000 curve units, a fifth of the way down a line from 100 to 50.
        expect(unarmoured({ range: 100 }).damageToBodyPart).toBeCloseTo(90);
        expect(unarmoured({ range: 500 }).damageToBodyPart).toBeCloseTo(50);
    });

    it('falls off further out', () => {
        const near = unarmoured({ range: 100 }).damageToBodyPart;
        const far = unarmoured({ range: 500 }).damageToBodyPart;

        expect(far).toBeLessThan(near);
        expect(near).toBeLessThan(unarmoured({ range: 0 }).damageToBodyPart);
    });

    it('holds at the end of the curve rather than running on down', () => {
        expect(unarmoured({ range: 5_000 }).damageToBodyPart).toBeCloseTo(50);
        expect(unarmoured({ range: 100_000 }).damageToBodyPart).toBeCloseTo(50);
    });

    it('never returns a negative figure', () => {
        for (const range of [0, 50, 250, 1_000, 10_000]) {
            expect(unarmoured({ range }).damageToBodyPart).toBeGreaterThanOrEqual(0);
        }
    });

    it('still scales the curve figure by the body-part modifier', () => {
        expect(unarmoured({ range: 500, modifier: 2 }).damageToBodyPart).toBeCloseTo(100);
    });
});

describe('an armoured hit', () => {
    const shoot = (override: boolean, plate = armor()) =>
        calculateShotDamage(ammo(), plate, plate.maxDurability, NEUTRAL_FIRING_POWER, 1, 0, override);

    it('reports the roll it was told to take', () => {
        expect(shoot(true).isPenetrating).toBe(true);
        expect(shoot(false).isPenetrating).toBe(false);
    });

    it('lets less through when the plate holds than when it does not', () => {
        expect(shoot(false).damageToBodyPart).toBeLessThan(shoot(true).damageToBodyPart);
    });

    it('costs the plate durability either way', () => {
        expect(shoot(true).damageToArmor).toBeGreaterThan(0);
        expect(shoot(false).damageToArmor).toBeGreaterThan(0);
    });

    it('keeps a stopped round under what the same round does to bare flesh', () => {
        expect(shoot(false).damageToBodyPart).toBeLessThan(unarmoured().damageToBodyPart);
    });

    it('applies power once to a penetration and its wear', () => {
        const plate = armor({
            penetrationDamageScalarCurve: linear([[-2, 1], [10, 1]]),
            durabilityDamageScalar: 1,
        });
        const shot = calculateShotDamage(ammo(), plate, 100, 1, 1, 0, true);

        expect(shot.damageToBodyPart).toBeCloseTo(100 * 1.1);
        expect(shot.damageToArmor).toBeCloseTo(100 * 1.1);
    });

    it('matches the 5.56 FMJ Soft Armor stop without increasing wear', () => {
        const round = ammo({ damage: 62, bluntDamageScale: 0.172, protectionGearBluntDamageScale: 0.435 });
        const vest = armor({ durabilityDamageScalar: 0.7, bluntDamageScalar: 0.7 });
        const shot = calculateShotDamage(round, vest, 100, 0.65, 1, 0, false);
        expect(shot.damageToBodyPart).toBeCloseTo(9.610931, 4);
        expect(shot.damageToArmor).toBeCloseTo(19.445366, 4);
        expect(explainShot(round, vest, 100, 0.65, 1, 0).armour!.stopped.scalar)
            .toBeCloseTo(0.172 * 0.7 * 1.25);
    });

    it('matches the incoming MK318 upper-chest penetration at 103%', () => {
        const round = ammo({ damage: 56, protectionGearPenetratedDamageScale: 0.675 });
        const vest = armor({ armorClass: 2, durabilityDamageScalar: 0.45 });
        const shot = calculateShotDamage(round, vest, 70, 0.65, 1, 0, true);
        expect(shot.damageToBodyPart).toBeCloseTo(57.68, 4);
        expect(shot.damageToArmor).toBeCloseTo(17.520302, 4);
    });

    it('matches the 101% MP5 and JPC lower-chest scenario', () => {
        const round = ammo({ damage: 58, bluntDamageScale: 0.147, protectionGearBluntDamageScale: 0.379 });
        const vest = armor({ durabilityDamageScalar: 0.25, bluntDamageScalar: 0.5 });
        const shot = calculateShotDamage(round, vest, 90.276123, 0.55, 0.8, 0, false);
        expect(shot.damageToBodyPart).toBeCloseTo(4.305634, 4);
        expect(shot.damageToArmor).toBeCloseTo(4.440361, 4);
    });

    it('explains the same shot it resolves', () => {
        /*
         * The one thing that can go wrong with `explainShot`: it drifting from the shot path it
         * describes. A guide printing a derivation that lands somewhere other than the simulator
         * would be wrong *plausibly*, which is worse than wrong loudly. So both branches of the
         * explanation are pinned to what `calculateShotDamage` returns when told to take them.
         */
        const plate = armor();
        const explained = explainShot(ammo(), plate, plate.maxDurability, NEUTRAL_FIRING_POWER, 1, 0);

        expect(explained.armour).not.toBeNull();
        for (const [key, through] of [['stopped', false], ['through', true]] as const) {
            const shot = calculateShotDamage(
                ammo(), plate, plate.maxDurability, NEUTRAL_FIRING_POWER, 1, 0, through);
            expect(explained.armour![key].damage).toBeCloseTo(shot.damageToBodyPart);
            expect(explained.armour![key].durabilityLoss).toBeCloseTo(shot.damageToArmor);
        }
        expect(explained.armour!.penetrationChance).toBeCloseTo(shoot(true).penetrationChance);
        expect(explained.armour!.effectiveArmorClass).toBeCloseTo(shoot(true).effectiveArmorClass);
        expect(explained.bareDamage).toBeCloseTo(unarmoured().damageToBodyPart);
    });

    it('rewards beating the armour class, rather than truncating at parity', () => {
        // The scalar is read on `armourClass - penetration` clamped at -2. Clamping at 0 used to
        // throw away the whole region where good ammo outclasses good armour.
        const outclassed = calculateShotDamage(
            ammo({ penetration: 60 }), armor(), 100, NEUTRAL_FIRING_POWER, 1, 0, true,
        );
        const parity = calculateShotDamage(
            ammo({ penetration: 4 }), armor(), 100, NEUTRAL_FIRING_POWER, 1, 0, true,
        );

        expect(outclassed.damageToBodyPart).toBeGreaterThan(parity.damageToBodyPart);
    });
});

it('uses the depleted pool in subsequent aimed shots', () => {
    const run = (bone: string) => simulateCombat(ammo(), null, 0.5, { bone, scalar: 0.7 }, 0);
    const arm = run('upperarm_l');
    expect(arm.shots[0].remainingHp).toBeCloseTo(440 - 60 - 10 * 1.25);
    expect(arm.shots[1].remainingHp).toBeCloseTo(440 - 60 - 80 * 1.25);
    expect(arm.shotsToKill).toBeLessThan(run('thigh_l').shotsToKill);
});
