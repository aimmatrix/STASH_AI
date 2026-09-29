import {
    SCREEN_TIME_MAX_MS,
    SCREEN_TIME_MIN_MS,
    createScreenTimer,
    normalizeScreenPath,
    type ScreenTimeEvent,
} from '../lib/screenTimer';

describe('normalizeScreenPath', () => {
    it.each([
        ['/', '/'],
        ['', '/'],
        [null, '/'],
        ['/goals', '/goals'],
        ['/goals/new', '/goals/new'],
        ['/goals/3f2a9c1e-1111-4222-8333-444455556666', '/goals/:id'],
        ['/split-bill/assign/12345', '/split-bill/assign/:id'],
        ['/bank-account/0123456789abcdef', '/bank-account/:id'],
        ['/join/AB12CD', '/join/:code'],
        ['/join-goal/hello', '/join-goal/:code'],
        ['/add-friend/some.username', '/add-friend/:code'],
        ['/assistant/abc123def456', '/assistant/:id'],
        ['/profile/income?token=abc#x', '/profile/income'],
        // Encoded route words still match their parent, so the handle is dropped.
        ['/%61dd-friend/alice.smith', '/add-friend/:code'],
        ['/%6Aoin/AB12CD', '/join/:code'],
        ['/%4Aoin/AB12CD', '/Join/:code'],
        ['/add-friend/%61lice.smith', '/add-friend/:code'],
        ['/profile/alice.smith', '/profile/:id'],
        ['/profile/a%40b.co', '/profile/:id'],
        ['/profile/%2540x', '/profile/:id'],
    ])('%p -> %p', (input, expected) => {
        expect(normalizeScreenPath(input as string | null)).toBe(expected);
    });
});

describe('normalizeScreenPath malformed encoding', () => {
    it('never emits a raw segment that fails to decode', () => {
        const out = normalizeScreenPath('/%E0%A4%A/alice');
        expect(out).toBe('/:id/alice');
        expect(out).not.toContain('%');
        expect(normalizeScreenPath('/join/%E0%A4%A')).toBe('/join/:code');
        expect(normalizeScreenPath('/profile/%E0%A4%A')).toBe('/profile/:id');
        expect(normalizeScreenPath('/%E0%A4%A')).not.toContain('%');
    });
});

describe('createScreenTimer', () => {
    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(1_000_000);
    });
    afterEach(() => jest.useRealTimers());

    function setup() {
        const events: ScreenTimeEvent[] = [];
        const timer = createScreenTimer({ now: Date.now, emit: (e) => events.push(e) });
        return { timer, events };
    }

    it('emits the time on a screen when the next one opens', () => {
        const { timer, events } = setup();
        timer.enter('/');
        jest.advanceTimersByTime(4200);
        timer.enter('/goals/3f2a9c1e-1111-4222-8333-444455556666');
        expect(events).toEqual([{ screen: '/', duration_ms: 4200, ended_by: 'navigate' }]);
        jest.advanceTimersByTime(1500);
        timer.enter('/spending');
        expect(events[1]).toEqual({ screen: '/goals/:id', duration_ms: 1500, ended_by: 'navigate' });
    });

    it('closes the screen when the app goes to the background and restarts on resume', () => {
        const { timer, events } = setup();
        timer.enter('/chat');
        jest.advanceTimersByTime(2000);
        timer.background();
        expect(events).toEqual([{ screen: '/chat', duration_ms: 2000, ended_by: 'background' }]);

        // Time spent in the background is not screen time.
        jest.advanceTimersByTime(60_000);
        timer.foreground();
        jest.advanceTimersByTime(700);
        timer.enter('/profile');
        expect(events[1]).toEqual({ screen: '/chat', duration_ms: 700, ended_by: 'navigate' });
    });

    it('does not count a navigation that happens while backgrounded until the app resumes', () => {
        const { timer, events } = setup();
        timer.enter('/');
        timer.background();
        events.length = 0;
        timer.enter('/goals');
        jest.advanceTimersByTime(5000);
        timer.foreground();
        jest.advanceTimersByTime(900);
        timer.enter('/chat');
        expect(events).toEqual([{ screen: '/goals', duration_ms: 900, ended_by: 'navigate' }]);
    });

    it('drops stretches under the minimum', () => {
        const { timer, events } = setup();
        timer.enter('/');
        jest.advanceTimersByTime(SCREEN_TIME_MIN_MS - 1);
        timer.enter('/goals');
        timer.background();
        expect(events).toEqual([]);
        timer.foreground();
        jest.advanceTimersByTime(SCREEN_TIME_MIN_MS);
        timer.enter('/chat');
        expect(events).toEqual([{ screen: '/goals', duration_ms: SCREEN_TIME_MIN_MS, ended_by: 'navigate' }]);
    });

    it('clamps a very long stretch to 30 minutes', () => {
        const { timer, events } = setup();
        timer.enter('/');
        jest.advanceTimersByTime(3 * 60 * 60 * 1000);
        timer.enter('/goals');
        expect(events).toEqual([{ screen: '/', duration_ms: SCREEN_TIME_MAX_MS, ended_by: 'navigate' }]);
    });

    it('ignores repeated background/foreground calls and never throws from emit', () => {
        const timer = createScreenTimer({ now: Date.now, emit: () => { throw new Error('boom'); } });
        timer.enter('/');
        jest.advanceTimersByTime(1000);
        expect(() => { timer.background(); timer.background(); timer.foreground(); timer.foreground(); }).not.toThrow();
        jest.advanceTimersByTime(1000);
        expect(() => timer.enter('/goals')).not.toThrow();
    });
});
