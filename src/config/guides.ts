import { guideMetadataSchema, guideTagSchema, type GuideMetadata, type GuideTag } from '@/types/guides';

export const guideTags: GuideTag[] = guideTagSchema.array().parse([
    { id: 'getting-started', name: 'Getting Started', description: 'Essential guides for new players', icon: 'Compass' },
    { id: 'gameplay', name: 'Gameplay', description: 'Core game mechanics and systems', icon: 'Gamepad2' },
    { id: 'combat', name: 'Combat', description: 'Fighting and weapon guides', icon: 'Crosshair' },
    { id: 'equipment', name: 'Equipment', description: 'Gear and loadout guides', icon: 'Shield' },
    { id: 'strategy', name: 'Strategy', description: 'Advanced tactics and tips', icon: 'Brain' },
]);

export const guidesConfig: GuideMetadata[] = guideMetadataSchema.array().parse([
    {
        slug: 'barter', title: 'Season 7 barter guide',
        description: 'Find out which items to keep, what you can trade them for and how many to bring to each vendor.',
        tags: ['getting-started', 'gameplay', 'equipment'],
        relatedSlugs: ['when-is-the-wipe', 'ammo-selection-beginners', 'armor-penetration-guide'],
        difficulty: 'beginner', readTimeMinutes: 3, author: 'ExfilZone Assistant',
        publishedAt: '2026-12-26', updatedAt: '2026-12-26', featured: true,
    },
    {
        slug: '1-7-0-0-changes', title: '1.7.0.0 changes',
        description: 'What the combat balance changes mean for stopped bullets, body armor penetration and durability, with before-and-after examples. In-game testing is still in progress.',
        tags: ['combat', 'equipment', 'gameplay'],
        relatedSlugs: ['armor-penetration-guide', 'ammo-selection-beginners', 'damage-model'],
        difficulty: 'beginner', readTimeMinutes: 5, author: 'pogapwnz',
        publishedAt: '2026-09-24', updatedAt: '2026-09-24', featured: true,
    },
    {
        slug: 'when-is-the-wipe', title: 'When Is the ExfilZone Wipe?',
        description: 'Season 7 began on December 23, 2026. See the Operation Health Care highlights, official patch notes and undocumented changes in 1.8.0.0.',
        tags: ['getting-started', 'gameplay'],
        relatedSlugs: ['barter', 'survival-damage-mechanics', 'combat-sim-usage'],
        difficulty: 'beginner', readTimeMinutes: 2, author: 'pogapwnz',
        publishedAt: '2025-07-08', updatedAt: '2026-12-24', featured: true,
    },
    {
        slug: 'survival-damage-mechanics', title: 'Survival & Damage Mechanics',
        description: 'How 13 collision zones feed seven HP pools, which medical items treat each status, and where the simulator approximates.',
        tags: ['getting-started', 'gameplay'],
        relatedSlugs: ['damage-model', 'combat-sim-usage', 'when-is-the-wipe'],
        difficulty: 'beginner', readTimeMinutes: 4, author: 'pogapwnz',
        publishedAt: '2025-06-15', updatedAt: '2026-12-24', featured: true,
        ogImageUrl: '/og/og-image-guide-survival.jpg',
    },
    {
        slug: 'ammo-selection-beginners', title: 'Ammunition Selection for Beginners',
        description: 'Choose a compatible round, decide whether to challenge protection or aim around it, and compare the result before buying a stack.',
        tags: ['getting-started', 'combat', 'equipment'],
        relatedSlugs: ['damage-model', 'armor-penetration-guide', 'combat-sim-usage'],
        difficulty: 'beginner', readTimeMinutes: 2, author: 'pogapwnz',
        publishedAt: '2025-07-19', updatedAt: '2026-12-30', featured: true,
        ogImageUrl: '/og/og-image-guide-ammo.jpg',
    },
    {
        slug: 'armor-penetration-guide', title: 'Penetration Mechanics Explained',
        description: 'Check vest coverage, compare head protection and follow changes in effective armour class as each shot lands.',
        tags: ['combat', 'equipment', 'strategy'],
        relatedSlugs: ['damage-model', 'ammo-selection-beginners', '1-7-0-0-changes'],
        difficulty: 'advanced', readTimeMinutes: 3, author: 'pogapwnz',
        publishedAt: '2025-06-10', updatedAt: '2026-12-30', featured: true,
        ogImageUrl: '/og/og-image-guide-armor.jpg',
    },
    {
        slug: 'damage-model', title: 'The Damage Model, Step by Step',
        description: 'Inspect a single shot, from the round’s damage at range to its penetration chance, HP damage and armour wear.',
        tags: ['combat', 'equipment'],
        relatedSlugs: ['armor-penetration-guide', 'ammo-selection-beginners', '1-7-0-0-changes'],
        difficulty: 'advanced', readTimeMinutes: 6, author: 'pogapwnz',
        publishedAt: '2026-09-06', updatedAt: '2026-12-30', featured: false,
        ogImageUrl: '/og/og-image-guide-damage.jpg',
    },
    {
        slug: 'combat-sim-usage', title: 'How to Use Combat Sim',
        description: 'Check shots to kill on the silhouette, trace armour wear shot by shot and compare time to kill for up to four loadouts at different ranges.',
        tags: ['getting-started', 'combat', 'equipment'],
        relatedSlugs: ['damage-model', 'armor-penetration-guide', 'ammo-selection-beginners'],
        difficulty: 'beginner', readTimeMinutes: 3, author: 'pogapwnz',
        publishedAt: '2025-06-10', updatedAt: '2026-12-30', featured: true,
    },
]);

export const formatReadTime = (minutes: number): string => minutes + ' min read';

export function getGuideBySlug(slug: string): GuideMetadata | undefined {
    return guidesConfig.find((guide) => guide.slug === slug);
}
export function getGuidesByTag(tagId: string): GuideMetadata[] {
    return guidesConfig.filter((guide) => guide.tags.includes(tagId));
}
export function getFeaturedGuides(): GuideMetadata[] {
    return guidesConfig.filter((guide) => guide.featured);
}
export function getRelatedGuides(currentSlug: string, limit = 3): GuideMetadata[] {
    const guide = getGuideBySlug(currentSlug);
    if (!guide) return [];
    return guide.relatedSlugs
        .map((slug) => getGuideBySlug(slug))
        .filter((related): related is GuideMetadata => related !== undefined)
        .slice(0, limit);
}
export function getAllTags(): string[] {
    return [...new Set(guidesConfig.flatMap((guide) => guide.tags))];
}
export function getAvailableGuideTags(): GuideTag[] {
    const used = new Set(getAllTags());
    return guideTags.filter((tag) => used.has(tag.id));
}
export function guideMatchesSearch(guide: GuideMetadata, query: string): boolean {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return true;
    const tagNames = guide.tags.map((id) => guideTags.find((tag) => tag.id === id)?.name ?? id);
    return [guide.title, guide.description, ...tagNames].join(' ').toLowerCase().includes(normalized);
}
export function getAllGuideSlugs(): string[] {
    return guidesConfig.map((guide) => guide.slug);
}
