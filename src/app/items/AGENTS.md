# Items

The catalogue: a filtered list at `/items`, a detail page at `/items/[id]`.

For new item presentations, use the [Cold Steel reuse table](../../../docs/design/README.md#reuse-by-concept)
before adding a card, stats block, rarity treatment or grade. This file owns the route's data and behaviour.

## The URL is the state

Filters are not React state. `ItemsPageContent` reads `useUrlSearchParams()` and derives them through
`parseFilters` in [`utils/filters.ts`](utils/filters.ts):

```typescript
const filters = useMemo(() => parseFilters(searchParams), [searchParams]);
```

Changing a filter replaces the URL with `window.history.replaceState`; the render follows from it. That is what makes a filtered view
shareable and survivable across a reload, and it is why nothing here holds a duplicate copy of the
filter state. Add a filter by teaching `parseFilters` about it, not by adding a `useState`.

`UrlSearchParamsObserver` keeps Next's query subscription in a separate Suspense boundary; the
store's server snapshot is the unfiltered URL. Keep it beside the content, so the query subscription
cannot replace the catalogue with a loading fallback during prerender. Only the first 40 cards
render before hydration; the browser loads the full catalogue through the existing data cache.

Barter prices in both densities use the same `VendorOffers` as the availability chip. Pass the
catalogue's `getItemById` through to each card, including expanded weapon families. Resolving
from the filtered list would drop costs that aren't themselves barter rewards. Keep the price
button outside the detail link so touch and keyboard users can open either independently.

## Detail pages dispatch on the discriminant

`/items/[id]` renders one shared frame plus a per-category stats block, one component each:
`WeaponSpecificStats`, `AmmunitionSpecificStats`, `ArmorSpecificStats`, `AttachmentSpecificStats`,
`BackpackSpecificStats`, `GrenadeSpecificStats`, `HolsterSpecificStats`, `MedicineSpecificStats`,
`ProvisionsSpecificStats`, `TaskItemsSpecificStats`.

The route loads the item on the server and generates every published id at build time. Unknown ids
return 404. Keep metadata and the initial heading, image, description and statistics on that path;
`ItemTrade` receives only the references needed by its offers, not a serialized copy of the catalogue.

Choose by narrowing on `item.category` — never by casting. A cast past a wrong discriminant does not
throw; it renders a stat block full of `undefined`. `StatLine` is the shared row, so a new stats
component composes it rather than laying out its own.

Ammo boxes and paints share their short list of stats with the cards in `utils/cardStats.tsx`.
Only an ammo box counts capacity in rounds. A paint's uses come from the granted can and stay
absent without a count. The `loot` URL filter means no recorded offer. Missing vendor data
cannot establish where an item drops.

Miscellaneous repair tools carry `stats.repair`. The Aegis spray consumes charge during
effective repair. Divide max charge by consumption rate for nominal spray time. The 50 cm
measurement is the forward trace length. Armor-specific factors scale both the repair and
the loss of maximum durability, so the coefficients cannot be displayed as a fixed HP gain.

The Arena filter returns items with VSC offers. The separate static `/items/arena` ledger
uses `fetchArenaListings()` and keys every row by goods ID so offers without items (including
the three vouchers and Instant Task Card) remain visible. Player level gates apply only to
the offer carrying them. Arena has no payout slot, task chain or loyalty thresholds.

## Hooks

| Hook | Owns |
|---|---|
| `useDensity` | list density, persisted per reader in localStorage |
| `useTradeIndex` | the barter/offer index, so rows can price without each fetching |
| `useWeaponBuild` | the build a weapon page is previewing |

`useDensity` is a preference, not progress, so it survives a wipe.

## Grouping and charts

`weaponFamilies.ts` groups receivers with their variants so the list shows a family once rather than
eight near-identical rows; `WeaponFamilyGroup` renders that. `BallisticCurveChart` draws damage and
penetration over distance from the ammo's own curves — the same curves the simulator reads, so a
disagreement between chart and simulator is a bug in one of them, not two models.

## Data

Through `ItemService`, which caches. Do not call `loadDataFile` here directly, and do not filter
`fetchItemsData()` by hand when a query function already exists — see
[services](../../services/AGENTS.md).
