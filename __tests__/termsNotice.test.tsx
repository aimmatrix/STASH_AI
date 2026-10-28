/**
 * The one-time "We've updated our Terms" notice: who sees it (lib/termsNotice.ts), the
 * component, its translations, and its Home wiring.
 */
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fireEvent, render } from '@testing-library/react-native';

jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 34, left: 0, right: 0 }) }));
jest.mock('../components/ScreenOverlay', () => ({
    ScreenOverlay: ({ visible, children }: { visible: boolean; children: React.ReactNode }) => (visible ? children : null),
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { TermsUpdatedNotice } from '../components/TermsUpdatedNotice';
import { hasBlockingDashboardModal } from '../components/dashboard/dashboardModalSequence';
import {
    TERMS_NOTICE_VERSION,
    getTermsNoticeDue,
    markTermsNoticeSeen,
    shouldShowTermsNotice,
} from '../lib/termsNotice';
import { TERMS_NOTICE_TRANSLATIONS, TERMS_NOTICE_UI_STRINGS } from '../constants/i18n/termsNoticeStrings';

const source = (file: string) => readFileSync(join(__dirname, '..', file), 'utf8');

describe('shouldShowTermsNotice', () => {
    it('shows to accounts created before the change, once', () => {
        expect(shouldShowTermsNotice({ createdAt: '2026-06-01T10:00:00Z', seenVersion: null })).toBe(true);
        expect(shouldShowTermsNotice({ createdAt: '2026-10-28T23:59:59Z', seenVersion: null })).toBe(true);
        expect(shouldShowTermsNotice({ createdAt: '2026-06-01T10:00:00Z', seenVersion: TERMS_NOTICE_VERSION })).toBe(false);
    });

    it('a stamp from an older Terms version does not count', () => {
        expect(shouldShowTermsNotice({ createdAt: '2026-06-01T10:00:00Z', seenVersion: '2026-01-01' })).toBe(true);
    });

    it('accounts that signed up under the new Terms never see it', () => {
        expect(shouldShowTermsNotice({ createdAt: '2026-10-29T00:00:00Z', seenVersion: null })).toBe(false);
        expect(shouldShowTermsNotice({ createdAt: '2026-11-05T08:00:00Z', seenVersion: null })).toBe(false);
    });

    it('an account with no usable creation date still sees it', () => {
        expect(shouldShowTermsNotice({ createdAt: null, seenVersion: null })).toBe(true);
        expect(shouldShowTermsNotice({ createdAt: 'not a date', seenVersion: null })).toBe(true);
    });
});

describe('per-account stamp', () => {
    beforeEach(async () => {
        await AsyncStorage.clear();
    });

    it('is due until stamped, and the stamp is per account', async () => {
        expect(await getTermsNoticeDue('user-a', '2026-06-01T10:00:00Z')).toBe(true);
        await markTermsNoticeSeen('user-a');
        expect(await getTermsNoticeDue('user-a', '2026-06-01T10:00:00Z')).toBe(false);
        expect(await getTermsNoticeDue('user-b', '2026-06-01T10:00:00Z')).toBe(true);
    });
});

describe('TermsUpdatedNotice component', () => {
    const setup = (visible = true) => {
        const onReadTerms = jest.fn();
        const onDismiss = jest.fn();
        const utils = render(<TermsUpdatedNotice visible={visible} onReadTerms={onReadTerms} onDismiss={onDismiss} />);
        return { ...utils, onReadTerms, onDismiss };
    };

    it('lists the three changes, with one primary action and a link to the Terms', () => {
        const { getByText } = setup();
        for (const s of TERMS_NOTICE_UI_STRINGS) expect(getByText(s)).toBeTruthy();
        expect(getByText('Got it')).toBeTruthy();
        expect(source('components/TermsUpdatedNotice.tsx')).not.toMatch(/['">]Done['"<]/);
    });

    it('"Got it" dismisses and "Read the Terms" opens them', () => {
        const { getByText, onReadTerms, onDismiss } = setup();
        fireEvent.press(getByText('Got it'));
        expect(onDismiss).toHaveBeenCalledTimes(1);
        fireEvent.press(getByText('Read the Terms'));
        expect(onReadTerms).toHaveBeenCalledTimes(1);
    });

    it('draws nothing while hidden', () => {
        const { queryByText } = setup(false);
        expect(queryByText('Got it')).toBeNull();
    });
});

describe('translations', () => {
    it('every source is translated in all seven languages', () => {
        for (const code of ['ar', 'de', 'es', 'fr', 'it', 'nl', 'tr'] as const) {
            const table = TERMS_NOTICE_TRANSLATIONS[code]!;
            for (const s of TERMS_NOTICE_UI_STRINGS) expect(table[s]).toBeTruthy();
        }
    });

    it('is merged into the app string table', () => {
        expect(source('constants/i18n/autoStrings.ts')).toContain('TERMS_NOTICE_TRANSLATIONS[code]');
    });
});

describe('Home wiring', () => {
    const home = source('app/(tabs)/index.tsx');

    it('counts as a blocking surface while open', () => {
        expect(hasBlockingDashboardModal({
            tourVisible: false, whatsNewVisible: false, recapVisible: false, pmfVisible: false,
            paywallVisible: false, notifPromptVisible: false, subToastVisible: false, subModalVisible: false,
            billedModalVisible: false, firstRunHeroVisible: false, termsNoticeVisible: true,
        })).toBe(true);
        expect(home).toContain('termsNoticeVisible: termsNoticeVisibleRef.current');
    });

    it('waits for the free-Pro start notice and other prompts, and stamps when shown', () => {
        expect(home).toMatch(/if \(holdUpsells\) return;\n    const userId = user\.id;/);
        expect(home).toContain('void markTermsNoticeSeen(userId);');
        expect(home).toContain('<TermsUpdatedNotice');
        expect(home).toContain('Linking.openURL(LEGAL_URLS.terms)');
    });
});
