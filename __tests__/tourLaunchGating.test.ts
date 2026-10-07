/**
 * The animated swipe tour (components/FeatureTourModal + components/tour/*) is a
 * launch takeover like the notification pre-prompt, the plan date sheet and the
 * coach card. Redesigning how it LOOKS must not change WHEN it may appear, so
 * the gating it already had is pinned here:
 *
 *  - both open timers (the one-time tour, the per-release What's New) re-check
 *    deferSecondaryPrompts() at the moment they would show it;
 *  - that rule defers to every dashboard overlay (notification prompt, pending
 *    notification prompt, plan date sheet, first-run hero, paywall, recap, PMF,
 *    roast, bank name, giveaway, coach, subscription surfaces), and to the other
 *    tour;
 *  - the tour renders through ScreenOverlay, never a transparent <Modal>
 *    (screenOverlay.test.tsx pins the same), so it cannot orphan a native window;
 *  - a NEW account is stamped as having seen the tour on its first visit, so the
 *    tour (and its log-a-spend finish) is for existing users and Profile replays,
 *    never a new user's first session;
 *  - the opening scene never presents the hero resolver's "unavailable" 0 as the
 *    viewer's own number.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { shouldDeferSecondaryPrompts, type DashboardModalBlockingState } from '../components/dashboard/dashboardModalSequence';

const home = readFileSync(join(__dirname, '../app/(tabs)/index.tsx'), 'utf8');
const modal = readFileSync(join(__dirname, '../components/FeatureTourModal.tsx'), 'utf8');

const idle: DashboardModalBlockingState = {
    tourVisible: false, whatsNewVisible: false, recapVisible: false, pmfVisible: false, paywallVisible: false,
    notifPromptVisible: false, subToastVisible: false, subModalVisible: false, billedModalVisible: false,
    firstRunHeroVisible: false,
};

describe('the tour waits for every other launch surface', () => {
    it('is free to open when nothing else is up', () => {
        expect(shouldDeferSecondaryPrompts(idle)).toBe(false);
    });

    it.each([
        'tourVisible', 'whatsNewVisible', 'recapVisible', 'pmfVisible', 'paywallVisible', 'notifPromptVisible',
        'subToastVisible', 'subModalVisible', 'billedModalVisible', 'firstRunHeroVisible', 'roastPromptVisible',
        'bankNamePromptVisible', 'giveawayCardVisible', 'coachPromptVisible', 'planDateSheetVisible', 'scanGiftVisible',
        // The notification pre-prompt has been judged eligible and is waiting: it goes first.
        'notifPromptPending',
    ] as const)('defers while %s', (flag) => {
        expect(shouldDeferSecondaryPrompts({ ...idle, [flag]: true })).toBe(true);
    });

    it('re-checks the gate at the moment each tour would open (one-time tour and What\'s New)', () => {
        for (const opener of ['setTourMode(mode)', 'setWhatsNewSlides(slides)']) {
            const at = home.indexOf(opener);
            expect(at).toBeGreaterThan(-1);
            // The timer callback that opens it, from its start to the open call.
            const timer = home.slice(home.lastIndexOf('setTimeout(() => {', at), at);
            expect(timer).toContain('isFocusedRef.current');
            expect(timer).toContain("AppState.currentState !== 'active'");
            expect(timer).toContain('if (deferSecondaryPrompts()) return;');
        }
    });

    it('is the same single opening path as before: the redesign adds props, not a new trigger', () => {
        expect(home.match(/setTourMode\(/g)?.length).toBe(2); // open, and the close handler's reset
        expect(home.match(/<FeatureTourModal/g)?.length).toBe(2); // tour, What's New
    });
});

describe('presentation', () => {
    it('renders through ScreenOverlay and declares no native <Modal>', () => {
        expect(modal).toMatch(/from '\.\/ScreenOverlay'/);
        expect(modal).toMatch(/<ScreenOverlay\b/);
        expect(modal).not.toMatch(/<Modal\b/);
    });
});

describe('who sees it', () => {
    it('a new account is stamped as having seen the tour on its first Home visit', () => {
        expect(home).toMatch(/if \(inFirstDays\) void markTourSeen\(userId, 'acted'\)/);
    });

    it('onboarding stamps What\'s New seen too, so the swipe flow\'s users are not greeted by it either', () => {
        const route = readFileSync(join(__dirname, '../app/(auth)/onboarding.tsx'), 'utf8');
        expect(route).toMatch(/void markWhatsNewSeen\(\)/);
    });
});

describe('the opening scene\'s own number', () => {
    it('is withheld while the hero resolver says the allowance is unavailable', () => {
        const memo = home.slice(home.indexOf('const tourHero = useMemo('));
        const block = memo.slice(0, memo.indexOf(');\n') + 3);
        expect(block).toContain('!allowanceUnavailable');
        expect(block).toContain('!runwayUnavailable');
        expect(block).toContain('runwaySettled');
        expect(block).toContain('Number.isFinite(heroSafeToSpend)');
    });
});
