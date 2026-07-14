/**
 * __tests__/networkContext.test.ts
 *
 * NetworkContext must probe only EXPO_PUBLIC_SUPABASE_URL — never a stale
 * hardcoded fallback. getSupabaseProbeUrl() is the single selection point.
 */

import * as fs from 'fs';
import * as path from 'path';
import { getSupabaseProbeUrl } from '../lib/networkProbeUrl';

const ENV_KEY = 'EXPO_PUBLIC_SUPABASE_URL';
const STALE_FALLBACK_PATTERNS = [
    'https://placeholder.supabase.co',
    'https://stashai.supabase.co',
    'supabase.co/rest/v1/',
];

describe('getSupabaseProbeUrl', () => {
    const original = process.env[ENV_KEY];

    afterEach(() => {
        if (original === undefined) {
            delete process.env[ENV_KEY];
        } else {
            process.env[ENV_KEY] = original;
        }
    });

    it('returns null when env is unset', () => {
        delete process.env[ENV_KEY];
        expect(getSupabaseProbeUrl()).toBeNull();
    });

    it('returns null when env is blank/whitespace', () => {
        process.env[ENV_KEY] = '   ';
        expect(getSupabaseProbeUrl()).toBeNull();
    });

    it('returns trimmed env URL when set', () => {
        process.env[ENV_KEY] = '  https://abc.supabase.co  ';
        expect(getSupabaseProbeUrl()).toBe('https://abc.supabase.co');
    });

    it('never returns a hardcoded stale fallback', () => {
        delete process.env[ENV_KEY];
        const url = getSupabaseProbeUrl();
        for (const pattern of STALE_FALLBACK_PATTERNS) {
            expect(url).not.toBe(pattern);
        }
    });
});

describe('NetworkContext source wiring', () => {
    it('uses getSupabaseProbeUrl instead of a baked-in URL', () => {
        const src = fs.readFileSync(
            path.join(__dirname, '../context/NetworkContext.tsx'),
            'utf8',
        );
        expect(src).toContain('getSupabaseProbeUrl');
        expect(src).not.toMatch(/const supabaseUrl\s*=\s*['"]https?:\/\//);
        for (const pattern of STALE_FALLBACK_PATTERNS) {
            expect(src).not.toContain(pattern);
        }
    });
});
