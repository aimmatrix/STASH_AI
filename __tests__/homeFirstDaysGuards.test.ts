/**
 * __tests__/homeFirstDaysGuards.test.ts
 *
 * Quiet first days on Home (D5). An account under 72h gets no auto-popup
 * except the one-time hero. Every prompt is DEFERRED to day 3, not burned, so
 * each guard must sit before its latch or seen-stamp: a later edit that moves a
 * stamp above its guard would silently retire the prompt for every new account,
 * and nothing at runtime would say so. The Home screen is ~5,000 lines of
 * effects, so these guards are pinned at the source, the same way
 * homeWidgetNudge.test.tsx pins its wiring.
 *
 * Also pinned here, from the W5 reviews:
 *   - the coach walkthrough keeps the spec's guard: only the hero arms it and
 *     never inside the first days (so a new account doesn't get it), and
 *     arming consumes the trigger so closing the tour can't re-arm it;
 *   - the dashboard hints wait out the first days without being marked seen;
 *   - a refresh (realtime transaction, pull-to-refresh) never opens a paywall;
 *   - the notification pre-prompt asks whoever the OS can still ask
 *     (readNotificationAsk), which includes Android 13+'s never-asked
 *     'denied' shape that the reminders-off banner leaves to it.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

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

    it('feature tour and What\'s New', () => {
        const e = effectFrom('if (!tourUserId || !isFocused || inFirstDays) return;');
        expect(e.body).toContain('resolvePendingTour(');
        expect(e.body).toContain('markWhatsNewSeen(');
        expect(e.deps).toContain('inFirstDays');
    });

    it('bank-name sheet', () => {
        const e = effectFrom('if (!user?.id || !isFocused || inFirstDays) return;');
        expect(e.body).toContain('markWalletNamePromptSeen(');
        expect(e.deps).toContain('inFirstDays');
    });

    it('weekly-recap auto-popup (the week stamp)', () => {
        const e = effectFrom('if (!recapUserId || !data || inFirstDays) return;');
        expect(e.body).toContain("AsyncStorage.setItem('weekly_recap_shown_week'");
        expect(e.deps).toContain('inFirstDays');
    });

    it('Roast, then coach-style', () => {
        const guard = 'if (!userId || !data || inFirstDays) return;';
        const roast = effectFrom(guard);
        expect(roast.body).toContain('roastMeIntroSeen');
        expect(roast.body).toContain("AsyncStorage.setItem(key, '1')");
        expect(roast.deps).toContain('inFirstDays');

        const coach = effectFrom(guard, roast.at + guard.length);
        expect(coach.body).toContain('coachStylePromptSeenKey(');
        expect(coach.body).toContain("AsyncStorage.setItem(key, '1')");
        expect(coach.deps).toContain('inFirstDays');
    });

    it('shake prompt: the seen-stamp is inside the first-days condition', () => {
        expect(HOME).toMatch(
            /if \(!inFirstDays && !alreadyShown && !alreadyEnabled && Math\.random\(\) < 0\.3\) \{\s*setTimeout\(\(\) => setShakePromptVisible\(true\), \d+\);\s*await markShakePromptShown\(\);/,
        );
    });

    it('reminders-off banner is hidden in the first days', () => {
        expect(HOME).toMatch(/<RemindersOffBanner userId=\{user\.id\} hidden=\{notifPromptVisible \|\| inFirstDays\} \/>/);
    });

    it('dashboard hints wait (enabled:false is never marked seen)', () => {
        expect(HOME).toMatch(/useFeatureNudge\(NUDGE_KEYS\.dashboardEditHint, \{[^}]*enabled: !inFirstDays,/);
        expect(HOME).toMatch(/useFeatureNudge\(NUDGE_KEYS\.heroColourHintV1, \{[^}]*enabled: [^,}]*&& !inFirstDays,/);
    });
});

describe('coach walkthrough: the spec guard, one shot', () => {
    it('only the hero arms it, and never in the first days', () => {
        const e = effectFrom('if (!heroJustCompleted || !user?.id || inFirstDays) return;');
        expect(e.deps).toContain('heroJustCompleted');
        expect(e.deps).toContain('inFirstDays');
        expect(HOME).toMatch(/setFirstRunReadyUserId\(user\.id\);[\s\S]{0,700}?if \(!inFirstDays\) setHeroJustCompleted\(true\);/);
    });

    it('arming consumes the trigger before the tour opens', () => {
        const e = effectFrom('if (!heroJustCompleted || !user?.id || inFirstDays) return;');
        const consumed = e.body.indexOf('setHeroJustCompleted(false);');
        const opened = e.body.indexOf('setWalkthroughActive(true);');
        expect(consumed).toBeGreaterThan(-1);
        expect(opened).toBeGreaterThan(consumed);
    });

    it('no day-3 re-arm: nothing stores an owed walkthrough', () => {
        expect(HOME).not.toContain('walkthroughOwedKey');
        expect(HOME).not.toContain('coach-walkthrough-owed');
    });
});

describe('notification pre-prompt eligibility', () => {
    it('asks whoever the OS can still ask, after the snooze check', () => {
        const e = effectFrom("if (!user?.id) { setNotifPromptPending(false); return; }");
        const due = e.body.indexOf('if (!isPrepromptDue(state)) return;');
        const ask = e.body.indexOf("if ((await readNotificationAsk()) !== 'ask') return;");
        expect(due).toBeGreaterThan(-1);
        expect(ask).toBeGreaterThan(due);
        expect(e.body.indexOf('setNotifPromptPending(true)')).toBeGreaterThan(ask);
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
