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
 * Also pinned here, from the W5 review:
 *   - the coach walkthrough, armed by the day-0 hero, is owed through a
 *     per-user flag and armed after 72h, once per session;
 *   - the dashboard hints wait out the first days without being marked seen;
 *   - a refresh (realtime transaction, pull-to-refresh) never opens a paywall;
 *   - a plan account sees one number: no runway "Start a stretch" card and no
 *     widget tip under the plan card.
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

describe('coach walkthrough: owed through the first days, not retired', () => {
    it('the hero stores it as owed inside the first days and arms it directly otherwise', () => {
        expect(HOME).toMatch(
            /if \(inFirstDays\) AsyncStorage\.setItem\(walkthroughOwedKey\(user\.id\), '1'\)\.catch\(\(\) => \{\}\);\s*else setWalkthroughDueFor\(user\.id\);/,
        );
        // The old session-only boolean could never survive to day 3.
        expect(HOME).not.toContain('heroJustCompleted');
    });

    it('the first focused Home after the first days arms it from the owed flag', () => {
        const e = effectFrom('if (!user?.id || inFirstDays || !isFocused) return;');
        expect(e.body).toContain('if (walkthroughArmedForRef.current === userId) return;');
        expect(e.body).toContain('AsyncStorage.getItem(walkthroughOwedKey(userId))');
        expect(e.body).toMatch(/owed === '1'\) setWalkthroughDueFor\(userId\)/);
        expect(e.deps).toContain('inFirstDays');
    });

    it('opens once per session and spends the owed flag as it opens', () => {
        const e = effectFrom('if (!user?.id || walkthroughDueFor !== user.id || inFirstDays) return;');
        expect(e.body).toContain('walkthroughArmedForRef.current === userId || walkthroughActiveRef.current');
        const armed = e.body.indexOf('walkthroughArmedForRef.current = userId;');
        const spent = e.body.indexOf('AsyncStorage.removeItem(walkthroughOwedKey(userId))');
        const opened = e.body.indexOf('setWalkthroughActive(true)');
        expect(armed).toBeGreaterThan(-1);
        expect(spent).toBeGreaterThan(armed);
        expect(opened).toBeGreaterThan(spent);
        expect(e.deps).toContain('inFirstDays');
    });

    it('the owed key is per user', () => {
        expect(HOME).toMatch(/function walkthroughOwedKey\(userId: string\): string \{\s*return `coach-walkthrough-owed:v1:\$\{userId\}`;/);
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

describe('a plan account sees one number', () => {
    it('the runway card (and its "Start a stretch" empty state) is off while the plan card is up', () => {
        expect(HOME).toContain('{user && !planHomeReady ? <RunwayWidget userId={user.id}');
    });

    it('so is the widget tip that repeats the runway number', () => {
        expect(HOME).toMatch(/\{planHomeReady \? null : <HomeWidgetNudge ready=\{runwaySettled\}/);
    });
});
