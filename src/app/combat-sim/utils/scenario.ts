/**
 * One loadout against one defender at one range: the whole answer the page draws.
 *
 * Replaces `combat-calculations.ts`, which walked a hand-authored zone table and resolved armour by
 * matching zone *ids* against `protectiveData[].bodyPart`. Both jobs now belong upstream — the
 * zones come off the shipped collision model and the armour off `Is Protected`, in
 * `target-model.ts` — so what is left here is the loop over them, the three verdict tiers, and the
 * two derived figures the shot model does not produce.
 *
 * The engine is pure and synchronous. It is called from a `useMemo`, not an effect: the old hook
 * debounced its own calculation by 100 ms and then wrote the result into state, which is a
 * re-render either way and one frame later than necessary.
 */

import { TOTAL_HP } from '@/lib/protection/bodyModel';
import { armorClassLabel } from '@/lib/protection/armorClassScale';
import { cheapestOffer } from '@/lib/trade';
import { gradeFromStops, type Grade, type GradeStop } from '@/lib/quality/grade';
import { LIMB_TIERS, ZONE_GROUP_LABELS, ZONE_GROUP_PLURALS } from './target-model';
import type { ShotResultWithLeftovers } from './types';
import { simulateCombat } from './damage-calculations';
import { ammoProperties, armorProperties } from './props';
import { estimateSpray, type SprayEstimate } from './spray';
import { isReady, type Loadout } from './loadout';
import type { TargetModel, TargetZone, ZoneGroup } from './target-model';

/** A round of this build, landing on this zone, until the target is down. */
export interface ZoneOutcome {
    zone: TargetZone;
    /** Infinity when the target survives the safety limit — the round cannot do it. */
    shotsToKill: number;
    /** Seconds, from the first round to the last. One shot is instant. */
    ttk: number;
    /** EZD at the cheapest listed price for the round. */
    costToKill: number;
    /** The class actually resolved for this zone, 0 where nothing covers it. */
    armorClass: number;
    isProtected: boolean;
    /** Every shot, with the health and durability left after it — this is the shot ladder. */
    shots: ShotResultWithLeftovers[];
    finalArmorDurability: number;
    totalDamageDealt: number;
}

/**
 * Secondary readings for the Range & spray view.
 *
 * `bestCase` is the fewest rounds anywhere on the target, which is a head reading on essentially
 * every setup. `aimed` is the fewest rounds **off the head** — the honest recommendation, because
 * it is the shot a player can take repeatably. `spray` is the estimate.
 */
export interface Verdict {
    bestCase: ZoneOutcome | null;
    aimed: ZoneOutcome | null;
    spray: SprayEstimate | null;
}

export interface LoadoutOutcome {
    loadoutId: string;
    loadout: Loadout;
    /** Head readings first, then every other capsule, in the target model's order. */
    zones: ZoneOutcome[];
    head: ZoneOutcome[];
    body: ZoneOutcome[];
    byZoneId: Map<string, ZoneOutcome>;
    verdict: Verdict;
}

const HEAD_LABELS = { face: 'Face shield', shell: 'Helmet shell', open: 'Exposed head' };

/** Keep the hit zone legible beside the gear name, even on a narrow phone. */
export function zoneName(zone: TargetZone): string {
    return zone.short ? HEAD_LABELS[zone.short] : zone.label;
}

// A head percentage is the share of the head with this reading. On the body it
// measures coverage from the front, and the shot hits the plate if present.
export function protectionLabel({ zone, shots }: ZoneOutcome, compact = false) {
    const { armour, headShare, headZones } = zone;
    const details: string[] = [];
    if (armour && !armour.item.stats.maxDurability) {
        details.push('No durability data');
    } else if (armour) {
        details.push(armour.condition > 0 ? `Class ${armorClassLabel(shots[0].effectiveArmorClass)}` : 'Broken');
    }
    if (headShare !== undefined) {
        details.push(`${Math.round(headShare * 100)}% of head`);
        if (!compact && headZones) details.push(...headZones);
    } else if (armour) {
        details.push(`${Math.round(zone.covered * 100)}%${compact ? '' : ' covered'}`);
    }
    return details.join(' · ');
}

function sameReading(left?: ZoneOutcome, right?: ZoneOutcome): boolean {
    if (!left || !right) return false;
    const a = left.zone.armour;
    const b = right.zone.armour;
    return left.shotsToKill === right.shotsToKill && left.ttk === right.ttk
        && left.isProtected === right.isProtected && left.armorClass === right.armorClass
        && a?.item.id === b?.item.id && a?.condition === b?.condition && a?.blunt === b?.blunt
        && Math.round(left.zone.covered * 100) === Math.round(right.zone.covered * 100);
}

/** The picker checks the active loadout. Compare needs a match in every column.
 * A shared name keeps the exact side picked on Body or restored from a link. */
export function zoneSections(selected: LoadoutOutcome, selectedZoneId: string, outcomes = [selected]) {
    const row = (reading: ZoneOutcome) => ({ label: zoneName(reading.zone), reading });
    const body = (...groups: ZoneGroup[]) => groups.flatMap((group) => {
        const entries = selected.body.filter(({ zone }) => zone.group === group);
        if (group === 'chest' || group === 'pelvis') {
            // spine_03 down to spine_01, then pelvis. Never group by a shared HP pool.
            return entries.sort((a, b) => b.zone.bone.localeCompare(a.zone.bone)).map(row);
        }
        const [left, right] = entries.sort((a, b) => a.zone.label.localeCompare(b.zone.label));
        if (entries.length === 2 && outcomes.every(({ byZoneId }) =>
            sameReading(byZoneId.get(left.zone.id), byZoneId.get(right.zone.id)))) {
            return [{ label: ZONE_GROUP_LABELS[group], reading: right.zone.id === selectedZoneId ? right : left }];
        }
        return entries.map(row);
    });
    return [
        { name: 'Torso', entries: body('chest', 'pelvis') },
        { name: 'Head', entries: selected.head.map(row) },
        { name: 'Arms', entries: body('upperArm', 'forearm') },
        { name: 'Legs', entries: body('thigh', 'calf') },
    ];
}

/** Range comparisons already have a ready loadout. Simulate only the requested zone. */
export function outcomeFor(
    zone: TargetZone,
    loadout: Loadout,
    range: number,
): ZoneOutcome {
    const ammo = loadout.ammo!;
    const result = simulateCombat(
        ammoProperties(ammo),
        armorProperties(zone.armour),
        loadout.build.sim.firingPower,
        zone,
        range,
    );

    const shotsToKill = result.killed ? result.shotsToKill : Infinity;
    const interval = 60 / loadout.build.sim.fireRate;
    const price = cheapestOffer(ammo.stats)?.price ?? 0;

    return {
        zone,
        shotsToKill,
        ttk: shotsToKill === Infinity ? Infinity : (shotsToKill - 1) * interval,
        costToKill: shotsToKill === Infinity ? Infinity : shotsToKill * price,
        armorClass: zone.armour?.armorClass ?? 0,
        isProtected: zone.armour !== null,
        shots: result.shots,
        finalArmorDurability: result.finalArmorDurability,
        totalDamageDealt: result.totalDamageDealt,
    };
}

const fewest = (outcomes: ZoneOutcome[]): ZoneOutcome | null =>
    outcomes.reduce<ZoneOutcome | null>(
        (best, outcome) => (!best || outcome.shotsToKill < best.shotsToKill ? outcome : best),
        null,
    );

/** Run one loadout against the target. Returns null when the loadout has no round, or a wrong one. */
export function runScenario(
    loadout: Loadout,
    target: TargetModel,
    range: number,
): LoadoutOutcome | null {
    if (!isReady(loadout) || !loadout.ammo) return null;

    const head = target.head.map((zone) => outcomeFor(zone, loadout, range));
    const body = target.body.map((zone) => outcomeFor(zone, loadout, range));
    const zones = [...head, ...body];

    const byZoneId = new Map(zones.map((outcome) => [outcome.zone.id, outcome]));
    return {
        loadoutId: loadout.id,
        loadout,
        zones,
        head,
        body,
        byZoneId,
        verdict: {
            bestCase: fewest(zones),
            aimed: fewest(body),
            spray: estimateSpray({
                target,
                ammo: loadout.ammo,
                firingPower: loadout.build.sim.firingPower,
                fireRate: loadout.build.sim.fireRate,
                moa: loadout.build.sim.MOA,
                recoil: loadout.build.sim.recoilParameters,
                range,
            }),
        },
    };
}

/** Every ready loadout, in slot order. */
export function runScenarios(
    loadouts: Loadout[],
    target: TargetModel,
    range: number,
): LoadoutOutcome[] {
    return loadouts
        .map((loadout) => runScenario(loadout, target, range))
        .filter((outcome): outcome is LoadoutOutcome => outcome !== null);
}

// Four trigger patterns on the same grade scale used by Gunsmith and Items.
export const SHOTS_RAMP: readonly GradeStop[] = [
    { max: 1, label: 'tap' },
    { max: 3, label: 'burst' },
    { max: 9, label: 'spray' },
    { max: Infinity, label: 'mag dump' },
];

/**
 * The span a rung covers, as a key reads it: `1`, `2–3`, `4–9`, `10+`.
 *
 * Derived from the stops rather than written beside them, so moving a boundary cannot leave the
 * legend claiming the old one.
 */
export function shotsRangeLabel(index: number): string {
    const step = SHOTS_RAMP[index];
    const from = index === 0 ? 1 : SHOTS_RAMP[index - 1].max + 1;
    if (!Number.isFinite(step.max)) return `${from}+`;
    return from === step.max ? String(step.max) : `${from}–${step.max}`;
}

/** The shared grade for a shots-to-kill figure — the meter, the rung name and the colour. */
export function shotsGrade(shots: number): Grade {
    return gradeFromStops(shots, SHOTS_RAMP);
}


/**
 * What to call the aimed recommendation.
 *
 * "Left upper arm" is an arbitrary pick whenever its mirror — and often a thigh too — returns the
 * same number: `DETAIL_SCALAR` rates both upper limbs at 0.7 and both lower limbs at 0.5, so on a
 * bare target four capsules tie for the same recommendation and the reader is told to aim at one
 * of them for no reason.
 *
 * The set is measured, never assumed. Only zones that **actually return the same figure** are
 * folded into one name, so a vest that reaches a shoulder and not a thigh breaks the tie and the
 * verdict goes back to naming the single zone that wins. That is the same rule as the body figure's
 * separate readings: a shared name is only honest where the readings behind it agree.
 */
export function aimedZoneLabel(aimed: ZoneOutcome, body: ZoneOutcome[]): string {
    const tied = body.filter((entry) => entry.shotsToKill === aimed.shotsToKill);
    if (tied.length < 2) return aimed.zone.label.toLowerCase();

    const groups = new Set(tied.map((entry) => entry.zone.group));

    // A whole tier only earns its name when every group in it ties, and nothing outside it does.
    for (const tier of LIMB_TIERS) {
        if (groups.size !== tier.groups.length) continue;
        if (tier.groups.every((group) => groups.has(group))) return tier.label;
    }

    // Otherwise name the winner's own group, which every tying member of it shares.
    return ZONE_GROUP_PLURALS[aimed.zone.group];
}

/** `∞` for a round that cannot do it, which is a real answer and reads better than a blank. */
export function formatShots(shots: number): string {
    return Number.isFinite(shots) ? String(shots) : '∞';
}

export function formatSeconds(seconds: number): string {
    return Number.isFinite(seconds) ? `${seconds.toFixed(2)}s` : '∞';
}

// Don't round either side of the model's strict > 50% decision to the other.
export function chanceLabel(chance: number): string {
    if (chance > 0 && chance < 0.005) return '<1%';
    if (chance < 1 && chance >= 0.995) return '>99%';
    if (chance > 0.5 && chance < 0.505) return '>50%';
    if (chance < 0.5 && chance > 0.495) return '<50%';
    return `${Math.round(chance * 100)}%`;
}

/** Keep the row and its expanded calculation on the same pre-hit balances. */
export function shotFigures({ zone, shots }: ZoneOutcome, index: number) {
    const shot = shots[index];
    const previous = shots[index - 1];
    const hpBefore = previous?.remainingHp ?? TOTAL_HP;
    const maxDurability = zone.armour?.item.stats.maxDurability;
    const durabilityBefore = zone.armour && maxDurability
        ? previous?.remainingArmorDurability ?? zone.armour.condition * maxDurability
        : null;
    // Unknown durability is different from a broken piece. Only a known zero bypasses it.
    const active = zone.armour !== null && durabilityBefore !== 0;
    return {
        shot, hpBefore, maxDurability, durabilityBefore, active,
        hpLost: hpBefore - shot.remainingHp,
        wear: durabilityBefore === null ? null : durabilityBefore - shot.remainingArmorDurability,
    };
}
