/**
 * Improved Type definitions for Combat Simulator
 * Aligns with actual game data structure
 */

import {
    Ammunition,
    AnyItem,
    Armor, Attachment, Backpack,
    Bandage,
    BodyArmor, Container, Drink,
    FaceShield, Food, Grenade, Grip,
    Helmet, Holster,
    Item, Keys, LimbRestore, Magazine,
    Medicine, Misc, NightVision, Painkiller, Paint, Provisions, Rail, Sight, Stim, Suppressor, Syringe,
    TacticalAttachment, TaskItem,
    Weapon
} from "@/types/items";

// Display modes for the simulator
export type DisplayMode = 'ttk' | 'stk' | 'ctk';
export function isDisplayMode(mode: string | null): mode is DisplayMode {
    return !!mode && ['ttk', 'stk', 'ctk'].includes(mode)
}

export type SortBy = 'ttk' | 'stk' | 'ctk';

// Attacker colors for visual distinction
export const ATTACKER_COLORS: {
    [key: string]: {
        name: string;
        hex: string;
        class: string;
    };
} = {
    "0": {name: 'Alpha', hex: '#00D9FF', class: 'text-cyan-400'},      // Cyan
    "1": {name: 'Bravo', hex: '#FF6B6B', class: 'text-rose-400'},     // Rose
    "2": {name: 'Charlie', hex: '#4ECDC4', class: 'text-teal-400'},   // Teal
    "3": {name: 'Delta', hex: '#FFE66D', class: 'text-amber-300'}      // Amber
} as const;

// Attacker setup configuration
export interface AttackerSetup {
    id: string;
    weapon: Weapon | null;
    ammo: Ammunition | null;
}

// Defender setup configuration
export interface DefenderSetup {
    bodyArmor: BodyArmor | null;
    bodyArmorDurability: number; // 0-100%
    helmet: Helmet | null;
    helmetDurability: number; // 0-100%
    faceShield: FaceShield | null;
    /**
     * Where the shot comes from, in degrees around the target: 0 is dead ahead, 90 is its flank,
     * 180 is its back. Used only by the vest wedge test (`isZoneCoveredAtAngle`), which is
     * two-sided, so 0 and 180 behave identically. Optional; absent means frontal.
     */
    engagementAngle?: number;
}

export interface ShotResult {
    isPenetrating: boolean;
    damageToBodyPart: number;
    damageToArmor: number;
    penetrationChance: number;
    /**
     * The class the plate was actually rating when this shot met it — `armorClass` scaled by the
     * durability it had left, which is the number `GetIsPenetrated` reads.
     *
     * Returned rather than re-derived by a caller. `effectiveArmorClass` exists for display and
     * would give the same answer, but only if the caller reconstructs the pre-shot durability, uses
     * the *zone's* class rather than the item's headline, and reads the curve off the right piece.
     * Three chances to drift from the model for a number the shot path already holds. `0` where no
     * armour covered the hit, which is an absence, not a rating.
     */
    effectiveArmorClass: number;
}

export interface ShotResultWithLeftovers extends ShotResult {
    /** HP in the struck pool just before this hit, before any overflow to other pools. */
    partHpBefore: number;
    remainingArmorDurability: number;
    remainingHp: number;
}

export interface CombatSimulationResult {
    /** A run can end on the final allowed shot with or without a kill. */
    killed: boolean;
    shotsToKill: number;
    finalArmorDurability: number;
    totalDamageDealt: number;
    shots: ShotResultWithLeftovers[];
}

// Combat simulation state
export interface CombatSimulation {
    attackers: AttackerSetup[];
    defender: DefenderSetup;
    range: number; // in meters
    displayMode: DisplayMode;
    sortBy: SortBy;
}

// Detailed damage calculation result
export interface DamageCalculationResult {
    penetrationChance: number;
    penetratingDamage: number;
    bluntDamage: number;
    totalDamage: number;
    isPenetrating: boolean;
    fragmentationChance?: number;
    bleedDamage?: number;
}

// Zone-specific calculation result
export interface ZoneCalculation extends CombatSimulationResult {
    zoneId: string;
    bodyPartId: string;
    ttk: number;
    costToKill: number;
    isProtected: boolean;
    armorClass: number;
    fragmentationDamage?: number;
    bleedDamagePerSecond?: number;
    // Statistical data for probability distribution
    averagePenetrationChance?: number;
    stkDistribution?: { shots: number; probability: number }[];
}

// Summary statistics for an attacker
export interface AttackerSummary {
    attackerId: string;
    bestZone: {
        zoneId: string;
        ttk: number;
    };
    worstZone: {
        zoneId: string;
        ttk: number;
    };
    averageTTK: number;
    totalCost: number;
    viableZones: number;
}

// Range preset for quick selection
export interface RangePreset {
    name: string;
    value: number;
    description: string;
}

export const RANGE_VALUES = [0, 60, 120, 240, 480];

export const RANGE_PRESETS: RangePreset[] = [
    {name: 'CQB', value: RANGE_VALUES[0], description: 'Close quarters combat'},
    {name: 'Short', value: RANGE_VALUES[1], description: 'Short range engagement'},
    {name: 'Medium', value: RANGE_VALUES[2], description: 'Medium range combat'},
    {name: 'Long', value: RANGE_VALUES[3], description: 'Long range engagement'},
    {name: 'Sniper', value: RANGE_VALUES[4], description: 'Extreme range sniping'}
];

// Type guards with improved checks
export function isAnyItem(item: Item): item is AnyItem {
    return isWeapon(item) || isAmmunition(item) || isGrenade(item) || isArmor(item) || isNightVision(item) || isBackpack(item) || isHolster(item) || isMedicine(item) || isAttachment(item) || isMisc(item) || isProvisions(item) || isKeys(item) || isTaskItem(item)
        || isContainer(item) || isPaint(item);
}

export function isContainer(item: Item): item is Container {
    return item.category === 'containers';
}

export function isPaint(item: Item): item is Paint {
    return item.category === 'paints';
}

export function isWeapon(item: Item): item is Weapon {
    return item.category === 'weapons'
}

export function isAmmunition(item: Item): item is Ammunition {
    return item.category === 'ammo'
}

// Check if weapon and ammo are compatible
export function areWeaponAmmoCompatible(weapon: Weapon | null, ammo: Ammunition | null): boolean {
    if (!weapon || !ammo) return false;
    return weapon.stats.caliber === ammo.stats.caliber;
}

export function isAttachment(item: Item): item is Attachment {
    return item.category === 'attachments'
}

export function isMagazine(item: Item): item is Magazine {
    return isAttachment(item) && item.subcategory === 'Magazines'
}

export function isSight(item: Item): item is Sight {
    return isAttachment(item) && item.subcategory === 'Sights'
}

export function isCompensator(item: Item): item is Sight {
    return isAttachment(item) && item.subcategory === 'Compensators'
}

export function isSuppressor(item: Item): item is Suppressor {
    return isAttachment(item) && item.subcategory === 'Suppressors'
}

export function isGrip(item: Item): item is Grip {
    return isAttachment(item) && item.subcategory === 'Grips'
}

export function isTactical(item: Item): item is TacticalAttachment {
    return isAttachment(item) && item.subcategory === 'Tactical'
}

export function isRail(item: Item): item is Rail {
    return isAttachment(item) && item.subcategory === 'Rails'
}

export function isGrenade(item: Item): item is Grenade {
    return item.category === 'grenades'
}

export function isArmor(item: Item): item is Armor {
    return (item.category === 'gear') &&
    (item.subcategory === 'Body Armor' || item.subcategory === 'Helmets' || isFaceShield(item))
}

export function isBodyArmor(item: Item): item is BodyArmor {
    return (item.category === 'gear') &&
    (item.subcategory === 'Body Armor')
}

export function isHelmet(item: Item): item is Helmet {
    return (item.category === 'gear') &&
    item.subcategory === 'Helmets'
}

/** Face shields and goggles - one protection model, two curated shelves. */
export function isFaceShield(item: Item): item is FaceShield {
    return (item.category === 'gear') &&
    (item.subcategory === 'Face Shields' || item.subcategory === 'Eye Protection')
}

/**
 * Night-vision devices ship alongside face shields but carry no protection model, so they are
 * deliberately *not* armour - `isArmor` and `isFaceShield` both reject them.
 */
export function isNightVision(item: Item): item is NightVision {
    return (item.category === 'gear') &&
        item.subcategory === 'Night Vision'
}

/** Helmets and face shields: the gear that protects through cone regions. */
export function isHeadProtection(item: Item): item is Helmet | FaceShield {
    return isHelmet(item) || isFaceShield(item)
}

export function isBackpack(item: Item): item is Backpack {
    return (item.category === 'gear') &&
        item.subcategory === 'Backpacks'
}

export function isHolster(item: Item): item is Holster {
    return (item.category === 'gear') &&
        item.subcategory === 'Holsters'
}


export function isMedicine(item: Item): item is Medicine {
    return (item.category === 'medicine')
}

export function isBandage(item: Item): item is Bandage {
    return (item.category === 'medicine') &&
    item.subcategory === 'Bandages'
}

export function isStim(item: Item): item is Stim {
    return (item.category === 'medicine') &&
    item.subcategory === 'Stims'
}

export function isSyringe(item: Item): item is Syringe {
    return (item.category === 'medicine') &&
    item.subcategory === 'Syringes'
}

export function isLimbRestore(item: Item): item is LimbRestore {
    return (item.category === 'medicine') &&
    item.subcategory === 'Suturing Tools'
}

export function isPainkiller(item: Item): item is Painkiller {
    return (item.category === 'medicine') &&
    item.subcategory === 'Painkillers'
}

export function isProvisions(item: Item): item is Provisions {
    return item.category === 'provisions';
}

export function isDrink(item: Item): item is Drink {
    return item.category === 'provisions' && item.subcategory === 'Drinks';
}

export function isFood(item: Item): item is Food {
    return item.category === 'provisions' && item.subcategory === 'Food';
}

export function isTaskItem(item: Item): item is TaskItem {
    return item.category === 'task-items';
}

export function isKeys(item: Item): item is Keys {
    return (item.category === 'keys')
}

export function isMisc(item: Item): item is Misc {
    return (item.category === 'misc')
}

// Display mode labels
export const DISPLAY_MODE_LABELS = {
    ttk: 'Time to Kill',
    stk: 'Shots to Kill',
    ctk: 'Cost to Kill'
} as const;

// Sort options labels
export const SORT_BY_LABELS = {
    ttk: 'Fastest TTK',
    stk: 'Highest Damage',
    ctk: 'Cost Efficiency'
} as const;
