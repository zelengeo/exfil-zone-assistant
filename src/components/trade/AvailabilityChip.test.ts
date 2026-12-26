import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import type { BuyOffer } from '@/types/trade';
import { VendorOffers } from './AvailabilityChip';

it('keeps purchase and barter gates separate and shows only the required barter quantities', () => {
    const shared = { gameId: 'task.shared' };
    const offers: BuyOffer[] = [
        { vendor: 'ark', level: 3, price: 200, requiresTasks: [shared, { gameId: 'task.cash' }] },
        {
            vendor: 'gunsmith', level: 2, price: 123, bundle: 15,
            requiresTasks: [shared, { gameId: 'task.barter' }],
            exchange: [{ itemId: 'oil', count: 2 }],
        },
    ];
    const html = renderToStaticMarkup(createElement(VendorOffers, {
        offers, resolve: id => ({ id, name: 'Gun Oil' }),
    }));
    const [sold, barter] = html.split('>Barter</span>');
    expect(sold).toContain('ARK · Tommy');
    expect(sold).toContain('200 EZD');
    expect(sold).toContain('task.cash');
    expect(barter).toContain('Neumann · Anna');
    expect(barter).toContain('task.barter');
    expect(barter).not.toContain('Get 15');
    expect(barter).toContain('2×');
    expect(barter).toContain('Gun Oil');
    expect(barter).not.toContain('EZD');
    expect(html.match(/task\.shared/g)).toHaveLength(1);
});
