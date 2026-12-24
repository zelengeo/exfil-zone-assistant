import type { Metadata } from 'next';
import Link from 'next/link';
import { formatOfferPrice } from '@/lib/trade';
import { fetchArenaListings } from '@/services/arena';
import { fetchItemsData } from '@/services/ItemService';
import ItemChip from '@/components/items/ItemChip';
import Layout from '@/components/layout/Layout';

export const metadata: Metadata = {
    title: 'Arena offers and tickets',
    description: 'Check Arena prices in VSC, player level requirements and daily or weekly resets.',
    alternates: { canonical: '/items/arena' },
};

export default async function ArenaPage() {
    const [offers, { itemMap }] = await Promise.all([fetchArenaListings(), fetchItemsData()]);
    const tickets = offers.filter(offer => !offer.sellId);
    const items = offers.filter(offer => offer.sellId);

    return (
        <Layout>
            <div className="mx-auto max-w-4xl px-4 py-8">
                <Link href="/items?vendors=arena" className="inline-flex min-h-11 items-center text-sm text-ink-300 underline underline-offset-4">
                    Browse Arena items
                </Link>
                <h1 className="font-display text-3xl uppercase text-ink-hi md:text-4xl">Arena offers</h1>
                {[{ title: 'Tickets', rows: tickets }, { title: 'Items', rows: items }].map(({ title, rows }) => (
                    <section key={title} className="mt-6">
                        <h2 className="eyebrow mb-2">{title} · {rows.length}</h2>
                        <ul className="divide-y divide-line-800 border border-line-800 bg-steel-900">
                            {rows.map(offer => {
                                const item = offer.itemId ? itemMap.get(offer.itemId) : undefined;
                                return (
                                    <li key={offer.goodsId} className="grid gap-1 px-3 py-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-4">
                                        {item ? (
                                            <ItemChip item={{ id: item.id, name: offer.name, images: item.images }}
                                                className="min-h-11 [&_.truncate]:whitespace-normal" />
                                        ) : (
                                            <span className="text-sm text-ink-200">{offer.name}</span>
                                        )}
                                        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 sm:flex-col sm:items-end">
                                            <span className="font-mono tabular text-sm text-warn">{formatOfferPrice(offer)}</span>
                                            <span className="text-xs text-ink-400">
                                                {offer.playerLevel ? `Player level ${offer.playerLevel}` : 'Any level'}
                                                {' · '}{offer.resetType} reset
                                                {' · '}Stock {offer.stock < 0 ? 'unlimited' : offer.stock}
                                            </span>
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    </section>
                ))}
            </div>
        </Layout>
    );
}
