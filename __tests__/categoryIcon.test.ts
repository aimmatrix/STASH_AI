/**
 * __tests__/categoryIcon.test.ts
 *
 * The shared category → icon map. The carousel used to keep its own, which was
 * missing Housing and Savings, so both silently fell through to a credit-card
 * glyph. This guards the replacement.
 *
 * Jest maps every lucide icon to one stand-in component (see
 * __mocks__/lucideIconMock.js), so identity comparisons between two icons are
 * vacuous here. The map's shape is therefore read from the source, which is the
 * only place the distinction survives; behaviour that the mock does not flatten
 * is exercised through the function itself.
 */

import { readFileSync } from 'fs';
import { join } from 'path';

import { CATEGORY_NAMES } from '../constants/Categories';
import { iconForCategory } from '../lib/categoryIcon';

const source = readFileSync(join(__dirname, '..', 'lib', 'categoryIcon.ts'), 'utf8');

/** The `Name: Icon,` pairs of one object literal in the module. */
function mapEntries(objectName: string): [string, string][] {
    const body = source.split(`const ${objectName}: Record<string, LucideIcon> = {`)[1];
    if (!body) throw new Error(`${objectName} not found in lib/categoryIcon.ts`);
    return [...body.split('\n};')[0].matchAll(/^\s*'?([\w ]+)'?:\s*(\w+),/gm)].map((m) => [
        m[1],
        m[2],
    ]);
}

describe('iconForCategory', () => {
    it('gives every canonical category an icon of its own', () => {
        const entries = mapEntries('CATEGORY_ICONS');
        const mapped = entries.map(([name]) => name);
        CATEGORY_NAMES.forEach((name) => expect(mapped).toContain(name));

        // Distinct: two categories sharing a glyph read as the same thing.
        const icons = entries.map(([, icon]) => icon);
        expect(new Set(icons).size).toBe(icons.length);
    });

    it('covers the categories the app writes for itself', () => {
        const system = mapEntries('SYSTEM_ICONS').map(([name]) => name);
        ['Manual Stash', 'Goal', 'Income', 'Transfer', 'Split bill', 'Debt Payment'].forEach(
            (name) => expect(system).toContain(name),
        );
    });

    it('resolves anything the transaction log can hand it', () => {
        [...CATEGORY_NAMES, 'Groceries', 'Manual Stash', null, undefined, '', 'Fhqwhgads'].forEach(
            (input) => expect(iconForCategory(input)).toBeTruthy(),
        );
    });
});
