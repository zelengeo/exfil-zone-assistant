import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { applyFilters, parseFilters } from '@/app/items/utils/filters';
import BuildSummary from '@/components/gunsmith/BuildSummary';
import { ItemValue } from '@/components/trade/Price';
import VendorLedger from '@/components/trade/VendorLedger';
import VendorTag from '@/components/trade/VendorTag';
import { offerGates } from '@/lib/gates';
import { cheapestOffer, formatOfferPrice, payersByAmount } from '@/lib/trade';
import { fetchArenaListings } from '@/services/arena';
import { fetchItemsData } from '@/services/ItemService';
import type { GunsmithPart } from '@/types/gunsmith';
import type { Item } from '@/types/items';
import { SELLERS, VENDOR_ORDER, type BuyOffer, type TradeStats } from '@/types/trade';

// Expose the popover body on the server to exercise the actual price and gate labels.
vi.mock('@/components/ui/info-popover', () => ({
    default: ({ trigger, children }: { trigger: ReactNode; children: ReactNode }) =>
        createElement('div', null, trigger, children),
}));

const cash: BuyOffer = { vendor: 'forge', level: 4, price: 25000 };
const arena: BuyOffer = { vendor: 'arena', level: 1, currency: 'VSC', price: 300, playerLevel: 12 };
const mixed = { buyOffers: [arena, cash] };

function part(...buyOffers: BuyOffer[]): GunsmithPart {
    return {
        id: 'test', gameId: 'test', name: 'Test', category: '', subcategory: '',
        slot: '', partType: null, images: { icon: '' },
        stats: { weight: 1, rarity: 'Common', attachmentModifier: {}, buyOffers },
        compatibility: { installsOn: [], provides: [], requiresPartTypes: [], tags: [] },
    };
}

it('keeps the Key Case base value separate from actual sale proceeds', () => {
    const stats: TradeStats = { basePrice: 320000, sellPrices: [30000, 0, 0, 0, 0, 0] };
    const value = renderToStaticMarkup(createElement(ItemValue, { stats }));
    expect(value).toContain('Best payout 30,000 EZD · Base value 320,000 EZD');
    const ledger = renderToStaticMarkup(createElement(VendorLedger, { stats, resolve: () => undefined }));
    expect(ledger).toContain('Base 320,000 EZD');
    expect(ledger).toContain('30,000');
    expect(ledger).toContain('width:100%');
});

describe('Arena listings', () => {
    it('agrees with catalogue links and preserves listings without an item', async () => {
        const [offers, { itemMap, items }] = await Promise.all([fetchArenaListings(), fetchItemsData()]);
        expect(offers).toHaveLength(48);
        expect(offers.filter(offer => offer.playerLevel)).toHaveLength(46);
        expect(offers.filter(offer => offer.resetType === 'weekly')).toHaveLength(15);
        const tickets = offers.filter(offer => !offer.sellId);
        expect(tickets.map(offer => offer.goodsId).sort()).toEqual([
            'gds.ticket.advanced-arena', 'gds.ticket.basic-arena',
            'gds.ticket.intermediate-arena', 'gds.ticket.taskskip-arena',
        ]);
        expect(tickets.every(offer => offer.playerLevel && !offer.itemId)).toBe(true);
        const linked = offers.filter(offer => offer.itemId);
        const filtered = applyFilters(items, parseFilters(new URLSearchParams('vendors=arena')));
        expect(filtered.map(item => item.id).sort()).toEqual(linked.map(offer => offer.itemId).sort());
        for (const offer of linked) {
            const listing = itemMap.get(offer.itemId!)?.stats.buyOffers?.find(row => row.goodsId === offer.goodsId);
            expect(listing, offer.goodsId).toMatchObject({ currency: 'VSC', bundlePrice: offer.bundlePrice });
            expect(listing?.playerLevel, offer.goodsId).toBe(offer.playerLevel);
        }
    });

    it('never counts VSC toward an EZD budget', () => {
        expect(cheapestOffer(mixed)).toBe(cash);
        expect(cheapestOffer(mixed, 'VSC')).toBe(arena);
        expect(cheapestOffer({ buyOffers: [arena] })).toBeNull();
        const html = renderToStaticMarkup(createElement(BuildSummary, {
            parts: [part(arena, cash), part(arena)], weight: 2,
        }));
        expect(html).toContain('25,000');
        expect(html).toContain('300 VSC');
        expect(html).not.toContain('25,300');
    });

    it('quotes the bundle total even when the unit price is rounded', () => {
        expect(formatOfferPrice({ ...arena, bundle: 15, bundlePrice: 100, price: 6.6667 }))
            .toBe('100 VSC for 15');
        expect(formatOfferPrice(cash)).toBe('25,000 EZD');
    });

    it('shows player level separately from loyalty and labels the actual currency', () => {
        expect(offerGates(arena)).toMatchObject([{ kind: 'player', level: 12 }]);
        const html = renderToStaticMarkup(createElement(VendorTag, { vendor: 'arena', offer: arena }));
        expect(html).toContain('Player level 12');
        expect(html).toContain('300 VSC');
        expect(html).not.toContain('Loyalty level');
        expect(html).not.toContain('EZD');
    });

    it('filters by seller without creating a seventh payout', () => {
        const item: Item = {
            id: 'test', name: 'Test', description: '', category: '', subcategory: '',
            images: { icon: '', thumbnail: '', fullsize: '' },
            stats: { ...mixed, weight: 1, rarity: 'Common', basePrice: 6, sellPrices: [1, 2, 3, 4, 5, 6] },
        };
        expect(SELLERS).toContain('arena');
        expect(VENDOR_ORDER).toHaveLength(6);
        expect(payersByAmount(item.stats)).toHaveLength(6);
        expect(applyFilters([item], parseFilters(new URLSearchParams('vendors=arena')))).toEqual([item]);
        const html = renderToStaticMarkup(createElement(VendorLedger, {
            stats: item.stats, resolve: () => undefined,
        }));
        expect(html).toContain('300 VSC');
        expect(html).toContain('25,000 EZD');
        expect(html).not.toContain('Hideout workbench');
    });
});
