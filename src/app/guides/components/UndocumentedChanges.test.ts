import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import UndocumentedChanges from './UndocumentedChanges';

describe('undocumented wipe changes', () => {
    it('shows no spoiler until there are findings', () => {
        expect(renderToStaticMarkup(createElement(UndocumentedChanges, {}))).toBe('');
        expect(renderToStaticMarkup(createElement(UndocumentedChanges, {
            patches: [{ version: '2.0.0.1', previousVersion: '2.0.0.0', changes: [] }],
        }))).toBe('');
    });

    it('starts closed and groups comparisons by patch, newest first', () => {
        const change = { subject: 'Test item capacity', before: '10 rounds', after: '15 rounds' };
        const html = renderToStaticMarkup(createElement(UndocumentedChanges, {
            patches: [
                { version: '2.0.0.2', previousVersion: '2.0.0.1', changes: [change] },
                { version: '2.0.0.10', previousVersion: '2.0.0.9', changes: [
                    { ...change, before: '15 rounds', after: '20 rounds', verifiedInGame: true },
                ] },
            ],
        }));
        expect(html).toContain('<details');
        expect(html).not.toMatch(/<details[^>]*\sopen\b/);
        expect(html).toMatch(/Patch 2\.0\.0\.10.*2\.0\.0\.9.*15 rounds.*20 rounds.*Patch 2\.0\.0\.2.*10 rounds.*15 rounds/);
        expect(html.match(/Unverified/g)).toHaveLength(1);
    });
});
