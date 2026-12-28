import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { taskSchema } from '@/lib/schemas/task';
import { fetchItemsData } from '@/services/ItemService';
import { fetchTasks } from '@/services/TaskService';
import VendorLedger from '@/components/trade/VendorLedger';
import { offersForTask } from '../utils/offers';
import { completePrerequisites, EMPTY_PROGRESS, setDone } from '../utils/progress';
import { TrustMarker } from './ChainRow';
import TaskDetailPane from './TaskDetailPane';

const tasks = await fetchTasks();
const { items, itemMap } = await fetchItemsData();
vi.mock('@/hooks/useFetchItems', () => ({
    useFetchItems: () => ({ items, getItemById: (id: string) => itemMap.get(id) }),
}));

function briefing(id: string, progress = EMPTY_PROGRESS, hydrated = false) {
    return renderToStaticMarkup(createElement(TaskDetailPane, {
        task: tasks[id], progress, hydrated,
        onToggleObjective: vi.fn(), onSetDone: vi.fn(), onCompletePrerequisites: vi.fn(),
    }));
}

it('keeps completion disabled until a separate unlock action has cleared the prerequisites', () => {
    const buttons = (html: string) => html.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) ?? [];
    const locked = buttons(briefing('ark_67', EMPTY_PROGRESS, true));
    const unlock = locked.find(button => button.includes('Unlock task by completing 13 prerequisites'));
    expect(unlock).toContain('aria-haspopup="dialog"');
    expect(unlock).toContain('<svg');
    expect(unlock).not.toContain('>Unlock<');
    expect(unlock).not.toContain('disabled=""');
    expect(locked.find(button => button.includes('Mark complete'))).toContain('disabled=""');
    expect(buttons(briefing('ark_67')).find(button => button.includes('Unlock task'))).toContain('disabled=""');

    const ready = completePrerequisites(EMPTY_PROGRESS, tasks.ark_67);
    const open = briefing('ark_67', ready, true);
    expect(open).not.toContain('Unlock task');
    expect(buttons(open).find(button => button.includes('Mark complete'))).not.toContain('disabled=""');
});

it('keeps trust badges compact and distinguishes reached milestones for screen readers', () => {
    for (const reached of [true, false]) {
        const html = renderToStaticMarkup(createElement(TrustMarker, { level: 2, reached }));
        expect(html).toContain('Trust 2');
        expect(html).toContain(reached ? 'Reached' : 'In chain order');
        expect(html).not.toMatch(/Est\.|estimate/i);
    }
});

it('distinguishes a chain estimate from the reputation earned by finishing the open task now', () => {
    const progress = completePrerequisites(EMPTY_PROGRESS, tasks.ark_52);
    expect(briefing('ark_52', progress)).toContain('17 reputation short after task');
    const ready = setDone(progress, tasks.ark_60, true);
    expect(briefing('ark_52', ready)).toContain('Reaches trust 3');
    expect(briefing('ark_52', setDone(ready, tasks.ark_52, true))).toContain('Trust 3 · Reached');
});

it('shows each shotgun requirement once and keeps one tick per area', () => {
    const task = tasks.forge_45;
    expect(task.objectiveTotals).toEqual([3, 3, 3]);
    expect(taskSchema.safeParse({ ...task, objectiveTotals: [3] }).success).toBe(false);
    const html = briefing(task.id);
    expect(html.match(/aria-pressed=/g)).toHaveLength(3);
    for (const area of ['Dam', 'Suburb', 'Resort']) {
        expect(html).toMatch(new RegExp(`Eliminate targets in ${area} Area<span[^>]*>×3</span>`));
    }
});

it('keeps gunsmith-only rewards named without linking to a missing page', () => {
    const task = Object.values(tasks).find(task => task.reward.some(reward =>
        reward.item_id && !itemMap.has(reward.item_id)));
    if (!task) return;
    const html = briefing(task.id);
    for (const reward of task.reward) {
        if (!reward.item_id || itemMap.has(reward.item_id)) continue;
        expect(reward.item_name).toBeTruthy();
        expect(html).not.toContain(`href="/items/${reward.item_id}"`);
    }
});

it.each([
    ['gunsmith_22', 'gds.bullet.762x51.apv1-2', 'gds.storage.all.ammobox.338lapua', '220,000 EZD'],
    ['regiment_23', 'gds.gunsmith.ak.clip.762pmag30', 'gds.storage.all.ammobox.12755', '200,000 EZD'],
])('links %s and both its catalogue offers in both directions', (id, original, box, price) => {
    const html = briefing(id);
    const matches = offersForTask(items, id);
    expect(matches.map(({ offer }) => offer.goodsId)).toEqual(expect.arrayContaining([original, box]));
    expect(matches.find(({ offer }) => offer.goodsId === box)?.offer).toMatchObject({ vendor: 'trupiks', level: 1 });
    expect(html).toContain(price);
    for (const { item } of matches) {
        expect(html).toContain(`href="/items/${item.id}"`);
        const ledger = renderToStaticMarkup(createElement(VendorLedger, {
            stats: item.stats, resolve: itemId => itemMap.get(itemId),
        }));
        expect(ledger).toContain(`href="/tasks/${id}"`);
        expect(ledger).toContain(tasks[id].name);
    }
});
