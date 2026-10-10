import {
    cleanAttributionKey,
    cleanUtmSource,
    createDeepLinkDeduper,
    parseDeepLinkAttribution,
} from '../lib/deepLinkAttribution';

describe('cleanAttributionKey', () => {
    it('keeps a known family and reports everything else as other', () => {
        expect(cleanAttributionKey('email_d1_setup')).toBe('email_d1_setup');
        expect(cleanAttributionKey('pro_ending_d3')).toBe('other'); // not a registered touch
        expect(cleanAttributionKey('a@b.co')).toBe('other');
        expect(cleanAttributionKey('k'.repeat(200))).toBe('other');
        expect(cleanAttributionKey(undefined)).toBeNull();
        expect(cleanAttributionKey('')).toBeNull();
        expect(cleanAttributionKey('   ')).toBeNull();
    });

    it('never forwards a handle, id or date; recipient suffixes are dropped', () => {
        expect(cleanAttributionKey('alice.smith')).toBe('other');
        expect(cleanAttributionKey('alice_smith')).toBe('other');
        expect(cleanAttributionKey('friend_request:alice_smith')).toBe('friend_request');
        expect(cleanAttributionKey('friend_request:alice.smith')).toBe('friend_request');
        expect(cleanAttributionKey('friend_request:3f2a9c1e-1111-4222-8333-444455556666:reminder')).toBe('friend_request:reminder');
        expect(cleanAttributionKey('adhoc:pro_ending:2026-09')).toBe('adhoc:pro_ending');
        expect(cleanAttributionKey('adhoc:alice_smith:2026-09')).toBe('adhoc');
        expect(cleanAttributionKey('tips:sep2026_three_things')).toBe('tips:sep2026_three_things');
        expect(cleanAttributionKey('winback_monthly:2')).toBe('winback_monthly:2');
        expect(cleanAttributionKey('split_bill_invite:3f2a9c1e-1111-4222-8333-444455556666:9f2a9c1e-1111-4222-8333-444455556666')).toBe('split_bill_invite');
        expect(cleanAttributionKey('Adhoc:Pro_Ending')).toBe('adhoc:pro_ending');
        expect(cleanAttributionKey('constructor')).toBe('other');
        expect(cleanAttributionKey('__proto__')).toBe('other');
        expect(cleanAttributionKey('::')).toBe('other');
    });
});

describe('cleanUtmSource', () => {
    it('maps onto a static allowlist and never echoes free text', () => {
        expect(cleanUtmSource('email')).toBe('email');
        expect(cleanUtmSource('TikTok')).toBe('tiktok');
        expect(cleanUtmSource('app_store')).toBe('app_store');
        expect(cleanUtmSource('lifecycle')).toBe('lifecycle');
        expect(cleanUtmSource('alice.smith')).toBe('other');
        expect(cleanUtmSource('some-newsletter')).toBe('other');
        expect(cleanUtmSource('')).toBeNull();
        expect(cleanUtmSource(null)).toBeNull();
    });
});

describe('createDeepLinkDeduper', () => {
    it('skips the cold-start double delivery but emits a later reopen', () => {
        let t = 1_000_000;
        const shouldEmit = createDeepLinkDeduper(() => t);
        const url = 'stashai://promo-offer?utm_campaign=winback';
        expect(shouldEmit(url)).toBe(true);
        t += 1000;
        expect(shouldEmit(url)).toBe(false);
        t += 9000; // +10s from the first sighting
        expect(shouldEmit(url)).toBe(true);
        t += 1000;
        expect(shouldEmit(url)).toBe(false);
    });

    it('does not treat a different URL as a duplicate', () => {
        let t = 0;
        const shouldEmit = createDeepLinkDeduper(() => t);
        expect(shouldEmit('stashai://a?utm_campaign=x')).toBe(true);
        t += 100;
        expect(shouldEmit('stashai://b?utm_campaign=x')).toBe(true);
    });
});

describe('parseDeepLinkAttribution', () => {
    it('reads the three attribution params from a universal link and drops the host and other params', () => {
        const out = parseDeepLinkAttribution(
            'https://stashai.co.uk/join/AB12CD?utm_source=email&utm_campaign=adhoc:pro_ending:2026-09&touch_key=email_d3_trial&ref=secret&email=me%40x.com#frag',
        );
        expect(out).toEqual({
            path: '/join/:code',
            utm_source: 'email',
            utm_medium: null,
            utm_campaign: 'adhoc:pro_ending',
            touch_key: 'email_d3_trial',
        });
        expect(JSON.stringify(out)).not.toMatch(/secret|stashai\.co\.uk|me@x|AB12CD/);
    });

    it('treats the host of a custom-scheme link as the route', () => {
        expect(parseDeepLinkAttribution('stashai://promo-offer?utm_campaign=winback_monthly:1')).toEqual({
            path: '/promo-offer',
            utm_source: null,
            utm_medium: null,
            utm_campaign: 'winback_monthly:1',
            touch_key: null,
        });
        expect(parseDeepLinkAttribution('stashai://goals/3f2a9c1e-1111-4222-8333-444455556666?touch_key=d1_log')?.path).toBe('/goals/:id');
    });

    it('maps utm_source to the allowlist and drops handles from the campaign and the path', () => {
        expect(
            parseDeepLinkAttribution('https://stashai.co.uk/add-friend/alice.smith?utm_source=alice.smith&utm_campaign=friend_request:alice.smith'),
        ).toEqual({
            path: '/add-friend/:code',
            utm_source: 'other',
            utm_medium: null,
            utm_campaign: 'friend_request',
            touch_key: null,
        });
        expect(parseDeepLinkAttribution('https://stashai.co.uk/%61dd-friend/alice.smith?utm_source=push')?.path).toBe('/add-friend/:code');
        expect(parseDeepLinkAttribution('https://stashai.co.uk/%6Aoin/AB12CD?utm_source=push')?.path).toBe('/join/:code');
    });

    it('returns null for a value that fails to decode instead of sending it raw', () => {
        expect(parseDeepLinkAttribution('https://x.co/p?utm_campaign=alice%E0%A4%A')).toBeNull();
        expect(parseDeepLinkAttribution('https://x.co/p?utm_source=alice.smith%E0%A4%A&utm_campaign=ok')).toEqual({
            path: '/p',
            utm_source: null,
            utm_medium: null,
            utm_campaign: 'other',
            touch_key: null,
        });
    });

    it('keeps an owner-made campaign id and a known utm_medium, and sends anything else as other', () => {
        const link = parseDeepLinkAttribution(
            'https://stashai.co.uk/join/AB12CD?utm_source=tiktok&utm_medium=Creator&utm_campaign=ng_payday_oct26',
        );
        expect(link).toEqual({
            path: '/join/:code',
            utm_source: 'tiktok',
            utm_medium: 'creator',
            utm_campaign: 'ng_payday_oct26',
            touch_key: null,
        });
        expect(parseDeepLinkAttribution('https://x.co/?utm_medium=alice.smith&utm_source=qr')?.utm_medium).toBe('other');
        // The id shape is the privacy rule: a market prefix and lowercase words only.
        expect(parseDeepLinkAttribution('https://x.co/?utm_campaign=ng_Alice.Smith')?.utm_campaign).toBe('other');
        expect(parseDeepLinkAttribution('https://x.co/?utm_campaign=ng_' + 'a'.repeat(60))?.utm_campaign).toBe('other');
    });

    it('returns null when there is no attribution, so nothing is sent', () => {
        expect(parseDeepLinkAttribution('stashai://quick-expense')).toBeNull();
        expect(parseDeepLinkAttribution('https://stashai.co.uk/join/AB12CD?ref=abc')).toBeNull();
        // A typed campaign is not a known touch: it ships as 'other', never as typed.
        expect(parseDeepLinkAttribution('https://x.co/?utm_campaign=a@b.co')?.utm_campaign).toBe('other');
        expect(parseDeepLinkAttribution('https://x.co/?utm_campaign=alice_smith')?.utm_campaign).toBe('other');
        expect(parseDeepLinkAttribution('https://x.co/?utm_campaign=friend_request:alice_smith')?.utm_campaign).toBe('friend_request');
        // utm_source is an allowlist: an unknown value ships as 'other', never as typed.
        const other = parseDeepLinkAttribution('https://x.co/?utm_source=a@b.co');
        expect(other?.utm_source).toBe('other');
        expect(JSON.stringify(other)).not.toContain('a@b');
        expect(parseDeepLinkAttribution(null)).toBeNull();
    });
});
