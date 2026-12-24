import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { fetchArenaListings } from '@/services/arena';
import { getItemById } from '@/services/ItemService';
import ItemDetail from '../[id]/page';
import ArenaPage from './page';

vi.mock('@/components/layout/Layout', () => ({
    default: ({ children }: { children: ReactNode }) => children,
}));

it('links the Aegis repair spray from Arena and shows both ways to buy it', async () => {
    const listing = (await fetchArenaListings()).find(row => row.sellId === 'repair.armorfixgun');
    const id = listing?.itemId;
    if (!id) throw new Error('Missing link from Arena to the repair spray');
    const item = await getItemById(id);
    expect(item?.name).toBe('Aegis armor restore spray');
    expect(item?.subcategory).toBe('Repair');
    expect(item?.stats).toMatchObject({
        repair: { maxCharge: 90, consumeRate: 5, maxSprayRange: 50, repairCoef: 16, deductCoef: 2.4 },
    });
    expect(item?.stats.buyOffers).toEqual(expect.arrayContaining([
        expect.objectContaining({ vendor: 'forge', level: 2, price: 158736 }),
        expect.objectContaining({ vendor: 'arena', playerLevel: 12, price: 2600, currency: 'VSC' }),
    ]));
    const arena = renderToStaticMarkup(await ArenaPage());
    expect(arena).toContain(`href="/items/${id}"`);
    const detail = renderToStaticMarkup(await ItemDetail({ params: Promise.resolve({ id }) }));
    expect(detail).toContain('158,736 EZD');
    expect(detail).toContain('2,600 VSC');
    expect(detail).toContain('Player L12');
    expect(detail).toContain('maximum durability');
    expect(detail).toContain('≈ 18 s');
    expect(detail).toContain('50 cm');
    expect(detail).toContain('5/s');
});
