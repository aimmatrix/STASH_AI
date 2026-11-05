/**
 * Dashboard widget editing (owner request, 29 Sep 2026): the sliders button
 * beside the "Daily Safe to Spend" hero opens edit mode again (drag to reorder,
 * remove / add, ring colour, Add widgets sheet, Done bar).
 *
 * Also pins what stays OUT: the Call Solon widget can never be offered by the
 * Add widgets sheet, and First wins no longer carries a "Talk to Solon" row.
 * The Home screen is too large to render in a unit test, so its wiring is
 * pinned at the source level (same approach as homeFirstDaysGuards.test.ts).
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { render } from '@testing-library/react-native';
import { DashboardCustomizeModal } from '../components/DashboardCustomizeModal';
import type { UseDashboardLayout } from '../hooks/useDashboardLayout';
import { AUTO_TRANSLATIONS } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import {
    ALL_WIDGET_IDS,
    DEFAULT_WIDGET_ORDER,
    getWidgetMeta,
    PINNED_WIDGET_IDS,
    type DashboardWidgetId,
} from '../lib/dashboardWidgets';
import { defaultLayout, resolveOrder, sanitizeHidden } from '../lib/dashboardLayout';

jest.mock('expo-haptics', () => ({
    selectionAsync: jest.fn(() => Promise.resolve()),
    impactAsync: jest.fn(() => Promise.resolve()),
    notificationAsync: jest.fn(() => Promise.resolve()),
    ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
    NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../context/ProStatusContext', () => ({
    useProStatus: () => ({ viewerIsPro: true, proStatusLoading: false, openPaywall: jest.fn() }),
}));
jest.mock('../lib/i18n/translationStore', () => ({
    translateUiString: (s: string) => s,
}));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/Pressable', () => ({
    Pressable: jest.requireActual('react-native').Pressable,
}));

const read = (rel: string) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
const HOME = read('app/(tabs)/index.tsx');

function layoutFor(order: DashboardWidgetId[]): UseDashboardLayout {
    return {
        order,
        hidden: new Set<DashboardWidgetId>(),
        visibleOrder: order,
        loading: false,
        isHidden: () => false,
        setHidden: jest.fn(),
        toggle: jest.fn(),
        move: jest.fn(),
        moveToTop: jest.fn(),
        setOrderList: jest.fn(),
        reset: jest.fn(),
        reload: jest.fn(),
        suggestModeLayout: false,
        applyModeLayout: jest.fn(),
    };
}

describe('the sliders button enters edit mode', () => {
    it('sits left of the hero title and turns edit mode on', () => {
        const at = HOME.indexOf('leftAction={');
        expect(at).toBeGreaterThan(-1);
        const block = HOME.slice(at, at + 900);
        expect(block).toContain('!editMode ? (');
        expect(block).toContain('setEditMode(true)');
        expect(block).toContain('<SlidersHorizontal');
        expect(block).toContain("accessibilityLabel={translateUiString('Customize dashboard')}");
    });

    it('keeps the hero sliders for a plan account, without a duplicate button', () => {
        expect(HOME).not.toContain('planHomeReady');
        expect(HOME).not.toContain('planCustomizeRow');
        expect(HOME).not.toContain('dashboard-customize-plan');
        expect(HOME.match(/testID="dashboard-customize"/g)).toHaveLength(1);
    });

    it('shows the Add widgets sheet button and a Done bar only while editing', () => {
        const at = HOME.indexOf('styles.editModeChrome');
        expect(at).toBeGreaterThan(-1);
        const block = HOME.slice(at - 200, at + 1600);
        expect(block).toContain('{editMode && (');
        expect(block).toContain('setCustomizeVisible(true)');
        expect(block).toContain("translateUiString('Add widgets')");
        expect(block).toContain('setEditMode(false)');
        expect(block).toContain("translateUiString('Done')");
    });

    it('mounts the customize sheet on the screen\'s single layout instance', () => {
        expect(HOME).toMatch(/<DashboardCustomizeModal\s+visible=\{customizeVisible\}[\s\S]{0,120}layout=\{dashboardLayout\}/);
    });

    it('lets the ring colour be picked inside edit mode only', () => {
        expect(HOME).toContain('belowRing={editMode ? <HeroColorRow /> : <PlanHomeRow');
    });

    it('hides the automatic cards, the friend-request card and the Add expense button while editing', () => {
        expect(HOME).toMatch(/\{!editMode && AUTOMATIC_WIDGET_IDS\.filter\([^)]*\)\.map\(/);
        expect(HOME).toMatch(/\{!editMode && \(\s*<FriendsHomeSection/);
        expect(HOME).toContain('{!editMode && (');
    });

    it('draws the insight right under the accounts, then the goal, rebalance and shopping lists as one group', () => {
        const accountsNote = HOME.indexOf('<Text style={styles.heroSubtext}>{data.incomeCadenceLabel}</Text>');
        const insight = HOME.indexOf("renderDashboardWidget('aiWhisper')");
        const runway = HOME.indexOf('<RunwayWidget userId={user.id}', insight);
        const group = HOME.indexOf('style={styles.homeCluster}');
        const goal = HOME.indexOf("renderDashboardWidget('topGoal')", group);
        const rebalance = HOME.indexOf("renderDashboardWidget('budgetRebalance')", group);
        const shopping = HOME.indexOf("renderDashboardWidget('shoppingLists')", group);
        expect(accountsNote).toBeGreaterThan(-1);
        expect(insight).toBeGreaterThan(accountsNote);
        expect(runway).toBeGreaterThan(insight);
        expect(group).toBeGreaterThan(runway);
        expect(goal).toBeGreaterThan(group);
        expect(rebalance).toBeGreaterThan(goal);
        expect(shopping).toBeGreaterThan(rebalance);
        // The insight is not drawn again in the stack, and rebalance lives in
        // the group, not in the automatic cards above it.
        expect(HOME.split("renderDashboardWidget('aiWhisper')").length - 1).toBe(1);
        expect(HOME).toContain("AUTOMATIC_WIDGET_IDS.filter(id => id !== 'budgetRebalance')");
    });

    it('does not bring back the nudge cards', () => {
        expect(HOME).not.toContain('Make it yours');
        expect(HOME).not.toContain('Arrange your dashboard');
        expect(HOME).not.toContain('dashboardEditNudge');
        expect(HOME).not.toContain('heroColourNudge');
        expect(read('lib/featureNudges.ts')).not.toMatch(/dashboardEditHint|heroColourHintV1/);
    });
});

describe('Call Solon can never come back through editing', () => {
    it('is retired in the registry and absent from every derived list', () => {
        expect(getWidgetMeta('solonCall')?.retired).toBe(true);
        expect(ALL_WIDGET_IDS).not.toContain('solonCall');
        expect(DEFAULT_WIDGET_ORDER).not.toContain('solonCall');
        expect(PINNED_WIDGET_IDS).not.toContain('solonCall');
        expect(defaultLayout().order).not.toContain('solonCall');
    });

    it('is dropped from a saved layout that still names it', () => {
        const saved = ['solonCall', ...DEFAULT_WIDGET_ORDER] as DashboardWidgetId[];
        expect(resolveOrder(saved)).not.toContain('solonCall');
        expect(sanitizeHidden(['solonCall', 'categoryBudgets'] as DashboardWidgetId[])).toEqual(['categoryBudgets']);
    });

    it('the Home has no Call Solon card or widget case', () => {
        expect(HOME).not.toContain('SolonCallCard');
        expect(HOME).not.toMatch(/case 'solonCall'/);
    });

    it('the Add widgets sheet lists the live widgets but not Call Solon', () => {
        const { queryByText, getByText } = render(
            <DashboardCustomizeModal visible onClose={() => {}} layout={layoutFor(defaultLayout().order)} />,
        );
        expect(getByText('Customize dashboard')).toBeTruthy();
        expect(getByText('Top goal')).toBeTruthy();
        expect(queryByText('Call Solon')).toBeNull();
    });

    it('even a stale layout that carries solonCall cannot list it in the sheet', () => {
        const stale = ['solonCall', 'topGoal'] as DashboardWidgetId[];
        const { queryByText, getByText } = render(
            <DashboardCustomizeModal visible onClose={() => {}} layout={layoutFor(stale)} />,
        );
        expect(getByText('Top goal')).toBeTruthy();
        expect(queryByText('Call Solon')).toBeNull();
    });

    it('the edit-mode stack skips a retired widget too', () => {
        expect(HOME).toMatch(/if \(!meta \|\| meta\.retired\) return null;/);
    });
});

describe('First wins no longer offers a Solon call', () => {
    const CARD = read('components/FirstWinsCard.tsx');

    it('has no Talk to Solon row, prop or Solon access check', () => {
        expect(CARD).not.toContain('Talk to Solon');
        expect(CARD).not.toContain('onCallSolon');
        expect(CARD).not.toContain('solonAllowed');
        expect(CARD).not.toContain('canUseSolonCall');
    });

    it('the Home stops passing the prop, while the Solon call still opens from flags and the method setting', () => {
        expect(HOME).not.toContain('onCallSolon');
        expect(HOME).toMatch(/if \(method === 'call'\) void startSolonCall\(\)/);
        expect(HOME).toMatch(/pref === 'call'\) void startSolonCall\(\)/);
    });

    it('the retired row\'s translations are gone from the catalogue', () => {
        expect(read('constants/i18n/supplementalStrings.ts')).not.toContain('Talk to Solon before a big buy');
    });
});

describe('edit-mode copy is translated in every language', () => {
    const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter((c) => c !== 'en');
    const FILES = [
        'components/DashboardCustomizeModal.tsx',
        'components/DashboardEditRow.tsx',
        'components/HeroColorRow.tsx',
        'components/SafeToSpendColorPicker.tsx',
    ];
    // Plain string literals handed to translateUiString(...) in the edit flow.
    const literals = new Set<string>(['Customize dashboard', 'Add widgets', 'Done']);
    for (const f of FILES) {
        for (const m of read(f).matchAll(/translateUiString\(\s*(['"])((?:(?!\1).)+)\1\s*\)/g)) {
            literals.add(m[2].replace(/\\'/g, "'"));
        }
    }
    // Set from a widget's own title/description, translated from the registry.
    for (const id of ALL_WIDGET_IDS) {
        const meta = getWidgetMeta(id)!;
        literals.add(meta.title);
        literals.add(meta.description);
    }

    describe.each(NON_ENGLISH)('%s', (lang) => {
        it('has every edit-flow string', () => {
            const dict = AUTO_TRANSLATIONS[lang] ?? {};
            const missing = [...literals].filter((s) => !dict[s]);
            expect(missing).toEqual([]);
        });
    });
});
