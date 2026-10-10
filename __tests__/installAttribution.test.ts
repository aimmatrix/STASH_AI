/**
 * lib/installAttribution.ts: what an install / account may say about where it came from.
 * Pure rules: a source, a method and a confidence, 'unknown' kept honest, and nothing but
 * static-list values (or a campaign id of the owner-made shape) ever leaves the device.
 */

import {
    ATTRIBUTION_METHODS,
    ATTRIBUTION_SOURCES,
    UNKNOWN_TOUCH,
    captureLagDays,
    cleanCampaign,
    cleanCampaignId,
    mergeTouch,
    parseStoredAttribution,
    touchFromAppsFlyer,
    touchFromCode,
    touchFromDeepLink,
    touchFromInstallReferrer,
    touchRank,
    withinAcquisitionWindow,
    type AttributionTouch,
    type StoredAttribution,
} from '../lib/installAttribution';

const NOW = new Date('2026-10-12T10:00:00Z');

describe('campaign ids', () => {
    it('accepts a market prefix and 1-5 lowercase words, and nothing else', () => {
        expect(cleanCampaignId('uk_student_oct26')).toBe('uk_student_oct26');
        expect(cleanCampaignId('NG_Payday_Oct26')).toBe('ng_payday_oct26');
        expect(cleanCampaignId('gl_launch')).toBe('gl_launch');
        for (const bad of ['student', 'uk', 'uk_', 'uk__x', 'uk_alice.smith', 'us_x', 'uk_a_b_c_d_e_f', 'uk_' + 'a'.repeat(40), '', null, 3]) {
            expect(cleanCampaignId(bad as never)).toBeNull();
        }
    });

    it('sends any other campaign as "other", never as typed, and keeps known touch keys', () => {
        expect(cleanCampaign('alice_smith')).toBe('other');
        expect(cleanCampaign('a@b.co')).toBe('other');
        expect(cleanCampaign('friend_request:alice_smith')).toBe('friend_request');
        expect(cleanCampaign('uk_student_oct26')).toBe('uk_student_oct26');
        expect(cleanCampaign('')).toBeNull();
        expect(cleanCampaign(undefined)).toBeNull();
    });

    it('every campaign it can produce fits the profiles.acquisition_campaign constraint', () => {
        const dbShape = /^[A-Za-z0-9_:]{1,40}$/;
        for (const raw of ['uk_student_oct26', 'friend_request:x', 'adhoc:pro_ending:2026-09', 'winback_monthly:1', 'whatever', 'JSMCC']) {
            const out = cleanCampaign(raw);
            expect(out === null || dbShape.test(out)).toBe(true);
        }
    });
});

describe('Play Install Referrer', () => {
    it('reads a tagged link as a high-confidence campaign touch', () => {
        expect(touchFromInstallReferrer('utm_source=tiktok&utm_medium=creator&utm_campaign=ng_payday_oct26')).toEqual({
            source: 'tiktok', medium: 'creator', campaign: 'ng_payday_oct26', method: 'play_install_referrer', confidence: 'high',
        });
    });

    it('reads an unlinked Play install as low-confidence store-organic, so it can never beat a real campaign', () => {
        const organic = touchFromInstallReferrer('utm_source=google-play&utm_medium=organic');
        expect(organic).toEqual({ source: 'google_play', medium: 'organic', campaign: null, method: 'play_install_referrer', confidence: 'low' });
        const campaign = touchFromInstallReferrer('utm_source=instagram&utm_medium=social&utm_campaign=uk_student_oct26') as AttributionTouch;
        expect(touchRank(campaign)).toBeGreaterThan(touchRank(organic as AttributionTouch));
    });

    it('decodes the encoded form and ignores a duplicate key', () => {
        const t = touchFromInstallReferrer('utm_source%3Dtiktok'.replace(/%3D/g, '=') + '&utm_source=youtube&utm_medium=Paid%20Social');
        expect(t?.source).toBe('tiktok');
        expect(t?.medium).toBe('paid_social');
    });

    it('maps an unlisted source to other and sends nothing typed', () => {
        const t = touchFromInstallReferrer('utm_source=alice.smith&utm_campaign=alice_smith&utm_medium=a@b.co');
        expect(t).toEqual({ source: 'other', medium: 'other', campaign: 'other', method: 'play_install_referrer', confidence: 'high' });
        expect(JSON.stringify(t)).not.toMatch(/alice|a@b/);
    });

    it('returns null when there is nothing to learn', () => {
        for (const raw of ['', '   ', 'utm_source=(not set)&utm_medium=(not set)', 'gclid=abc123', 'ref=ABCD', null, undefined, 7]) {
            expect(touchFromInstallReferrer(raw as never)).toBeNull();
        }
        // A click id or raw referrer text is never carried through.
        expect(JSON.stringify(touchFromInstallReferrer('utm_source=tiktok&gclid=SECRET123&anid=admob'))).not.toContain('SECRET');
    });

    it('survives a value that fails to decode', () => {
        expect(touchFromInstallReferrer('utm_source=tiktok&utm_campaign=%E0%A4%A')?.campaign).toBeNull();
    });
});

describe('AppsFlyer conversion data', () => {
    it('stores a tagged first-launch install as a medium-confidence touch with a mapped source', () => {
        expect(touchFromAppsFlyer({ is_first_launch: true, af_status: 'Non-organic', media_source: 'tiktok_for_business', campaign: 'ng_payday_oct26' })).toEqual({
            source: 'tiktok', medium: null, campaign: 'ng_payday_oct26', method: 'appsflyer', confidence: 'medium',
        });
        expect(touchFromAppsFlyer({ is_first_launch: 'true', af_status: 'Non-organic', media_source: 'Apple Search Ads' })?.source).toBe('apple_search_ads');
        expect(touchFromAppsFlyer({ is_first_launch: true, af_status: 'Non-organic', media_source: 'some_network', campaign: 'Typed By A Person' })).toMatchObject({
            source: 'other', campaign: 'other',
        });
    });

    it('stores AppsFlyer "Organic" as unknown/low, never as organic', () => {
        expect(touchFromAppsFlyer({ is_first_launch: true, af_status: 'Organic' })).toEqual({
            source: 'unknown', medium: null, campaign: null, method: 'appsflyer', confidence: 'low',
        });
        expect(touchFromAppsFlyer({ is_first_launch: true, af_status: 'Non-organic', media_source: 'restricted' })?.source).toBe('unknown');
    });

    it('ignores later callbacks, unreadable payloads and the nested legacy shape is unwrapped', () => {
        expect(touchFromAppsFlyer({ is_first_launch: false, af_status: 'Non-organic', media_source: 'tiktok' })).toBeNull();
        expect(touchFromAppsFlyer({ af_status: 'Organic' })).toBeNull();
        expect(touchFromAppsFlyer({ is_first_launch: true })).toBeNull();
        expect(touchFromAppsFlyer(null)).toBeNull();
        expect(touchFromAppsFlyer('x')).toBeNull();
        expect(touchFromAppsFlyer({ status: 'success', data: { is_first_launch: true, af_status: 'Non-organic', media_source: 'instagram' } })?.source).toBe('instagram');
    });

    it('never carries ids, click times or other payload fields', () => {
        const t = touchFromAppsFlyer({ is_first_launch: true, af_status: 'Non-organic', media_source: 'tiktok', af_ad_id: 'AD-123', idfa: 'IDFA-XYZ', install_time: '2026-10-01', click_time: 'x' });
        expect(JSON.stringify(t)).not.toMatch(/AD-123|IDFA|install_time|click_time/);
    });
});

describe('deep links', () => {
    it('a campaign utm is a medium-confidence acquisition touch', () => {
        expect(touchFromDeepLink({ utm_source: 'tiktok', utm_medium: 'creator', utm_campaign: 'ng_payday_oct26' })).toEqual({
            source: 'tiktok', medium: 'creator', campaign: 'ng_payday_oct26', method: 'deep_link', confidence: 'medium',
        });
    });

    it('email, push and lifecycle links reach an existing install: re-engagement, never acquisition', () => {
        for (const utm_source of ['email', 'push', 'lifecycle']) {
            expect(touchFromDeepLink({ utm_source, utm_medium: 'email', utm_campaign: 'email_d3_no_log' })).toBeNull();
        }
        expect(touchFromDeepLink({ utm_source: null, utm_medium: null, utm_campaign: 'uk_student_oct26' })).toBeNull();
    });
});

describe('codes', () => {
    it('are the person\'s own action: high confidence, and only a public creator code rides along', () => {
        expect(touchFromCode('creator', 'jsmcc')).toEqual({ source: 'creator', medium: 'creator', campaign: 'JSMCC', method: 'creator_code', confidence: 'high' });
        expect(touchFromCode('creator', 'not a code!').campaign).toBeNull();
        expect(touchFromCode('creator', null).campaign).toBeNull();
        expect(touchFromCode('referral')).toEqual({ source: 'referral', medium: 'referral', campaign: null, method: 'referral_code', confidence: 'high' });
        expect(touchFromCode('web_handoff')).toEqual({ source: 'web_money_check', medium: 'web', campaign: null, method: 'web_handoff', confidence: 'high' });
    });

    it('never send a referral or hand-off code, even if one is passed', () => {
        expect(JSON.stringify(touchFromCode('referral', 'ABCD2345'))).not.toContain('ABCD2345');
        expect(JSON.stringify(touchFromCode('web_handoff', 'ABCDEFGHJK'))).not.toContain('ABCDEFGHJK');
    });
});

describe('merging', () => {
    const stored = (t: AttributionTouch): StoredAttribution => ({ ...t, captured_at: '2026-10-01T00:00:00.000Z' });
    const deep = touchFromDeepLink({ utm_source: 'tiktok', utm_medium: null, utm_campaign: null }) as AttributionTouch;
    const organic = touchFromInstallReferrer('utm_source=google-play&utm_medium=organic') as AttributionTouch;
    const play = touchFromInstallReferrer('utm_source=instagram&utm_medium=social') as AttributionTouch;
    const creator = touchFromCode('creator', 'JSMCC');
    const af = touchFromAppsFlyer({ is_first_launch: true, af_status: 'Non-organic', media_source: 'meta' }) as AttributionTouch;

    it('ranks codes over a Play referrer over AppsFlyer over a deep link over store-organic over unknown', () => {
        const order = [creator, play, af, deep, organic, UNKNOWN_TOUCH].map(touchRank);
        expect(order).toEqual([...order].sort((a, b) => b - a));
        expect(new Set(order).size).toBe(order.length);
        expect(touchRank(UNKNOWN_TOUCH)).toBe(0);
    });

    it('writes the first answer, even unknown, and lets a stronger touch replace it', () => {
        const first = mergeTouch(null, UNKNOWN_TOUCH, NOW);
        expect(first.changed).toBe(true);
        expect(first.next.captured_at).toBe(NOW.toISOString());
        expect(mergeTouch(first.next, deep, NOW).changed).toBe(true);
    });

    it('never downgrades, and an equal touch keeps the first', () => {
        expect(mergeTouch(stored(creator), deep, NOW)).toEqual({ next: stored(creator), changed: false });
        expect(mergeTouch(stored(play), organic, NOW).changed).toBe(false);
        const other = touchFromDeepLink({ utm_source: 'instagram', utm_medium: null, utm_campaign: null }) as AttributionTouch;
        expect(mergeTouch(stored(deep), other, NOW).next.source).toBe('tiktok');
    });

    it('a creator code beats anything the install carried', () => {
        expect(mergeTouch(stored(play), creator, NOW).next.method).toBe('creator_code');
    });
});

describe('install age', () => {
    it('lets a deep link or conversion claim acquisition only in the first 7 days', () => {
        const installed = new Date('2026-10-08T00:00:00Z');
        expect(withinAcquisitionWindow(installed, NOW)).toBe(true);
        expect(withinAcquisitionWindow(new Date('2026-09-01T00:00:00Z'), NOW)).toBe(false);
        expect(withinAcquisitionWindow(null, NOW)).toBe(true);
    });

    it('reports capture lag in whole days, or null when unknown or in the future', () => {
        expect(captureLagDays(new Date('2026-10-09T10:00:00Z'), NOW)).toBe(3);
        expect(captureLagDays(null, NOW)).toBeNull();
        expect(captureLagDays(new Date('2026-12-01T00:00:00Z'), NOW)).toBeNull();
    });
});

describe('stored record', () => {
    it('round-trips and rejects anything off the lists', () => {
        const record = { ...touchFromCode('creator', 'JSMCC'), captured_at: NOW.toISOString() };
        expect(parseStoredAttribution(JSON.stringify(record))).toEqual(record);
        expect(parseStoredAttribution('not json')).toBeNull();
        expect(parseStoredAttribution(JSON.stringify({ ...record, method: 'guess' }))).toBeNull();
        expect(parseStoredAttribution(JSON.stringify({ ...record, confidence: 'certain' }))).toBeNull();
        expect(parseStoredAttribution(JSON.stringify({ ...record, source: 'alice.smith' }))?.source).toBe('other');
        expect(parseStoredAttribution(null)).toBeNull();
    });

    it('lists unknown among the sources and methods', () => {
        expect(ATTRIBUTION_SOURCES).toContain('unknown');
        expect(ATTRIBUTION_METHODS).toContain('unknown');
    });
});
