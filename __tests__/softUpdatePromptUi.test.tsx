/**
 * The once-per-release "a new version is ready" prompt: the component and its Home wiring.
 * Who sees it (and when) is lib/softUpdatePrompt.ts, tested in softUpdatePrompt.test.ts.
 *
 *  - components/SoftUpdatePrompt.tsx: one primary action, a quiet way out, nothing drawn hidden.
 *  - app/(tabs)/index.tsx + dashboardModalSequence: shown through the shared blocking-modal
 *    rules, behind the quiet first days, stamped when SHOWN, opens the listing on "Update now".
 */
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fireEvent, render } from '@testing-library/react-native';

jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/ScreenOverlay', () => ({
    ScreenOverlay: ({ visible, children }: { visible: boolean; children: React.ReactNode }) => (visible ? children : null),
}));

import { SoftUpdatePrompt } from '../components/SoftUpdatePrompt';
import { hasBlockingDashboardModal, shouldDeferSecondaryPrompts } from '../components/dashboard/dashboardModalSequence';

const source = (file: string) => readFileSync(join(__dirname, '..', file), 'utf8');

describe('SoftUpdatePrompt component', () => {
    const setup = (visible = true) => {
        const onUpdate = jest.fn();
        const onDismiss = jest.fn();
        const utils = render(<SoftUpdatePrompt visible={visible} onUpdate={onUpdate} onDismiss={onDismiss} />);
        return { ...utils, onUpdate, onDismiss };
    };

    it('says what and offers one primary action with a quiet way out', () => {
        const { getByText, getAllByRole } = setup();
        expect(getByText('A new version of Stash is ready')).toBeTruthy();
        expect(getByText('Updating takes about a minute and your data stays as it is.')).toBeTruthy();
        expect(getByText('Update now')).toBeTruthy();
        expect(getByText('Not now')).toBeTruthy();
        // backdrop + primary + secondary, all real buttons; nothing is labelled "Done"
        expect(getAllByRole('button').length).toBe(3);
        expect(source('components/SoftUpdatePrompt.tsx')).not.toMatch(/['">]Done['"<]/);
    });

    it('"Update now" and "Not now" call their handlers', () => {
        const { getByText, onUpdate, onDismiss } = setup();
        fireEvent.press(getByText('Update now'));
        expect(onUpdate).toHaveBeenCalledTimes(1);
        fireEvent.press(getByText('Not now'));
        expect(onDismiss).toHaveBeenCalledTimes(1);
    });

    it('draws nothing while hidden', () => {
        const { queryByText } = setup(false);
        expect(queryByText('Update now')).toBeNull();
    });
});

describe('Home wiring', () => {
    const home = source('app/(tabs)/index.tsx');

    it('is its own blocking surface, so nothing stacks on top of it, and it waits behind the rest', () => {
        const only = { tourVisible: false, whatsNewVisible: false, recapVisible: false, pmfVisible: false, paywallVisible: false, notifPromptVisible: false, subToastVisible: false, subModalVisible: false, billedModalVisible: false, firstRunHeroVisible: false };
        expect(hasBlockingDashboardModal(only)).toBe(false);
        expect(hasBlockingDashboardModal({ ...only, softUpdateVisible: true })).toBe(true);
        expect(shouldDeferSecondaryPrompts({ ...only, softUpdateVisible: true })).toBe(true);
        expect(home).toContain('softUpdateVisible,');
        expect(home).toContain('softUpdateVisible: softUpdateVisibleRef.current');
    });

    it('defers to every other prompt and the quiet first days, before it stamps', () => {
        const effect = home.slice(home.indexOf('const softUpdateAttemptedRef'), home.indexOf('const closeSoftUpdate'));
        expect(effect).toContain('if (inQuietDays) return;');
        const guard = effect.indexOf('deferSecondaryPrompts()');
        const stamp = effect.indexOf('markSoftUpdatePrompted(');
        expect(guard).toBeGreaterThan(-1);
        expect(stamp).toBeGreaterThan(guard);
        // re-checks right before showing, because the prompt waits 3 s
        expect(effect.indexOf('deferSecondaryPrompts()', guard + 1)).toBeGreaterThan(guard);
        expect(effect).toContain('isFocusedRef.current');
        expect(effect).toContain("AppState.currentState !== 'active'");
    });

    it('opens the listing it was given, then closes', () => {
        expect(home).toMatch(/const url = softUpdateTargetRef\.current\?\.url;\s*closeSoftUpdate\(\);\s*if \(url\) Linking\.openURL\(url\)/);
    });

    it('is rendered through ScreenOverlay and never a native Modal', () => {
        const comp = source('components/SoftUpdatePrompt.tsx');
        expect(comp).not.toMatch(/<Modal\b/);
        expect(comp).toMatch(/from '\.\/ScreenOverlay'/);
    });
});
