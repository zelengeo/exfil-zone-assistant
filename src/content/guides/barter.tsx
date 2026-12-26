import { ChevronRight } from 'lucide-react';
import Link from 'next/link';

import { getCategoryById } from '@/types/items';
import { offerGates } from '@/lib/gates';
import { buildBarterIndex, offersByLevel } from '@/lib/trade';
import { fetchItemsData } from '@/services/ItemService';
import { GAME_VERSION } from '@/config/gameVersion';
import { WIPE_PERIODS } from '@/app/guides/utils/wipeTimeline';
import ItemChip, { type ItemRef } from '@/components/items/ItemChip';
import ItemIcon from '@/components/items/ItemIcon';
import BarterCosts from '@/components/trade/BarterCosts';
import GateList from '@/components/trade/GateList';
import VendorTag from '@/components/trade/VendorTag';

export default async function BarterGuide() {
    const { items, itemMap } = await fetchItemsData();
    // Only the icon and label need to cross into the client chips.
    function resolve(id: string): ItemRef | undefined {
        const item = itemMap.get(id);
        if (item) return { id, name: item.name, images: item.images };
    }

    const offers = items.flatMap(item => offersByLevel(item.stats)
        .filter(offer => offer.exchange?.length)
        .map(offer => ({ item, offer })))
        .sort((a, b) => a.offer.level - b.offer.level || a.item.name.localeCompare(b.item.name));
    if (!offers.length) return <p>The current catalogue has no barter offers.</p>;

    const groups = [...new Set(offers.map(({ item }) => item.category))].map(category => ({
        category,
        name: getCategoryById(category)?.name ?? category,
        rows: offers.filter(({ item }) => item.category === category),
    })).sort((a, b) => b.rows.length - a.rows.length);

    // The reverse index points to the original offer, even when two offers name the same item.
    const anchors = new Map(offers.map(({ offer }, i) => [offer, `offer-${offer.goodsId ?? i}`]));
    const materials = [...buildBarterIndex(items)].map(([id, uses]) => ({
        id, uses, name: itemMap.get(id)?.name ?? id,
    })).sort((a, b) => b.uses.length - a.uses.length || a.name.localeCompare(b.name));
    const example = offers.find(({ item }) => item.id === 'ammo-9x19-apv1');
    const cost = example?.offer.exchange?.[0];

    function materialList(entries: typeof materials) {
        return (
            <div className="grid items-start gap-px bg-steel-900 border border-line-800 sm:grid-cols-2">
                {entries.map(({ id, name, uses }) => (
                    <details key={id} className="group border-b border-line-800 bg-steel-850">
                        <summary className="flex cursor-pointer list-none items-center gap-3 p-2 pr-4 hover:bg-steel-750 focus-visible:outline-2 focus-visible:outline-ember [&::-webkit-details-marker]:hidden">
                            <ItemIcon item={resolve(id)} size={64} className="bg-steel-900 group-hover:border-line-500" />
                            <span className="min-w-0 flex-1">
                                <span className="block font-medium leading-snug text-ink-100">{name}</span>
                                <span className="mt-1 block font-mono tabular text-xs text-info">
                                    {uses.length} {uses.length === 1 ? 'offer' : 'offers'}
                                </span>
                            </span>
                            <ChevronRight className="size-4 shrink-0 group-open:rotate-90" aria-hidden="true" />
                        </summary>
                        <ul className="divide-y divide-line-800 border-t border-line-800 bg-steel-900 px-3">
                            {uses.map(({ itemId, offer, count }) => (
                                <li key={anchors.get(offer)}>
                                    <a href={`#${anchors.get(offer)}`} className="flex min-h-11 items-center gap-2 py-1 text-sm text-ink-300 hover:text-ink-hi">
                                        <span className="shrink-0 font-mono text-warn">{count}×</span>
                                        <span>for {(offer.bundle ?? 1) > 1 && `${offer.bundle}× `}{itemMap.get(itemId)?.name ?? itemId}</span>
                                    </a>
                                </li>
                            ))}
                        </ul>
                    </details>
                ))}
            </div>
        );
    }

    return (
        <div className="space-y-8">
            <section id="keep" className="scroll-mt-20 space-y-3">
                <p className="text-sm text-ink-500">{WIPE_PERIODS.at(-1)?.title} · Build {GAME_VERSION.current}</p>
                <h2 className="font-display text-2xl text-ink-hi">What to keep before you sell</h2>
                <p className="leading-relaxed text-ink-300">
                    If you’re short on space, start with the items that give you the most choices.
                    Vendors ask for <strong>{materials.length} different items</strong> across {offers.length} barter offers.
                    Open an item to see how many you need for each trade, then choose a reward to check the full cost.
                </p>
                {materialList(materials.slice(0, 8))}
                {materials.length > 8 && (
                    <details>
                        <summary className="min-h-11 cursor-pointer py-3 text-sm text-ink-200 hover:text-ink-hi">
                            Other {materials.length - 8} items to keep · A–Z
                        </summary>
                        {materialList(materials.slice(8).sort((a, b) => a.name.localeCompare(b.name)))}
                    </details>
                )}
            </section>

            <section id="offers" className="scroll-mt-20 space-y-3">
                <h2 className="font-display text-2xl text-ink-hi">Choose what you want to get</h2>
                <p className="leading-relaxed text-ink-300">
                    Offers start at the lowest trust level in each category. Check the task on your offer
                    before saving up. A vendor can ask for different tasks when you pay in cash.
                </p>
                {example && cost && example.offer.exchange?.length === 1 && example.offer.bundle && (
                    <p className="border-l-2 border-info bg-steel-850 p-4 text-sm leading-relaxed text-ink-200">
                        Planning a reload? For {example.item.name}, you get {example.offer.bundle} rounds
                        per trade. Set aside {2 * cost.count}× {itemMap.get(cost.itemId)?.name ?? cost.itemId} for
                        {' '}{2 * example.offer.bundle} rounds.
                    </p>
                )}
                <nav aria-label="Barter categories" className="flex flex-wrap gap-2">
                    {groups.map(({ category, name, rows }) => (
                        <a key={category} href={`#${category}`} className="flex min-h-11 items-center gap-2 border border-line-700 px-3 text-sm text-ink-200 hover:bg-steel-750">
                            {name} <span className="font-mono tabular text-xs text-info">{rows.length}</span>
                        </a>
                    ))}
                </nav>
                <Link href="/items?availability=barter" className="inline-flex min-h-11 items-center text-sm text-ember hover:underline">
                    Compare prices in the barter catalogue
                </Link>
            </section>

            {groups.map(({ category, name, rows }) => (
                <section key={category} id={category} className="scroll-mt-20">
                    <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display text-xl text-ink-hi">{name}</h3>
                        <a href="#keep" className="inline-flex min-h-11 items-center text-sm text-ink-400 hover:underline">Back to items</a>
                    </div>
                    <ul className="divide-y divide-line-800 border border-line-800 bg-steel-900">
                        {rows.map(({ item, offer }) => (
                            <li key={anchors.get(offer)} id={anchors.get(offer)}
                                className="grid scroll-mt-20 gap-4 p-4 target:bg-steel-750 sm:grid-cols-2 sm:gap-6 [&_.truncate]:whitespace-normal">
                                <div className="min-w-0">
                                    <div className="eyebrow mb-2">Give</div>
                                    <BarterCosts costs={offer.exchange ?? []} resolve={resolve} size="xl" className="space-y-2" />
                                </div>
                                <div className="min-w-0">
                                    <div className="eyebrow mb-2">Get</div>
                                    <ItemChip item={resolve(item.id)} count={offer.bundle ?? 1} size="xl" />
                                    <div className="mt-2">
                                        <VendorTag vendor={offer.vendor} offer={offer} size="md" interactive={false} showMerchant barter={false} />
                                    </div>
                                    <GateList gates={offerGates(offer)} className="mt-2 [&_a]:min-h-11" />
                                </div>
                            </li>
                        ))}
                    </ul>
                </section>
            ))}
        </div>
    );
}
