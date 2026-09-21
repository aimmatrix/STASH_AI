// A long friends list must never push the rest of a split-bill screen off
// the bottom. Two halves to that promise:
//   1. FriendPicker in `collapsible` mode folds to a one-line header and caps
//      the open list's height, so the page stops growing with friend count.
//   2. Every split-bill screen that renders a FriendPicker asks for that mode.
// (2) is the one that rots — a new screen copy-pastes the picker without the
// prop and the regression is invisible until someone with 30 friends opens it.

import fs from 'fs';
import path from 'path';
import React from 'react';
import { ScrollView } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';

const mockFriendsState = {
    data: {
        friends: [
            { request_id: 'r1', user_id: 'u1', username: 'alex', full_name: 'Alex Carter' },
            { request_id: 'r2', user_id: 'u2', username: 'sam', full_name: 'Sam Doe' },
            { request_id: 'r3', user_id: 'u3', username: 'jo', full_name: 'Jo Blake' },
        ] as any[],
        incoming_pending: [] as any[],
        outgoing_pending: [] as any[],
    },
    loading: false,
    refreshing: false,
    error: null as string | null,
    refresh: jest.fn(),
};

jest.mock('../hooks/useFriends', () => ({ useFriends: () => mockFriendsState }));
jest.mock('../lib/userDisplay', () => ({
    resolveDisplayName: (f: any) => f?.full_name ?? '',
}));
jest.mock('../components/ProBadge', () => ({ ProBadge: () => null }));
jest.mock('../components/VerifiedBadge', () => ({ VerifiedBadge: () => null }));

import { FriendPicker } from '../components/FriendPicker';

const noop = () => {};

describe('FriendPicker — collapsible', () => {
    it('folds the whole list away behind the header', () => {
        const { queryByText, getByText } = render(
            <FriendPicker collapsible label="Add friends" selectedUserIds={[]} onToggle={noop} />,
        );
        // Open by default: every friend is on screen.
        expect(queryByText('Alex Carter')).not.toBeNull();

        fireEvent.press(getByText('Add friends'));
        expect(queryByText('Alex Carter')).toBeNull();
        expect(queryByText('Sam Doe')).toBeNull();
        // Search box goes with it — nothing but the header is left.
        expect(queryByText('Search friends')).toBeNull();
    });

    it('starts closed when the host asks for it', () => {
        const { queryByText, getByText } = render(
            <FriendPicker
                collapsible
                defaultExpanded={false}
                label="Add friends"
                selectedUserIds={[]}
                onToggle={noop}
            />,
        );
        expect(queryByText('Alex Carter')).toBeNull();
        fireEvent.press(getByText('Add friends'));
        expect(queryByText('Alex Carter')).not.toBeNull();
    });

    it('names who is picked while closed, so folding it costs no information', () => {
        const { getByText } = render(
            <FriendPicker
                collapsible
                defaultExpanded={false}
                label="Add friends"
                selectedUserIds={['u1', 'u2']}
                onToggle={noop}
            />,
        );
        expect(getByText('Add friends · Alex Carter, Sam Doe')).toBeTruthy();
    });

    it('caps the open list so the page cannot grow with friend count', () => {
        const { UNSAFE_getAllByType } = render(
            <FriendPicker collapsible label="Add friends" selectedUserIds={[]} onToggle={noop} />,
        );
        const capped = UNSAFE_getAllByType(ScrollView).some((node) => {
            const flat = [node.props.style].flat(Infinity).filter(Boolean) as any[];
            return flat.some((s) => typeof s?.maxHeight === 'number' && s.maxHeight > 0);
        });
        expect(capped).toBe(true);
    });

    it('keeps the open header an exact label match, so it still auto-translates', () => {
        // translateUiString() keys off the whole string; "Add friends (2 selected)"
        // would miss every table and ship English into the other seven languages.
        const { getByText } = render(
            <FriendPicker collapsible label="Add friends" selectedUserIds={['u1', 'u2']} onToggle={noop} />,
        );
        expect(getByText('Add friends')).toBeTruthy();
    });
});

describe('split-bill screens keep the friends list collapsible', () => {
    const ROOT = path.join(__dirname, '..');
    const SCREENS = [
        'app/split-bill/create.tsx',
        'app/split-bill/scan.tsx',
        'app/split-bill/iou.tsx',
        'app/split-bill/edit/[id].tsx',
    ];

    it.each(SCREENS)('%s passes `collapsible` to every FriendPicker', (rel) => {
        const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
        const uses = src.split('<FriendPicker').slice(1);
        expect(uses.length).toBeGreaterThan(0);
        for (const use of uses) {
            // FriendPicker takes no children, so its props run to the first `/>`.
            const end = use.indexOf('/>');
            expect(end).toBeGreaterThan(-1);
            expect(use.slice(0, end)).toMatch(/\bcollapsible\b/);
        }
    });

    it('covers every split-bill screen that renders a FriendPicker', () => {
        const dir = path.join(ROOT, 'app/split-bill');
        const walk = (d: string): string[] =>
            fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
                e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)],
            );
        const withPicker = walk(dir)
            .filter((f) => f.endsWith('.tsx') && fs.readFileSync(f, 'utf8').includes('<FriendPicker'))
            .map((f) => path.relative(ROOT, f))
            .sort();
        expect(withPicker).toEqual([...SCREENS].sort());
    });
});
