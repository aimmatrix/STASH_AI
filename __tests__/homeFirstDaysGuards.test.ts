/**
 * __tests__/homeFirstDaysGuards.test.ts
 *
 * Quiet first days on Home (D5). An account under 72h gets no auto-popup: the
 * one thing it is asked to do is log today's spending (sign-up's spend step,
 * then the Add expense button). Every prompt is DEFERRED to day 3, not burned, so
 * each guard must sit before its latch or seen-stamp: a later edit that moves a
 * stamp above its guard would silently retire the prompt for every new account,
 * and nothing at runtime would say so. The Home screen is ~5,000 lines of
 * effects, so these guards are pinned at the source, the same way
 * homeWidgetNudge.test.tsx pins its wiring.
 *
 * Also pinned here, from the W5 reviews:
 *   - there is no welcome hero and no coach-mark walkthrough on Home; the first
 *     visit is stamped silently (seen-key + legacy tour marked seen) so the old
 *     welcome tour cannot surface on day 3 either;
 *   - the notification pre-prompt waits, in the first days, until the account
 *     has logged some spending;
 *   - the dashboard hints wait out the first days without being marked seen;
 *   - a refresh (realtime transaction, pull-to-refresh) never opens a paywall;
 *   - the notification pre-prompt asks whoever the OS can still ask
 *     (readNotificationAsk), which includes Android 13+'s never-asked
 *     'denied' shape that the reminders-off banner leaves to it.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
jest.mock('../lib/firstDaysGate', () => ({ hasEnoughActiveDays: jest.fn(), MIN_ACTIVE_DAYS_FOR_ASKS: 5, isInFirstDays: () => false }));
// eslint-disable-next-line import/first
import { isInQuietDays } from '../hooks/useInQuietDays';

const HOME = readFileSync(join(__dirname, '..', 'app', '(tabs)', 'index.tsx'), 'utf8');
const WHISPER = readFileSync(join(__dirname, '..', 'components', 'AIWhisper.tsx'), 'utf8');

/**
 * The effect body from `guard` to its closing `}, [deps]);` (component effects
 * sit at a two-space indent), plus the deps list.
 */
function effectFrom(guard: string, fromIndex = 0): { at: number; body: string; deps: string } {
    const at = HOME.indexOf(guard, fromIndex);
    expect({ guard, found: at >= 0 }).toEqual({ guard, found: true });
    const close = HOME.indexOf('\n  }, [', at);
    const depsEnd = HOME.indexOf(']);', close);
    expect(close).toBeGreaterThan(at);
    return { at, body: HOME.slice(at, close), deps: HOME.slice(close, depsEnd) };
}

describe('Home quiet first days (D5): each guard sits before its stamp', () => {
    it('reads the first-days flag once, from useInFirstDays', () => {
        expect(HOME).toContain('const inFirstDays = useInFirstDays();');
    });

    it('auto-presented prompts wait for quiet days (72h OR under 5 active days), plan D3', () => {
        expect(HOME).toContain('const inQuietDays = useInQuietDays();');
        expect(isInQuietDays(true, true)).toBe(true);    // under 72h
        expect(isInQuietDays(false, false)).toBe(true);  // day 4, second open
        expect(isInQuietDays(false, null)).toBe(true);   // count not known yet: hold
        expect(isInQuietDays(false, true)).toBe(false);  // fifth active day
    });

    it('feature tour and What\'s New', () => {
        const e = effectFrom('if (!tourUserId || !isFocused || inQuietDays) return;');
        expect(e.body).toContain('resolvePendingTour(');
        expect(e.body).toContain('markWhatsNewSeen(');
        expect(e.deps).toContain('inQuietDays');
    });

    it('bank-name sheet', () => {
        const e = effectFrom('if (!user?.id || !isFocused || inQuietDays) return;');
        expect(e.body).toContain('markWalletNamePromptSeen(');
        expect(e.deps).toContain('inQuietDays');
    });

    it('weekly-recap auto-popup (the week stamp)', () => {
        const e = effectFrom('if (!recapUserId || !data || inQuietDays) return;');
        expect(e.body).toContain("AsyncStorage.setItem('weekly_recap_shown_week'");
        expect(e.deps).toContain('inQuietDays');
    });

    it('Roast, then coach-style', () => {
        const guard = 'if (!userId || !data || inQuietDays) return;';
        const roast = effectFrom(guard);
        expect(roast.body).toContain('roastMeIntroSeen');
        expect(roast.body).toContain("AsyncStorage.setItem(key, '1')");
        expect(roast.deps).toContain('inQuietDays');

        const coach = effectFrom(guard, roast.at + guard.length);
        expect(coach.body).toContain('coachStylePromptSeenKey(');
        expect(coach.body).toContain("AsyncStorage.setItem(key, '1')");
        expect(coach.deps).toContain('inQuietDays');
    });

    it('coach-style card: everyone sees it once (v2 key), nobody is skipped for already having a style', () => {
        const guard = 'if (!userId || !data || inQuietDays) return;';
        const roast = effectFrom(guard);
        const coach = effectFrom(guard, roast.at + guard.length);
        // The old branch read the profile and latched the key for a non-balanced
        // account. It is gone: the stored style is only loaded, to tick its row.
        expect(coach.body).not.toContain('coach_intensity');
        expect(coach.body).toContain('await loadCoachIntensity(userId)');
        // Every existing deferral still sits ahead of the timer that shows it.
        expect(coach.body.indexOf('deferSecondaryPrompts()')).toBeGreaterThan(-1);
        expect(coach.body.indexOf('shouldDeferCoachPrompt(')).toBeGreaterThan(-1);
        expect(coach.body).toContain('}, 2200);');
        expect(coach.body).toContain("track('coach_style_prompt_shown')");
        // Saved through the shared hook (which tracks coach_style_set), source 'prompt'.
        expect(HOME).toContain("setCoachLevel(level, 'prompt')");
        expect(HOME).toContain('<CoachStylePrompt\n            mode="prompt"');
    });


    it('reminders-off banner is hidden in the first days', () => {
        expect(HOME).toMatch(/<RemindersOffBanner userId=\{user\.id\} hidden=\{notifPromptVisible \|\| inFirstDays\} \/>/);
    });

    it('giveaway entry card', () => {
        const guard = 'if (!user?.id || !isFocused || inQuietDays) return;';
        const bankName = effectFrom(guard);
        const giveaway = effectFrom(guard, bankName.at + guard.length);
        expect(giveaway.body).toContain('isGiveawayEnabled()');
        expect(giveaway.body).toContain('setGiveawayCardVisible(true)');
        expect(giveaway.deps).toContain('inQuietDays');
    });
});

describe('first visit: no welcome hero, no walkthrough', () => {
    it('Home mounts neither the hero nor the coach-mark walkthrough', () => {
        expect(HOME).not.toContain('FirstRunTutorial');
        expect(HOME).not.toContain('<CoachMarks');
        expect(HOME).not.toContain('setWalkthroughActive');
    });

    it('stamps the first visit silently, then releases the first-run blocker', () => {
        const e = effectFrom("const key = dashboardTutorialSeenKey(userId);");
        // Only storage is awaited; the legacy tour write is new-account-only and
        // fire-and-forget (a network upsert with no timeout must never hold the
        // blocker). The release sits OUTSIDE the not-seen branch, so an account
        // that has already been stamped is released too, never blocked forever.
        expect(e.body).toMatch(
            /if \(seen !== '1'\) \{\s*await AsyncStorage\.setItem\(key, '1'\)\.catch\(\(\) => \{\}\);[\s\S]*?if \(inFirstDays\) void markTourSeen\(userId, 'acted'\)\.catch\(\(\) => \{\}\);\s*\}\s*if \(!cancelled\) setFirstRunReadyUserId\(userId\);/,
        );
        expect(e.body).not.toContain('await markTourSeen');
    });

    it('Reset feature tips no longer promises a dashboard tour', () => {
        const SECURITY = readFileSync(join(__dirname, '..', 'app', 'profile', 'app-security.tsx'), 'utf8');
        expect(SECURITY).not.toContain('replay the dashboard tour');
        expect(SECURITY).not.toContain('stash_coach_walkthrough_v1_');
    });
});

describe('notification pre-prompt eligibility', () => {
    // The rules themselves (once per account per mount, first-log wait, first-use card, free-Pro start) are
    // lib/access/homePromptHolds.ts notifPrePromptMayQueue, unit-tested in homePromptHolds.test.ts; Home must
    // hand it the right facts, before it reads anything.
    it('waits for the first logged spend in the first days', () => {
        expect(HOME).toContain('const notifAskWaitsForFirstLog = inFirstDays && !hasLoggedSpending;');
        const e = effectFrom("if (!user?.id) { setNotifPromptPending(false); return; }");
        const gate = e.body.indexOf('notifPrePromptMayQueue({');
        expect(gate).toBeGreaterThan(-1);
        expect(e.body.slice(gate, e.body.indexOf('})) return;', gate))).toContain('waitsForFirstLog: notifAskWaitsForFirstLog');
        expect(gate).toBeLessThan(e.body.indexOf('getPrepromptState()'));
        expect(e.deps).toContain('notifAskWaitsForFirstLog');
    });

    it('queues the ask at most once per account per mount', () => {
        const e = effectFrom("if (!user?.id) { setNotifPromptPending(false); return; }");
        const gate = e.body.indexOf('notifPrePromptMayQueue({');
        expect(gate).toBeGreaterThan(-1);
        expect(e.body.slice(gate, e.body.indexOf('})) return;', gate))).toContain('alreadyQueued: notifAskQueuedForRef.current === user.id');
        expect(gate).toBeLessThan(e.body.indexOf('getPrepromptState()'));
        expect(e.body).toMatch(/notifAskQueuedForRef\.current = userId;\s*setNotifPromptPending\(true\);/);
    });

    it('asks whoever the OS can still ask, after the snooze check', () => {
        const e = effectFrom("if (!user?.id) { setNotifPromptPending(false); return; }");
        const due = e.body.indexOf('if (!isPrepromptDue(state)) return;');
        const ask = e.body.indexOf("if ((await readNotificationAsk()) !== 'ask') return;");
        expect(due).toBeGreaterThan(-1);
        expect(ask).toBeGreaterThan(due);
        expect(e.body.indexOf('setNotifPromptPending(true)')).toBeGreaterThan(ask);
    });
});

describe('plan-account logging and balance check-in', () => {
    it('never hides Add expense for a plan check-in', () => {
        expect(HOME).not.toContain('setPlanCheckInDue');
        expect(HOME).not.toContain('planCheckInDue');
        expect(HOME).toContain('{!editMode && (');
    });

    it('the balance row on the hero opens the daily check-in, not a second balance sheet', () => {
        expect(HOME).toContain("const handleEditWallet = useCallback(() => requestBalanceCheckInOpen('home_balance'), []);");
        expect(HOME).not.toContain('<EditWalletModal');
        expect(HOME).not.toContain("from '../../components/EditWalletModal'");
    });
});

describe('a refresh is never a paywall', () => {
    it('the realtime transactions listener refreshes the whisper', () => {
        const at = HOME.indexOf('return subscribeTransactionChanges((payload) => {');
        expect(at).toBeGreaterThan(-1);
        expect(HOME.slice(at, at + 300)).toContain('fetchAIWhisper(true)');
    });

    it('fetchAIWhisper never opens the paywall itself', () => {
        const at = WHISPER.indexOf('useImperativeHandle(ref, () => ({');
        const end = WHISPER.indexOf('}));', at);
        expect(at).toBeGreaterThan(-1);
        expect(WHISPER.slice(at, end)).not.toContain('setPaywallVisible');
        // The silent option existed only to dodge that paywall; no caller needs it.
        expect(HOME).not.toContain('silent: true');
    });
});
