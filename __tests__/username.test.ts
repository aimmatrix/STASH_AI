import { validateUsernameFormat } from '../lib/username';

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
    test('rejects dots as bad_chars', () => {
        expect(validateUsernameFormat('jane.doe')).toEqual({ ok: false, reason: 'bad_chars' });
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
