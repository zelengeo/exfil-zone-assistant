import type { ReactNode } from 'react';
import { ExternalLink } from 'lucide-react';

import { PIP_LABELS } from '@/lib/protection/summary';
import { explainShot, STOPPED_DAMAGE_FACTOR } from '../utils/damage-calculations';
import { overflowMultiplier, scaledOverflow } from '../utils/health';
import type { Loadout } from '../utils/loadout';
import { ammoProperties, armorProperties } from '../utils/props';
import { chanceLabel, shotFigures, type ZoneOutcome } from '../utils/scenario';
import { damageGuideHref } from '../utils/shot-link';

const pools: Readonly<Record<string, string>> = PIP_LABELS;
const factor = (value: number) => Number(value.toFixed(3));
const amount = (value: number) => value.toFixed(1);

function Calculation({ title, result, summary, children }: {
    title: string;
    result: string;
    summary: ReactNode;
    children: ReactNode;
}) {
    return (
        <section className="space-y-1 py-2 @md:py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <h3 className="flex items-baseline gap-2 font-display text-base font-semibold uppercase text-ink-200">
                    {title}
                    <span className="font-mono font-medium text-ink-hi tabular">{result}</span>
                </h3>
                <span className="text-[13px] text-ink-400 @md:text-sm">{summary}</span>
            </div>
            {children}
        </section>
    );
}

interface ShotBreakdownProps {
    outcome: ZoneOutcome;
    loadout: Loadout;
    range: number;
    index: number;
}

/** Only an open row requests the guide's derivation. HP and wear come from the actual sequence. */
export default function ShotBreakdown({ outcome, loadout, range, index }: ShotBreakdownProps) {
    if (!loadout.ammo) return null;
    const { zone } = outcome;
    const { shot, hpBefore, hpLost, durabilityBefore, wear, active } = shotFigures(outcome, index);
    const ammo = ammoProperties(loadout.ammo);
    // Without published durability we can show the impact, but cannot infer a fresh plate.
    const gear = durabilityBefore === null ? null : armorProperties(zone.armour);
    const { rangeDamage, rangePenetration, firePower, baseDamage, armour } = explainShot(
        ammo, gear, durabilityBefore, loadout.build.sim.firingPower, zone.scalar, range,
    );
    const incoming = shot.damageToBodyPart;
    const through = shot.isPenetrating;
    const pool = pools[zone.part] ?? zone.label;
    const sharesChestHp = zone.bone === 'pelvis' || zone.bone === 'spine_02';
    const retained = armour && through ? armour.through.scalar : null;
    const hasArmourStep = !!zone.armour && retained !== 1;
    const direct = Math.min(shot.partHpBefore, incoming);
    const excess = incoming - direct;
    const overflow = scaledOverflow(zone.bone, excess);
    const uncapped = direct + overflow;
    const pelletCount = ammo.pellets || 1;
    const atRange = range > 0 && (pelletCount > 1 || factor(rangeDamage) !== ammo.damage);
    const wearFactor = through ? ammo.protectionGearPenetratedDamageScale : ammo.protectionGearBluntDamageScale;

    return (
        <div className="divide-y divide-line-800 ps-2 font-sans text-sm leading-5 text-pretty text-ink-300 @md:ps-3 [&_b]:font-mono [&_b]:font-normal [&_b]:text-ink-100 [&_b]:tabular">
            <Calculation title="HP lost" result={amount(hpLost)}
                         summary={<>Body HP <b>{amount(hpBefore)} → {amount(shot.remainingHp)}</b></>}>
                {atRange && (
                    <p>
                        <b>{ammo.damage}{pelletCount > 1 && ` × ${pelletCount}`}</b> listed damage
                        {' '}→ <b>{factor(rangeDamage)}</b> at {range} m
                    </p>
                )}
                <p>
                    {range === 0 && pelletCount > 1
                        ? <><b>{ammo.damage}</b> per pellet × <b>{pelletCount}</b> pellets</>
                        : <><b>{factor(rangeDamage)}</b> {range ? `at ${range} m` : 'ammo damage'}</>}
                    {' '}× <b>{factor(firePower)}</b> firing power <span className="whitespace-nowrap">× <b>{zone.scalar}</b> zone</span>
                    {' '}<span className="whitespace-nowrap">→ <b>{amount(baseDamage)}</b> {hasArmourStep ? 'impact' : 'incoming'}</span>
                </p>
                {gear && !through && (
                    <p>
                        <b>{amount(baseDamage)}</b> × <b>{factor(ammo.bluntDamageScale)}</b> round
                        {' '}× <b>{factor(gear.bluntDamageScalar)}</b> armour × <b>{STOPPED_DAMAGE_FACTOR}</b> stop
                        {' '}<span className="whitespace-nowrap">→ <b>{amount(incoming)}</b> blunt damage</span>
                    </p>
                )}
                {retained !== null && retained !== 1 && (
                    <p>
                        <b>{amount(baseDamage)}</b> × <b>{Number((retained * 100).toFixed(1))}%</b> retained
                        {' '}<span className="whitespace-nowrap">→ <b>{amount(incoming)}</b> incoming</span>
                    </p>
                )}
                {zone.armour && !gear && (
                    <p>Incoming damage <b>{amount(incoming)}</b>. No durability data to verify the armour calculation.</p>
                )}
                {sharesChestHp && <p>{zone.label} hits use {pool.toLowerCase()} HP.</p>}
                {overflow > 0 ? (
                    <>
                        <p>
                            {direct > 0
                                ? <>The {pool.toLowerCase()} had <b>{amount(direct)}</b> HP left. Other parts share the excess.</>
                                : <>The {pool.toLowerCase()} was out of HP. The whole hit overflows to other parts.</>}
                        </p>
                        <p>
                            {direct > 0 && <><b>{amount(direct)}</b> direct + </>}
                            <b>{amount(excess)}</b> overflow × <b>{overflowMultiplier(zone.bone)}</b>
                            {' '}<span className="whitespace-nowrap">≈ <b>{amount(uncapped)}</b> damage</span>
                        </p>
                        {uncapped > hpBefore && <p>Only <b>{amount(hpBefore)}</b> body HP remained.</p>}
                        {hpLost > uncapped && amount(hpLost) !== amount(uncapped) && <p>After overflow, parts below 0.5 HP drop to zero.</p>}
                    </>
                ) : zone.vital && incoming >= shot.partHpBefore ? (
                    <p>The {pool.toLowerCase()} had <b>{amount(direct)}</b> HP left. Losing it is fatal.</p>
                ) : (
                    <p>{pool} HP <b>{amount(shot.partHpBefore)} → {amount(shot.partHpBefore - direct)}</b></p>
                )}
            </Calculation>

            {active && gear && armour && durabilityBefore !== null && wear !== null && (
                <>
                    <Calculation title="Penetration chance" result={chanceLabel(shot.penetrationChance)}
                                 summary={through ? 'Sim passes above 50%' : 'Sim stops at 50% or less'}>
                        <p>
                            Effective class <b>{factor(shot.effectiveArmorClass)}</b>
                            {' '}<span className="whitespace-nowrap">− <b>{factor(rangePenetration)}</b> penetration</span>
                            {range > 0 && ` at ${range} m`}
                            {' '}<span className="whitespace-nowrap">→ <b>{factor(armour.delta)}</b> gap</span>
                        </p>
                        <p>
                            The armour’s curve gives <b>{chanceLabel(shot.penetrationChance)}</b> at this gap.
                            {retained === null ? ' The game rolls per hit.' : retained === 1
                                ? ' The round keeps its full damage.'
                                : ' A separate curve sets the damage retained.'}
                        </p>
                    </Calculation>

                    <Calculation title="Armour wear" result={amount(wear)}
                                 summary={<>Durability <b>{amount(durabilityBefore)} → {amount(shot.remainingArmorDurability)}</b></>}>
                        <p>
                            <b>{amount(baseDamage)}</b> impact × <b>{factor(gear.durabilityDamageScalar)}</b> armour
                            {' '}<span className="whitespace-nowrap">× <b>{factor(wearFactor)}</b> ammo ({through ? 'through' : 'stopped'})</span>
                            {' '}<span className="whitespace-nowrap">→ <b>{amount(shot.damageToArmor)}</b> wear</span>
                        </p>
                        {shot.damageToArmor > durabilityBefore && (
                            <p>Only <b>{amount(durabilityBefore)}</b> durability remained.</p>
                        )}
                    </Calculation>
                </>
            )}
            {durabilityBefore === 0 && (
                <p className="py-2">Broken armour skips the penetration roll and takes no wear.</p>
            )}
            <a
                href={damageGuideHref(zone, loadout, range, durabilityBefore)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-11 w-fit items-center gap-1 text-ink-200 underline underline-offset-4 hover:text-ink-hi"
            >
                Damage calculation · Shot {index + 1} before HP limits
                <ExternalLink size={14} aria-hidden="true" />
            </a>
        </div>
    );
}
