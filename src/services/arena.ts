import { z } from 'zod';
import { loadDataFile } from '@/services/dataFiles';

// Arena vouchers and the Instant Task Card have no corresponding catalogue item.
// The listing id is the stable key even when an item link exists.
const arenaListings = z.array(z.object({
    vendor: z.literal('arena'),
    currency: z.literal('VSC'),
    goodsId: z.string().min(1),
    sellId: z.string().min(1).optional(),
    itemId: z.string().min(1).optional(),
    name: z.string().trim().min(1),
    price: z.number().nonnegative(),
    level: z.number().int().nonnegative(),
    playerLevel: z.number().int().positive().optional(),
    resetType: z.enum(['daily', 'weekly']),
    stock: z.number().int().min(-1),
    bundle: z.number().int().positive().optional(),
    bundlePrice: z.number().nonnegative().optional(),
})).min(1).refine(rows => new Set(rows.map(row => row.goodsId)).size === rows.length,
    'Duplicate Arena goods ID');

export async function fetchArenaListings() {
    const rows = arenaListings.parse(await loadDataFile<unknown>('arena-listings.json'));
    return rows.sort((a, b) => (a.playerLevel ?? 0) - (b.playerLevel ?? 0) || a.name.localeCompare(b.name));
}
