import type { Item } from '@/types/items';

// Keep every gated listing, even when the item also has a cheaper or ungated offer.
export function offersForTask(items: readonly Item[], taskId: string) {
    const matches = [];
    for (const item of items) {
        for (const offer of item.stats.buyOffers ?? []) {
            if (offer.requiresTasks?.some(gate => gate.id === taskId)) {
                matches.push({ item, offer });
            }
        }
    }
    return matches;
}
