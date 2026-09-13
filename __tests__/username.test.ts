import { validateUsernameFormat, suggestUsernames, checkUsernameAvailable, setUsername, __clearAvailabilityCacheForTests } from '../lib/username';
import { supabase } from '../lib/supabase';

jest.mock('../lib/supabase', () => ({
    supabase: {
        rpc: jest.fn(),
    },
}));

const rpc = supabase.rpc as jest.Mock;

beforeEach(() => {
    rpc.mockReset();
    __clearAvailabilityCacheForTests();
});

describe('validateUsernameFormat', () => {
    test('accepts 3-char alphanumeric', () => {
        expect(validateUsernameFormat('abc')).toEqual({ ok: true, value: 'abc' });
    });
    test('accepts 20-char alphanumeric', () => {
        const s = 'a'.repeat(20);
        expect(validateUsernameFormat(s)).toEqual({ ok: true, value: s });
    });
    test('accepts underscores', () => {
        expect(validateUsernameFormat('jane_doe_42')).toEqual({ ok: true, value: 'jane_doe_42' });
    });
    test('accepts periods', () => {
        expect(validateUsernameFormat('jane.doe')).toEqual({ ok: true, value: 'jane.doe' });
    });
    test('accepts mixed periods and underscores', () => {
        expect(validateUsernameFormat('jane.doe_42')).toEqual({ ok: true, value: 'jane.doe_42' });
    });
    test('accepts leading underscore', () => {
        expect(validateUsernameFormat('_user')).toEqual({ ok: true, value: '_user' });
    });
    test('accepts trailing underscore', () => {
        expect(validateUsernameFormat('user_')).toEqual({ ok: true, value: 'user_' });
    });
    test('accepts uppercase letters', () => {
        expect(validateUsernameFormat('JaneDoe')).toEqual({ ok: true, value: 'JaneDoe' });
    });
    test('accepts all-digits', () => {
        expect(validateUsernameFormat('12345')).toEqual({ ok: true, value: '12345' });
    });
    test('rejects 2 chars as too_short', () => {
        expect(validateUsernameFormat('ab')).toEqual({ ok: false, reason: 'too_short' });
    });
    test('rejects empty as too_short', () => {
        expect(validateUsernameFormat('')).toEqual({ ok: false, reason: 'too_short' });
    });
    test('rejects 21 chars as too_long', () => {
        expect(validateUsernameFormat('a'.repeat(21))).toEqual({ ok: false, reason: 'too_long' });
    });
    test('rejects spaces as bad_chars', () => {
        expect(validateUsernameFormat('jane doe')).toEqual({ ok: false, reason: 'bad_chars' });
    });
    test('rejects leading period as bad_chars', () => {
        expect(validateUsernameFormat('.jane')).toEqual({ ok: false, reason: 'bad_chars' });
    });
    test('rejects trailing period as bad_chars', () => {
        expect(validateUsernameFormat('jane.')).toEqual({ ok: false, reason: 'bad_chars' });
    });
    test('rejects consecutive periods as bad_chars', () => {
        expect(validateUsernameFormat('jane..doe')).toEqual({ ok: false, reason: 'bad_chars' });
    });
    test('rejects hyphens as bad_chars', () => {
        expect(validateUsernameFormat('jane-doe')).toEqual({ ok: false, reason: 'bad_chars' });
    });
    test('rejects @ as bad_chars', () => {
        expect(validateUsernameFormat('@jane')).toEqual({ ok: false, reason: 'bad_chars' });
    });
    test('trims whitespace before validating', () => {
        expect(validateUsernameFormat('  jane  ')).toEqual({ ok: true, value: 'jane' });
    });
    test('trims before length check — 2-char core is still too_short', () => {
        expect(validateUsernameFormat('  ab  ')).toEqual({ ok: false, reason: 'too_short' });
    });
});

describe('suggestUsernames', () => {
    test('returns 3 suggestions for a typical name', () => {
        const out = suggestUsernames('john', 'abc-uuid');
        expect(out).toHaveLength(3);
    });
    test('all suggestions pass the format regex', () => {
        const out = suggestUsernames('jane', 'abc-uuid');
        for (const s of out) {
            expect(validateUsernameFormat(s)).toEqual({ ok: true, value: s });
        }
    });
    test('is deterministic for the same user id', () => {
        const a = suggestUsernames('john', 'fixed-user-id');
        const b = suggestUsernames('john', 'fixed-user-id');
        expect(a).toEqual(b);
    });
    test('produces different suggestions per user id', () => {
        const a = suggestUsernames('john', 'user-1');
        const b = suggestUsernames('john', 'user-2');
        // At least one suggestion must differ (the id-anchored one).
        expect(a).not.toEqual(b);
    });
    test('appends 2-digit number derived from user id as first suggestion', () => {
        const [first] = suggestUsernames('john', 'fixed-user-id');
        expect(first).toMatch(/^john_\d{2}$/);
    });
    test('appends current year as second suggestion', () => {
        const [, second] = suggestUsernames('john', 'any');
        const year = new Date().getFullYear();
        expect(second).toBe(`john_${year}`);
    });
    test('vowel-to-digit swap as third suggestion when a swappable vowel exists', () => {
        const [, , third] = suggestUsernames('john', 'any');
        // 'o' -> '0'
        expect(third).toBe('j0hn');
    });
    test('falls back to underscore-suffix when no swappable vowel', () => {
        const [, , third] = suggestUsernames('xyz', 'any');
        // no vowels — falls back to '<base>_x'
        expect(third).toBe('xyz_x');
    });
    test('truncates over-long base before suffixing', () => {
        const longBase = 'a'.repeat(20);
        const out = suggestUsernames(longBase, 'fixed-user-id');
        for (const s of out) {
            expect(s.length).toBeLessThanOrEqual(20);
        }
    });
    test('falls back to "user_*" stubs when the input has no usable characters', () => {
        const out = suggestUsernames('!!!', 'fixed-user-id');
        expect(out).toHaveLength(3);
        for (const s of out) {
            expect(validateUsernameFormat(s)).toEqual({ ok: true, value: s });
        }
    });
    test('keeps periods from the desired name in suggestions', () => {
        const [first] = suggestUsernames('jane.doe', 'fixed-user-id');
        expect(first).toMatch(/^jane\.doe_\d{2}$/);
        expect(validateUsernameFormat(first)).toEqual({ ok: true, value: first });
    });
});

describe('checkUsernameAvailable', () => {
    test('returns available:true when server says so', async () => {
        rpc.mockResolvedValueOnce({ data: { available: true }, error: null });
        const res = await checkUsernameAvailable('jane');
        expect(rpc).toHaveBeenCalledWith('check_username_available', { p_username: 'jane' });
        expect(res).toEqual({ available: true });
    });
    test('maps taken response', async () => {
        rpc.mockResolvedValueOnce({ data: { available: false, reason: 'taken' }, error: null });
        const res = await checkUsernameAvailable('jane');
        expect(res).toEqual({ available: false, reason: 'taken' });
    });
    test('maps reserved response', async () => {
        rpc.mockResolvedValueOnce({ data: { available: false, reason: 'reserved' }, error: null });
        expect(await checkUsernameAvailable('admin')).toEqual({ available: false, reason: 'reserved' });
    });
    test('maps invalid response', async () => {
        rpc.mockResolvedValueOnce({ data: { available: false, reason: 'invalid' }, error: null });
        expect(await checkUsernameAvailable('ab')).toEqual({ available: false, reason: 'invalid' });
    });
    test('returns network_error on rpc error', async () => {
        rpc.mockResolvedValueOnce({ data: null, error: { message: 'boom' } });
        expect(await checkUsernameAvailable('jane')).toEqual({ available: false, reason: 'network_error' });
    });
    test('returns network_error on thrown rejection', async () => {
        rpc.mockRejectedValueOnce(new Error('offline'));
        expect(await checkUsernameAvailable('jane')).toEqual({ available: false, reason: 'network_error' });
    });
    test('falls back to network_error when server returns an unknown reason', async () => {
        rpc.mockResolvedValueOnce({ data: { available: false, reason: 'rate_limited' }, error: null });
        expect(await checkUsernameAvailable('jane')).toEqual({ available: false, reason: 'network_error' });
    });
});

describe('setUsername', () => {
    test('returns ok:true on success', async () => {
        rpc.mockResolvedValueOnce({ data: { ok: true }, error: null });
        const res = await setUsername('jane');
        expect(rpc).toHaveBeenCalledWith('set_username', { p_username: 'jane' });
        expect(res).toEqual({ ok: true });
    });
    test('maps cooldown response with retry_after', async () => {
        rpc.mockResolvedValueOnce({
            data: { ok: false, code: 'cooldown', message: 'Try later.', retry_after: '2026-05-21T00:00:00Z' },
            error: null,
        });
        const res = await setUsername('jane');
        expect(res).toEqual({
            ok: false,
            code: 'cooldown',
            message: 'Try later.',
            retry_after: '2026-05-21T00:00:00Z',
        });
    });
    test('maps taken / invalid / reserved / unauthenticated codes', async () => {
        for (const code of ['taken', 'invalid', 'reserved', 'unauthenticated'] as const) {
            rpc.mockResolvedValueOnce({ data: { ok: false, code, message: code }, error: null });
            const res = await setUsername('jane');
            expect(res).toMatchObject({ ok: false, code });
        }
    });
    test('returns network_error on rpc error', async () => {
        rpc.mockResolvedValueOnce({ data: null, error: { message: 'boom' } });
        expect(await setUsername('jane')).toMatchObject({ ok: false, code: 'network_error' });
    });
    test('falls back to network_error when server returns an unknown code', async () => {
        rpc.mockResolvedValueOnce({ data: { ok: false, code: 'rate_limited', message: 'slow down' }, error: null });
        expect(await setUsername('jane')).toMatchObject({ ok: false, code: 'network_error' });
    });
});
