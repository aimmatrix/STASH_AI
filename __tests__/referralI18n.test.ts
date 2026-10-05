import fs from 'fs';
import path from 'path';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';

const source = fs.readFileSync(path.join(__dirname, '../components/referral/ReferralGrantedModal.tsx'), 'utf8');
const keys = [...source.matchAll(/translateUiString\((['"])((?:\\.|(?!\1).)*)\1\)/g)].map(m => m[2]);
// Existing shared offer copy also supplies the Android button and renewal line.
keys.push('Try Pro free for {days} days', 'Then {price} a year. Cancel anytime.', 'Then {price} a month. Cancel anytime.');
it('extracts the new referral copy', () => {
    expect(keys).toContain('View Pro plans');
    expect(keys).toContain("Thanks for joining with a friend's invite!");
});
it.each(SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en'))('translates referral invitation copy in %s', lang => {
    const table = getAutoTranslations(lang) ?? {};
    for (const key of keys) {
        expect(table[key]?.trim()).toBeTruthy();
        expect(table[key]).not.toBe(key);
        for (const token of key.match(/\{[a-z]+\}/g) ?? []) expect(table[key]).toContain(token);
    }
});

it('live referral banners never promise both users fourteen days', () => {
    for (const file of ['app/add-friend/[username].tsx', 'app/(tabs)/goals/[id].tsx']) {
        const bannerSource = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
        expect(bannerSource).not.toMatch(/both get 14 days/);
    }
});
it.each(SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en'))('translates the honest referral banner in %s', lang => {
    const key = 'Save towards a goal together.';
    expect(getAutoTranslations(lang)?.[key]).toBeTruthy();
    expect(getAutoTranslations(lang)?.[key]).not.toBe(key);
});

it('in-app referral surfaces do not point at "the app" for eligibility details they are already inside', () => {
    for (const file of ['app/profile/referrals.tsx', 'app/add-friend/[username].tsx', 'app/(tabs)/goals/[id].tsx']) {
        expect(fs.readFileSync(path.join(__dirname, '..', file), 'utf8')).not.toContain('See referral rewards and eligibility in the app');
    }
    const table = getAutoTranslations('de') ?? {};
    // The retired sources keep no orphaned translations (the lifecycle email is server English).
    expect(table['Invite a friend. See referral rewards and eligibility in the app.']).toBeUndefined();
    expect(table['Save towards a goal together. See referral rewards and eligibility in the app.']).toBeUndefined();
});

it('outgoing referral and campaign shares do not promise a store trial', () => {
    const shareSource = fs.readFileSync(path.join(__dirname, '../lib/referral.ts'), 'utf8');
    expect(shareSource.slice(shareSource.indexOf('export async function shareInvite'))).not.toMatch(/get a free week|gets? a free week/);
    expect(fs.readFileSync(path.join(__dirname, '../app/profile/referrals.tsx'), 'utf8')).not.toMatch(/gets a free week/);
});

it.each(SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en'))('translates eligibility-neutral shares in %s', lang => {
    const keys = ["Save money together on Stash AI — join me in a shared goal. 🤝", "I'm doing the Stash AI Summer Challenge — daily challenges on a budget, real prizes. Join me. ☀️", "I'm in the Stash AI back-to-school giveaway — a MacBook Neo, and every day you log a spend is a ticket. Join with my link. 🎒"];
    for (const key of keys) {
        expect(getAutoTranslations(lang)?.[key]).toBeTruthy();
        expect(getAutoTranslations(lang)?.[key]).not.toBe(key);
    }
});
