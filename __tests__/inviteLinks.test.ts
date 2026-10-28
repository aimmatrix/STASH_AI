import {
    buildInviteUrl,
    buildShareMessage,
    inviteKindFromParam,
    parseInviteUrl,
    routeForInvite,
} from '../lib/inviteLinks';

describe('invite link domain migration', () => {
    it('uses stashai.co.uk for every newly produced web link', () => {
        expect(buildInviteUrl('split', ' ab12cd ')).toBe(
            'https://stashai.co.uk/join/AB12CD?k=split',
        );
        expect(buildInviteUrl('goal', 'ZX90')).toBe(
            'https://stashai.co.uk/join/ZX90?k=goal',
        );
        expect(buildShareMessage({ kind: 'goal', code: 'SUMMER1', title: 'Summer' }))
            .toContain('https://stashai.co.uk/join/SUMMER1?k=goal');
        expect(buildShareMessage({ kind: 'goal', code: 'SUMMER1', title: 'Summer' }))
            .not.toContain('astraai.co.uk');
    });

    it('continues parsing previously shared links from the legacy host', () => {
        expect(parseInviteUrl('https://stash.astraai.co.uk/join/AB12CD?k=goal')).toEqual({
            kind: 'goal',
            code: 'AB12CD',
        });
        expect(parseInviteUrl('https://www.stash.astraai.co.uk/join/SUMMER1?k=split')).toEqual({
            kind: 'split',
            code: 'SUMMER1',
        });
        // Group challenges were removed: an old challenge link is no longer an invite.
        expect(parseInviteUrl('https://www.stash.astraai.co.uk/join/SUMMER1?k=challenge')).toBeNull();
        expect(parseInviteUrl('https://stashai.co.uk/join/SUMMER1?k=challenge')).toBeNull();
    });

    it('does not accept unrelated Astra AI hosts', () => {
        expect(parseInviteUrl('https://astraai.co.uk/join/AB12CD?k=split')).toBeNull();
        expect(parseInviteUrl('https://other.astraai.co.uk/join/AB12CD?k=split')).toBeNull();
    });
});

describe('stashai:// scheme forms', () => {
    it('parses stashai://join/<CODE> and reads the kind from ?k=', () => {
        expect(parseInviteUrl('stashai://join/AB12CD')).toEqual({ kind: 'split', code: 'AB12CD' });
        expect(parseInviteUrl('stashai://join/ab12cd?k=goal')).toEqual({ kind: 'goal', code: 'AB12CD' });
        // A retired challenge kind is not an invite any more (not silently a split).
        expect(parseInviteUrl('stashai://join/SUMMER1?k=challenge')).toBeNull();
        expect(parseInviteUrl('stashai://join/SUMMER1?k=CHALLENGE')).toBeNull();
        expect(parseInviteUrl('stashai://join/AB12CD?utm_source=x&k=GOAL')).toEqual({
            kind: 'goal',
            code: 'AB12CD',
        });
        expect(parseInviteUrl('stashai://join/AB12CD?k=nonsense')).toEqual({
            kind: 'split',
            code: 'AB12CD',
        });
    });

    it('accepts a trailing slash or fragment after the code', () => {
        expect(parseInviteUrl('stashai://join/AB12CD/')).toEqual({ kind: 'split', code: 'AB12CD' });
        expect(parseInviteUrl('stashai://join/AB12CD#top')).toEqual({ kind: 'split', code: 'AB12CD' });
    });

    it('still parses the legacy per-kind schemes', () => {
        expect(parseInviteUrl('stashai://join-split/AB12CD')).toEqual({ kind: 'split', code: 'AB12CD' });
        expect(parseInviteUrl('stashai://join-goal/AB12CD')).toEqual({ kind: 'goal', code: 'AB12CD' });
    });

    it('no longer parses the retired stashai://join-challenge/<CODE> scheme', () => {
        expect(parseInviteUrl('stashai://join-challenge/AB12CD')).toBeNull();
        expect(parseInviteUrl('stashai:///join-challenge/AB12CD')).toBeNull();
    });

    it('accepts the triple-slash form app/_layout.tsx builds for push taps', () => {
        expect(parseInviteUrl('stashai:///join-split/AB12CD')).toEqual({ kind: 'split', code: 'AB12CD' });
        expect(parseInviteUrl('stashai:///join-goal/AB12CD')).toEqual({ kind: 'goal', code: 'AB12CD' });
        expect(parseInviteUrl('stashai:///join/AB12CD?k=goal')).toEqual({ kind: 'goal', code: 'AB12CD' });
    });

    it('rejects things that are not invite links', () => {
        expect(parseInviteUrl('')).toBeNull();
        expect(parseInviteUrl('stashai://join/')).toBeNull();
        expect(parseInviteUrl('stashai://joinx/AB12CD')).toBeNull();
        expect(parseInviteUrl('https://evil.example/join/AB12CD')).toBeNull();
        expect(parseInviteUrl('stashai://add-friend/AB12CD')).toBeNull();
    });

    it('rejects a join/ code with trailing junk or more than 10 characters', () => {
        // Deliberate: the join/ form requires the code to end at / ? # or the
        // end of the string, so a mangled link is not half-read as a code.
        expect(parseInviteUrl('stashai://join/AB12CD!!')).toBeNull();
        expect(parseInviteUrl('stashai://join/ABCDEFGHIJK')).toBeNull();
    });
});

describe('inviteKindFromParam', () => {
    it('defaults to split for anything unrecognised', () => {
        expect(inviteKindFromParam(undefined)).toBe('split');
        expect(inviteKindFromParam(null)).toBe('split');
        expect(inviteKindFromParam('')).toBe('split');
        expect(inviteKindFromParam('SPLIT')).toBe('split');
        expect(inviteKindFromParam('x')).toBe('split');
    });

    it('is case-insensitive for goal', () => {
        expect(inviteKindFromParam('Goal')).toBe('goal');
    });

    it('returns null for the retired challenge kind, in any case', () => {
        expect(inviteKindFromParam('challenge')).toBeNull();
        expect(inviteKindFromParam('Challenge')).toBeNull();
    });
});

describe('routeForInvite', () => {
    it('routes a scheme-form goal invite to the goal screen', () => {
        expect(routeForInvite(parseInviteUrl('stashai://join/AB12CD?k=goal')!)).toBe('/join-goal/AB12CD');
    });
});
