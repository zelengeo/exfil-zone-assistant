import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { fetchItemsData } from '@/services/ItemService';
import BarterGuide from '@/content/guides/barter';

it('links each required item to the complete barter offer and excludes cash alternatives', async () => {
    const { items } = await fetchItemsData();
    const html = renderToStaticMarkup(await BarterGuide());
    const rows = new Map([...html.matchAll(/<li id="(offer-[^"]+)"[\s\S]*?(?=<li id="offer-|<\/section>)/g)]
        .map(([row, id]) => [id, row]));
    const offers = items.flatMap(item => item.stats.buyOffers ?? []).filter(offer => offer.exchange?.length);
    expect(rows.size).toBe(offers.length);
    for (const offer of offers) {
        const anchor = `offer-${offer.goodsId}`;
        const row = rows.get(anchor);
        expect(html.split(`href="#${anchor}"`).length - 1).toBe(offer.exchange?.length);
        for (const cost of offer.exchange ?? []) {
            expect(row).toContain(`href="/items/${cost.itemId}"`);
        }
    }
});
