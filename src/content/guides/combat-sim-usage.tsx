import React from 'react';
import Link from 'next/link';
import { ArrowRight, Crosshair, Share2 } from 'lucide-react';

function GuideLink({ href, children }: { href: string; children: React.ReactNode }) {
    return (
        <Link href={href} className="inline-flex min-h-11 items-center gap-1 text-sm text-ember hover:underline">
            {children}
            <ArrowRight size={14} aria-hidden="true" />
        </Link>
    );
}

export default function CombatSimUsageGuide() {
    return (
        <div className="space-y-8">
            <section className="space-y-3">
                <p className="text-lg leading-relaxed text-ink-200">
                    How fast can you drop a target wearing a fresh vest? The Combat Simulator opens
                    on <strong>Body</strong>. Choose <strong>Shots to kill</strong> or{' '}
                    <strong>Time to kill</strong> (Shots or Time on narrow screens). Every zone on
                    the silhouette shows your choice. Time is in seconds from the first hit.
                    Tap a number to open the <strong>Shots</strong> tab and see what each round
                    did to the target and the armour.
                </p>
                <div className="border-s-2 border-info bg-steel-800 px-4 pt-4 pb-1">
                    <p className="text-ink-300">
                        Try the AK-74N and AKMN against the same 6B45 vest. The example opens in
                        Shots for loadout B at <strong>Mid chest</strong>. Find the first hit that gets
                        through. Lower the vest&rsquo;s durability and check again, then switch to
                        loadout A to see how the other round fares.
                    </p>
                    <GuideLink href="/combat-sim?a0w=weapon-ak74n-factory&amp;a0a=ammo-545x39-apv1&amp;a1w=weapon-akmn&amp;a1a=ammo-762x39-apv1&amp;da=armor-6b45&amp;dad=100&amp;r=0&amp;slot=1&amp;zone=capsule%3A2">
                        Open the two-loadout example
                    </GuideLink>
                </div>
            </section>

            <section className="space-y-4">
                <h2 className="text-2xl text-ink-100">Set up a shot</h2>
                <ol className="list-decimal space-y-3 ps-5 text-ink-300 marker:font-mono marker:text-info">
                    <li>
                        Open <strong>Weapon</strong> to search presets and saved builds by name or
                        calibre. Pick a weapon, choose a compatible round and press <strong>Use loadout</strong>.
                        To swap just the round, open <strong>Ammunition</strong> directly.
                    </li>
                    <li>
                        Under <strong>Target</strong>, choose body armour and a helmet. On a phone,
                        tap the target summary to expand it. Adjust each piece&rsquo;s starting durability.
                        A compatible face shield uses the helmet&rsquo;s durability percentage.
                    </li>
                    <li>
                        <strong>Body</strong> shows a standing target from the front. Compare a
                        zone marked as armoured with an exposed one. To switch zones, use the{' '}
                        <strong>Hit zone</strong> picker in Shots and Range &amp; spray.
                    </li>
                </ol>
                <p className="text-sm text-ink-400">
                    For a partly covered body zone, the simulator aims at the protected portion.
                    On the head, the percentages show how much the helmet shell, face shield or
                    exposed skin accounts for. Only readings present on this target appear.
                    Helmet and shield never stack on one hit.
                </p>
            </section>

            <section className="space-y-4 border border-line-700 bg-steel-800 p-4 sm:p-6">
                <div className="flex items-center gap-3">
                    <Crosshair className="shrink-0 text-info" size={22} aria-hidden="true" />
                    <h2 className="text-2xl text-ink-100">Read the shot sequence</h2>
                </div>
                <p className="text-ink-300">
                    <strong>Shots</strong> assumes every round lands in the selected zone at full
                    fire rate, with no reloads. The clock starts on the first hit, so a one-shot
                    kill takes zero seconds. The &infin; symbol means the target survived the shot limit.
                </p>
                <dl className="space-y-3 text-sm text-ink-300">
                    <div>
                        <dt className="font-semibold text-ink-100">Stopped or Through</dt>
                        <dd>
                            Against intact armour the simulator uses Through only when penetration
                            chance exceeds 50%. At exactly 50% it uses Stopped. The game rolls each
                            hit, so close matchups can go either way.
                        </dd>
                    </div>
                    <div>
                        <dt className="font-semibold text-ink-100">Open or Bypassed</dt>
                        <dd>
                            Open means the hit missed all protection. Bypassed means the piece ran
                            out of durability before this hit.
                        </dd>
                    </div>
                    <div>
                        <dt className="font-semibold text-ink-100">HP lost and Wear</dt>
                        <dd>
                            A stopped round can still cost the target HP and wear down the armour.
                            As effective class falls, the next round may get through. A hit can be
                            fatal with HP remaining elsewhere if the head or upper chest reaches zero.
                        </dd>
                    </div>
                </dl>
                <p className="text-ink-300">
                    Expand a row to check HP, durability, effective class and penetration chance.
                    For a long sequence, use <strong>Show all</strong> to see the last shot.
                    Follow <strong>Damage calculation</strong>{' '}
                    to open the <Link href="/guides/damage-model" className="text-ember hover:underline">Damage Model</Link>{' '}
                    with the round, zone, range, firing power and armour as it stood just before impact.
                </p>
            </section>

            <section className="space-y-3 text-ink-300">
                <h2 className="text-2xl text-ink-100">Compare up to four loadouts</h2>
                <p>
                    Use <strong>Add loadout</strong> to try another build or the same weapon with
                    different ammunition. <strong>Compare</strong> keeps the range and target fixed.
                    For each pair of limbs (upper arms, forearms, thighs or calves), the left and
                    right sides share a row only when they match for every loadout. If any loadout
                    gives different results, you&rsquo;ll see both sides. Choose a cell to inspect
                    that loadout and zone in Shots.
                </p>
                <p>
                    Open <strong>Range &amp; spray</strong> to adjust the range slider for all tabs.
                    The table compares distances for the selected zone. Pick a cell to open Shots
                    at that distance. Below the table, <strong>Best case</strong>{' '}
                    finds the fewest shots anywhere, while <strong>Aimed</strong> looks below the head.
                </p>
                <p>
                    The <strong>spray estimate</strong> starts at the upper chest of a standing target
                    seen from the front, regardless of your selected zone. It models recoil,
                    spread and misses. Check the hit rate and where the rounds landed to see why
                    the count differs from repeated aimed hits.
                </p>
                <p className="flex items-start gap-3 border-s-2 border-line-600 ps-4 text-sm text-ink-400">
                    <Share2 className="mt-1 shrink-0 text-info" size={16} aria-hidden="true" />
                    <span>
                        Select the cell you want someone else to inspect, then press <strong>Share setup</strong>{' '}
                        (<strong>Share</strong> on a phone). The link restores all loadouts, the active
                        slot, gear, durability, hit zone, range and tab. It also remembers whether
                        Body shows shots or time.
                    </span>
                </p>
            </section>

            <div className="flex flex-wrap gap-x-6">
                <GuideLink href="/combat-sim">Open Combat Simulator</GuideLink>
                <GuideLink href="/guides/armor-penetration-guide">Read armour tactics</GuideLink>
                <GuideLink href="/guides/ammo-selection-beginners">Choose ammunition</GuideLink>
            </div>
        </div>
    );
}
