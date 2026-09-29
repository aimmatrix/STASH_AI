/**
 * Guards lib/attributionKeys.ts against going stale. The allowlist is the only
 * thing that lets a touch / campaign name reach analytics, so a new server
 * touch that is not on it would silently be reported as 'other'. This scans the
 * edge functions for touch-key literals and fails when one is missing.
 *
 * The scan is deliberately simple (regexes over source text). Keys a sender
 * builds at run time are covered by the template-literal pattern (only the
 * literal parts are checked) and are documented in lib/attributionKeys.ts.
 */

import * as fs from 'fs';
import * as path from 'path';
import { canonicalTouchKey, TOUCH_CAMPAIGNS, TOUCH_FAMILIES } from '../lib/attributionKeys';
import { cleanAttributionKey } from '../lib/deepLinkAttribution';

const FUNCTIONS_DIR = path.join(__dirname, '..', 'supabase', 'functions');

function read(rel: string): string {
    return fs.readFileSync(path.join(FUNCTIONS_DIR, rel), 'utf8');
}

function sourceFiles(): string[] {
    const files: string[] = [];
    for (const entry of fs.readdirSync(FUNCTIONS_DIR, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const dir = path.join(FUNCTIONS_DIR, entry.name);
        for (const f of fs.readdirSync(dir)) {
            if (/\.ts$/.test(f) && !/\.test\.ts$/.test(f)) files.push(`${entry.name}/${f}`);
        }
    }
    return files;
}

interface Found {
    literal: string;
    source: string;
}

function matches(text: string, re: RegExp, group = 1): string[] {
    return Array.from(text.matchAll(re), (m) => m[group]);
}

/** Every touch-key literal the server can send, with the file it came from. */
function scanServerTouchKeys(): Found[] {
    const found: Found[] = [];
    const add = (literals: string[], source: string) => literals.forEach((literal) => found.push({ literal, source }));

    for (const rel of sourceFiles()) {
        const text = read(rel);
        // const TOUCH_KEY = 'tips:sep2026_three_things'; WINBACK_TOUCH_PREFIX = 'winback_monthly'
        add(matches(text, /\b(?:TOUCH_KEY|WINBACK_TOUCH_PREFIX)\s*=\s*'([^']+)'/g), rel);
        // touchKey: 'adhoc:pro_ending:2026-09'  |  touchKey: `friend_request:${requestId}`
        add(matches(text, /\btouchKey:\s*'([^']+)'/g), rel);
        add(matches(text, /\btouchKey:\s*`([^`]+)`/g), rel);
        // return `friend_request:${requestId}:reminder` in a *TouchKey() helper
        add(matches(text, /function \w*TouchKey\([^)]*\)[^{]*\{\s*return\s*`([^`]+)`/g), rel);
        // push data: { type: 'friend_request', ... } (multi-line ok, no nested braces before `type`)
        add(matches(text, /\bdata:\s*\{[^{}]*?\btype:\s*'([a-z0-9_]+)'/g), rel);
        // notify-chore builds `{ type: 'family_link', ... }` as a bare payload argument
        if (rel.startsWith('notify-')) add(matches(text, /\{\s*type:\s*'(family_[a-z_]+)'/g), rel);
    }

    // lifecycle-push touch definitions: { key: 'd1_log', channel: 'push', ... }
    add(matches(read('_shared/lifecycleTouches.ts'), /\{\s*key:\s*'([a-z0-9_]+)'/g), '_shared/lifecycleTouches.ts');

    // sendProductEmail logs `email:<template>` for every EmailTemplateKey
    const templates = /export type EmailTemplateKey =([^;]+);/.exec(read('_shared/emailTemplates.ts'));
    if (templates) add(matches(templates[1], /'([a-z_]+)'/g).map((t) => `email:${t}`), '_shared/emailTemplates.ts');

    // emailPolicy: the retired drip keys and the transactional key lists
    const policy = read('_shared/emailPolicy.ts');
    for (const name of ['CAP_EXEMPT_TOUCH_KEYS', 'TRANSACTIONAL_TOUCH_KEYS', 'TRANSACTIONAL_TOUCH_PREFIXES']) {
        const block = new RegExp(`${name}[^=]*=\\s*\\[([^\\]]+)\\]`).exec(policy);
        if (block) add(matches(block[1], /'([^']+)'/g), `_shared/emailPolicy.ts (${name})`);
    }
    return found;
}

/**
 * The part of a literal that is a family / campaign: `${...}` parts (ids), a
 * trailing ':' (a prefix) and 'YYYY-MM' months are recipient- or date-specific
 * and never reported.
 */
function reportable(literal: string): string {
    return literal
        .split(':')
        .filter((segment) => segment !== '' && !segment.includes('${') && !/^\d{4}-\d{2}$/.test(segment))
        .join(':');
}

describe('attribution allowlist is in step with the server senders', () => {
    const found = scanServerTouchKeys();

    it('finds the senders it is meant to guard (a broken scan must not pass silently)', () => {
        const literals = found.map((f) => reportable(f.literal));
        for (const expected of [
            'd1_log',
            'inactive_2d',
            'd6_checkin',
            'email_d3_no_log',
            'email_welcome',
            'email:pro_thanks',
            'adhoc:pro_ending',
            'adhoc:pro_offer',
            'tips:sep2026_three_things',
            'promo:sep2026_giveaway_teaser',
            'review_ask:app_store_v1',
            'finish_signup',
            'adhoc_winback_7d',
            'winback_monthly',
            'friend_request:reminder',
            'friend_request',
            'split_bill_invite',
            'lifecycle',
            'card_due',
        ]) {
            expect(literals).toContain(expected);
        }
        expect(found.length).toBeGreaterThan(50);
    });

    it('lists every touch key the server sends, with recipient parts dropped', () => {
        const missing = found
            .map((f) => ({ ...f, key: reportable(f.literal) }))
            .filter(({ key }) => key.length > 0 && canonicalTouchKey(key) !== key)
            .map(({ key, source }) => `${key}  (${source})`);
        // A failure here means: add the family (and campaign) to lib/attributionKeys.ts.
        expect(Array.from(new Set(missing))).toEqual([]);
    });

    it('never lets a recipient id through for the dynamic senders', () => {
        const uuid = '3f2a9c1e-1111-4222-8333-444455556666';
        expect(cleanAttributionKey(`friend_request:${uuid}`)).toBe('friend_request');
        expect(cleanAttributionKey(`friend_request:${uuid}:reminder`)).toBe('friend_request:reminder');
        expect(cleanAttributionKey(`split_bill_invite:${uuid}:${uuid}`)).toBe('split_bill_invite');
        expect(cleanAttributionKey(`iou_mirror:${uuid}`)).toBe('iou_mirror');
    });
});

describe('the allowlist itself', () => {
    it('is lowercase, colon-free and has no duplicates', () => {
        expect(new Set(TOUCH_FAMILIES).size).toBe(TOUCH_FAMILIES.length);
        for (const family of TOUCH_FAMILIES) expect(family).toMatch(/^[a-z0-9_]+$/);
        for (const [family, campaigns] of Object.entries(TOUCH_CAMPAIGNS)) {
            expect(TOUCH_FAMILIES).toContain(family);
            for (const campaign of campaigns) expect(campaign).toMatch(/^[a-z0-9_]+$/);
        }
    });
});
