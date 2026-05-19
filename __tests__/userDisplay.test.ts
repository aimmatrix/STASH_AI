// __tests__/userDisplay.test.ts
//
// Coverage for lib/userDisplay: priority order
// (nickname > username > full_name > name > email-prefix > fallback),
// empty-string skipping, whitespace handling, and the first-name variant.

import { resolveDisplayName, resolveFirstName } from '../lib/userDisplay';

describe('resolveDisplayName', () => {
    it('returns the fallback when profile is null or undefined', () => {
        expect(resolveDisplayName(null)).toBe('Someone');
        expect(resolveDisplayName(undefined)).toBe('Someone');
        expect(resolveDisplayName(null, 'Friend')).toBe('Friend');
    });

    it('prefers nickname over every other field', () => {
        expect(
            resolveDisplayName({
                nickname: 'Crash',
                full_name: 'Bandicoot',
                name: 'Wumpa',
                username: 'crashb',
                email: 'crash@example.com',
            }),
        ).toBe('Crash');
    });

    it('prefers username over full_name when nickname is missing/blank', () => {
        // Username is the user's chosen handle; full_name is often the legal
        // name auto-detected at sign-up and may not be the desired display.
        expect(
            resolveDisplayName({
                nickname: null,
                full_name: 'Sarah Johnson',
                username: 'sj',
            }),
        ).toBe('sj');
        expect(
            resolveDisplayName({
                nickname: '   ',
                full_name: 'Sarah Johnson',
                username: 'sj',
            }),
        ).toBe('sj');
    });

    it('falls through to full_name when nickname + username are missing', () => {
        expect(
            resolveDisplayName({
                nickname: null,
                username: null,
                full_name: 'Sarah Johnson',
            }),
        ).toBe('Sarah Johnson');
    });

    it('falls through to name when nickname + username + full_name are missing', () => {
        expect(
            resolveDisplayName({
                full_name: null,
                name: 'Alex Pope',
            }),
        ).toBe('Alex Pope');
    });

    it('falls through to username when no nickname/full_name/name', () => {
        expect(
            resolveDisplayName({
                full_name: '',
                name: '',
                username: 'alex42',
                email: 'alex@example.com',
            }),
        ).toBe('alex42');
    });

    it('falls through to email-prefix when only email is present', () => {
        expect(
            resolveDisplayName({
                email: 'alex@example.com',
            }),
        ).toBe('alex');
    });

    it('returns the fallback when every field is empty/whitespace', () => {
        expect(
            resolveDisplayName(
                {
                    nickname: '',
                    full_name: '   ',
                    name: null,
                    username: '',
                    email: undefined,
                },
                'Member',
            ),
        ).toBe('Member');
    });

    it('trims whitespace from the chosen value', () => {
        expect(
            resolveDisplayName({
                nickname: '  Crash  ',
            }),
        ).toBe('Crash');
    });

    it('skips empty-string fields so they do not shadow lower-priority values', () => {
        // Without skip behaviour, an empty nickname would return '' and never
        // reach full_name. Guard against that regression.
        expect(
            resolveDisplayName({
                nickname: '',
                full_name: 'Sarah',
            }),
        ).toBe('Sarah');
    });
});

describe('resolveFirstName', () => {
    it('returns only the first whitespace-delimited token of the resolved name', () => {
        expect(
            resolveFirstName({
                full_name: 'Sarah Johnson',
            }),
        ).toBe('Sarah');
        expect(
            resolveFirstName({
                nickname: 'Maria Anne Lopez',
            }),
        ).toBe('Maria');
    });

    it('honours nickname priority when picking the first token', () => {
        expect(
            resolveFirstName({
                nickname: 'Crash',
                full_name: 'Sarah Johnson',
            }),
        ).toBe('Crash');
    });

    it('collapses leading/multi-space whitespace before splitting', () => {
        expect(
            resolveFirstName({
                full_name: '  Maria   Anne   Lopez  ',
            }),
        ).toBe('Maria');
    });

    it('returns the fallback when profile is null', () => {
        expect(resolveFirstName(null)).toBe('Someone');
        expect(resolveFirstName(null, 'Member')).toBe('Member');
    });
});
