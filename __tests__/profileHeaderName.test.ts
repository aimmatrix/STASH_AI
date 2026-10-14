/**
 * __tests__/profileHeaderName.test.ts
 *
 * The Profile header could show the account email as the person's name
 * (`nickname ?? username ?? email`). It now follows the preferred-name contract:
 * preferred name, else @username, else a neutral "Add your name" — never email.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import { profileHeaderName } from '../lib/preferredName';

describe('profileHeaderName', () => {
    it('uses the preferred name first', () => {
        expect(profileHeaderName({ nickname: '  Sam  ', full_name: 'Samuel Test', username: 'sam_t' })).toBe('Sam');
        expect(profileHeaderName({ nickname: null, full_name: 'Samuel Test', username: 'sam_t' })).toBe('Samuel');
    });
    it('falls back to the @username handle', () => {
        expect(profileHeaderName({ nickname: null, full_name: null, username: 'sam_t' })).toBe('@sam_t');
        expect(profileHeaderName({ nickname: '', full_name: '  ', username: 'sam_t' })).toBe('@sam_t');
    });
    it('returns null (neutral copy) when there is neither, never an email', () => {
        expect(profileHeaderName({ nickname: null, full_name: null, username: null })).toBeNull();
        expect(profileHeaderName({ nickname: null, full_name: 'sam@example.com', username: null })).toBeNull();
    });
});

it('the Profile header never renders the email as the name', () => {
    const src = readFileSync(join(__dirname, '../app/(tabs)/profile.tsx'), 'utf8');
    expect(src).not.toMatch(/displayName = [^;]*user\?\.email/);
    expect(src).toContain('profileHeaderName(');
    expect(src).toContain("translateUiString('Add your name')");
});
