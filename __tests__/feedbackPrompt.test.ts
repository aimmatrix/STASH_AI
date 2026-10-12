/**
 * __tests__/feedbackPrompt.test.ts
 *
 * The optional feedback prompt's pure rules and small IO helpers
 * (lib/feedbackPrompt.ts, final_design.md §E). Shipped dark: the config fails
 * closed on anything but a well-formed `enabled: true` row, every number is
 * clamped so the row can only make asks rarer, and `decideFeedbackPrompt` says
 * no (with its reason) unless every eligibility rule and hard floor holds.
 *
 * lib/supabase is replaced by a one-table fake (the module throws at import
 * without env vars); AsyncStorage is the global in-memory jest mock.
 */

const mockMaybeSingle = jest.fn();
const mockFromTables: string[] = [];

jest.mock('../lib/supabase', () => ({
    supabase: {
        from: (table: string) => {
            mockFromTables.push(table);
            const chain = {
                select: () => chain,
                eq: () => chain,
                maybeSingle: () => mockMaybeSingle(table),
            };
            return chain;
        },
    },
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    FEEDBACK_CONFIG_CACHE_KEY,
    FEEDBACK_CONFIG_FLOORS,
    FEEDBACK_CONFIG_KEY,
    FEEDBACK_PROMPTS,
    FEEDBACK_TAB_ROOTS,
    __resetFeedbackPromptForTests,
    applyOutcome,
    applyShown,
    clampConfig,
    decideFeedbackPrompt,
    emptyFeedbackState,
    feedbackStateKey,
    isFeedbackAnswer,
    isInternalUser,
    isTabRootRoute,
    parseFeedbackState,
    readFeedbackConfig,
    readFeedbackState,
    updateFeedbackState,
    type FeedbackConfig,
    type FeedbackDecisionInput,
    type FeedbackPromptState,
} from '../lib/feedbackPrompt';
import { DISCOVERY_ANSWERS, INTENT_ANSWERS } from '../lib/analyticsCatalogue';
import { FEEDBACK_PROMPT_TRANSLATIONS, FEEDBACK_PROMPT_UI_STRINGS } from '../constants/i18n/feedbackPromptStrings';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const NOW = Date.parse('2026-10-12T12:00:00Z');

const RAW_ENABLED = {
    enabled: true,
    audience: 'all',
    questions: { 'expense_log.intent': { enabled: true }, 'account.discovery': { enabled: true } },
    min_account_age_hours: 72,
    journey_cooldown_days: 14,
    global_cooldown_days: 7,
    max_asks_per_60d: 3,
};

function config(over: Partial<FeedbackConfig> = {}): FeedbackConfig {
    return {
        enabled: true,
        audience: 'all',
        questions: { 'expense_log.intent': true, 'account.discovery': false },
        ...FEEDBACK_CONFIG_FLOORS,
        ...over,
    };
}

function state(over: Partial<FeedbackPromptState> = {}): FeedbackPromptState {
    return { ...emptyFeedbackState(), ...over };
}

/** Every rule holds: shows the intent question. */
function eligible(over: Partial<FeedbackDecisionInput> = {}): FeedbackDecisionInput {
    return {
        config: config(),
        now: NOW,
        signedIn: true,
        isAnonymous: false,
        accountCreatedAt: NOW - 30 * DAY,
        isInternal: false,
        stopped: false,
        discoveryDone: true,
        state: state(),
        sessionStartedAt: NOW - 10 * MIN,
        shownThisSession: false,
        lastAskAt: null,
        lastErrorAt: null,
        appActiveSinceMs: 8000,
        keyboardVisible: false,
        vaultUnlocked: true,
        routeIsTabRoot: true,
        busySurface: false,
        undone: false,
        newJourneySinceTrigger: false,
        ...over,
    };
}

async function flushMicrotasks(times = 30): Promise<void> {
    for (let i = 0; i < times; i += 1) await Promise.resolve();
}

beforeEach(async () => {
    jest.useRealTimers();
    mockMaybeSingle.mockReset();
    mockFromTables.length = 0;
    __resetFeedbackPromptForTests();
    await AsyncStorage.clear();
});

// ─── Questions ───────────────────────────────────────────────────────────────

describe('question registry', () => {
    it('matches the catalogue codes, with "other" last, and an English label per code', () => {
        expect(FEEDBACK_PROMPTS['expense_log.intent']).toMatchObject({ journey: 'expense_log', question: 'intent', v: 1 });
        expect(FEEDBACK_PROMPTS['account.discovery']).toMatchObject({ journey: 'account', question: 'discovery', v: 1 });
        expect([...FEEDBACK_PROMPTS['expense_log.intent'].answers]).toEqual([...INTENT_ANSWERS]);
        expect([...FEEDBACK_PROMPTS['account.discovery'].answers]).toEqual([...DISCOVERY_ANSWERS]);
        for (const spec of Object.values(FEEDBACK_PROMPTS)) {
            expect(spec.answers[spec.answers.length - 1]).toBe('other');
            expect(Object.keys(spec.labels).sort()).toEqual([...spec.answers].sort());
        }
        expect(FEEDBACK_PROMPTS['expense_log.intent'].labels.other).toBe('Something else');
        expect(FEEDBACK_PROMPTS['account.discovery'].title).toBe('How did you first hear about Stash?');
    });

    it('validates an answer against its own question, not the union', () => {
        expect(isFeedbackAnswer('expense_log.intent', 'just_bought')).toBe(true);
        expect(isFeedbackAnswer('expense_log.intent', 'tiktok')).toBe(false);
        expect(isFeedbackAnswer('account.discovery', 'tiktok')).toBe(true);
        expect(isFeedbackAnswer('account.discovery', 'just_bought')).toBe(false);
        expect(isFeedbackAnswer('account.discovery', 42)).toBe(false);
    });

    it('declares every translatable English source in the strings module (brands and generic sources excepted)', () => {
        const generic = new Set(['Something else', 'A friend', 'TikTok', 'Instagram']);
        for (const spec of Object.values(FEEDBACK_PROMPTS)) {
            const sources = [spec.title, spec.prompt, ...Object.values(spec.labels)].filter((s): s is string => !!s);
            for (const source of sources) {
                if (generic.has(source)) continue;
                expect(FEEDBACK_PROMPT_UI_STRINGS).toContain(source);
            }
        }
    });
});

describe('translations', () => {
    const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter((code) => code !== 'en');

    it.each(NON_ENGLISH)('every source the card renders resolves in %s, through autoStrings', (lang) => {
        const table = getAutoTranslations(lang);
        const own = FEEDBACK_PROMPT_TRANSLATIONS[lang] ?? {};
        expect(Object.keys(own).sort()).toEqual([...FEEDBACK_PROMPT_UI_STRINGS].sort());
        for (const source of FEEDBACK_PROMPT_UI_STRINGS) {
            expect(table[source]).toBe(own[source]);
            expect(own[source].trim()).not.toBe('');
            if (source.includes(' ')) expect(own[source]).not.toBe(source);
            if (source.includes('Stash')) expect(own[source]).toContain('Stash');
        }
        // Reused generic sources: already translated, never redeclared here.
        for (const generic of ['Not now', 'Something else', 'A friend']) {
            expect(table[generic]).toBeTruthy();
            expect(own).not.toHaveProperty(generic);
        }
    });
});

// ─── Config ──────────────────────────────────────────────────────────────────

describe('clampConfig', () => {
    it('accepts the documented row', () => {
        expect(clampConfig(RAW_ENABLED)).toEqual({
            enabled: true,
            audience: 'all',
            questions: { 'expense_log.intent': true, 'account.discovery': true },
            min_account_age_hours: 72,
            journey_cooldown_days: 14,
            global_cooldown_days: 7,
            max_asks_per_60d: 3,
        });
    });

    it.each<[string, unknown]>([
        ['null', null],
        ['a string', 'enabled'],
        ['an array', [RAW_ENABLED]],
        ['enabled false', { ...RAW_ENABLED, enabled: false }],
        ['enabled missing', { ...RAW_ENABLED, enabled: undefined }],
        ['enabled "true"', { ...RAW_ENABLED, enabled: 'true' }],
        ['an unknown audience', { ...RAW_ENABLED, audience: 'everyone' }],
        ['no audience', { ...RAW_ENABLED, audience: undefined }],
        ['no questions', { ...RAW_ENABLED, questions: undefined }],
        ['questions as an array', { ...RAW_ENABLED, questions: [] }],
        ['a question entry without a boolean', { ...RAW_ENABLED, questions: { 'expense_log.intent': { enabled: 'yes' } } }],
        ['a question entry that is not an object', { ...RAW_ENABLED, questions: { 'expense_log.intent': true } }],
        ['a numeric string', { ...RAW_ENABLED, min_account_age_hours: '1' }],
        ['a non-finite number', { ...RAW_ENABLED, max_asks_per_60d: Number.POSITIVE_INFINITY }],
        ['NaN', { ...RAW_ENABLED, global_cooldown_days: Number.NaN }],
    ])('fails closed on %s', (_label, raw) => {
        expect(clampConfig(raw)).toBeNull();
    });

    it('clamps every number to the code floors, so config can only make asks rarer', () => {
        const clamped = clampConfig({
            ...RAW_ENABLED,
            min_account_age_hours: 1,
            journey_cooldown_days: 0,
            global_cooldown_days: -5,
            max_asks_per_60d: 50,
        });
        expect(clamped).toMatchObject({
            min_account_age_hours: 72,
            journey_cooldown_days: 14,
            global_cooldown_days: 7,
            max_asks_per_60d: 3,
        });
    });

    it('keeps stricter values and floors a fractional or negative cap', () => {
        expect(clampConfig({ ...RAW_ENABLED, min_account_age_hours: 240, global_cooldown_days: 30, max_asks_per_60d: 1.9 }))
            .toMatchObject({ min_account_age_hours: 240, global_cooldown_days: 30, max_asks_per_60d: 1 });
        expect(clampConfig({ ...RAW_ENABLED, max_asks_per_60d: -2 })).toMatchObject({ max_asks_per_60d: 0 });
    });

    it('takes the defaults for missing numbers and treats a missing question as off', () => {
        const clamped = clampConfig({ enabled: true, audience: 'internal', questions: { 'account.discovery': { enabled: true } } });
        expect(clamped).toEqual({
            enabled: true,
            audience: 'internal',
            questions: { 'expense_log.intent': false, 'account.discovery': true },
            ...FEEDBACK_CONFIG_FLOORS,
        });
    });
});

describe('readFeedbackConfig', () => {
    it('reads the feedback_prompt_v1 row of app_config, read-only', async () => {
        mockMaybeSingle.mockResolvedValue({ data: { value: RAW_ENABLED }, error: null });
        await expect(readFeedbackConfig(NOW)).resolves.toMatchObject({ enabled: true, audience: 'all' });
        expect(mockFromTables).toEqual(['app_config']);
        expect(FEEDBACK_CONFIG_KEY).toBe('feedback_prompt_v1');
    });

    it('returns null when there is no row', async () => {
        mockMaybeSingle.mockResolvedValue({ data: null, error: null });
        await expect(readFeedbackConfig(NOW)).resolves.toBeNull();
    });

    it('returns null on a read error', async () => {
        mockMaybeSingle.mockResolvedValue({ data: null, error: { message: 'permission denied' } });
        await expect(readFeedbackConfig(NOW)).resolves.toBeNull();
    });

    it('returns null when the client throws', async () => {
        mockMaybeSingle.mockImplementation(() => { throw new Error('boom'); });
        await expect(readFeedbackConfig(NOW)).resolves.toBeNull();
    });

    it('returns null when the row is disabled or malformed', async () => {
        mockMaybeSingle.mockResolvedValue({ data: { value: { ...RAW_ENABLED, enabled: false } }, error: null });
        await expect(readFeedbackConfig(NOW)).resolves.toBeNull();
    });

    it('returns null after 3 s when the read hangs', async () => {
        jest.useFakeTimers();
        mockMaybeSingle.mockReturnValue(new Promise(() => {}));
        const pending = readFeedbackConfig(NOW);
        await flushMicrotasks();
        jest.advanceTimersByTime(2999);
        await flushMicrotasks();
        let settled = false;
        void pending.then(() => { settled = true; });
        await flushMicrotasks();
        expect(settled).toBe(false);
        jest.advanceTimersByTime(1);
        await expect(pending).resolves.toBeNull();
        // A timeout is not cached: the next check reads again.
        expect(await AsyncStorage.getItem(FEEDBACK_CONFIG_CACHE_KEY)).toBeNull();
    });

    it('caches a read (row or no row) for an hour', async () => {
        mockMaybeSingle.mockResolvedValue({ data: { value: RAW_ENABLED }, error: null });
        await readFeedbackConfig(NOW);
        mockMaybeSingle.mockResolvedValue({ data: null, error: null });
        await expect(readFeedbackConfig(NOW + 59 * MIN)).resolves.toMatchObject({ enabled: true });
        expect(mockMaybeSingle).toHaveBeenCalledTimes(1);

        // Stale after an hour: the missing row now wins, and is itself cached.
        await expect(readFeedbackConfig(NOW + 61 * MIN)).resolves.toBeNull();
        await expect(readFeedbackConfig(NOW + 62 * MIN)).resolves.toBeNull();
        expect(mockMaybeSingle).toHaveBeenCalledTimes(2);
    });

    it('ignores an unreadable cache entry', async () => {
        await AsyncStorage.setItem(FEEDBACK_CONFIG_CACHE_KEY, '{not json');
        mockMaybeSingle.mockResolvedValue({ data: { value: RAW_ENABLED }, error: null });
        await expect(readFeedbackConfig(NOW)).resolves.toMatchObject({ enabled: true });
    });
});

describe('isInternalUser', () => {
    it('reads profiles.is_internal and caches a definite answer', async () => {
        mockMaybeSingle.mockResolvedValue({ data: { is_internal: true }, error: null });
        await expect(isInternalUser('u1')).resolves.toBe(true);
        await expect(isInternalUser('u1')).resolves.toBe(true);
        expect(mockMaybeSingle).toHaveBeenCalledTimes(1);
        expect(mockFromTables).toEqual(['profiles']);
    });

    it.each<[string, () => void]>([
        ['an error', () => mockMaybeSingle.mockResolvedValue({ data: null, error: { message: 'x' } })],
        ['no row', () => mockMaybeSingle.mockResolvedValue({ data: null, error: null })],
        ['a non-boolean column', () => mockMaybeSingle.mockResolvedValue({ data: { is_internal: null }, error: null })],
        ['a throw', () => mockMaybeSingle.mockImplementation(() => { throw new Error('x'); })],
    ])('fails closed on %s', async (_label, arrange) => {
        arrange();
        await expect(isInternalUser('u1')).resolves.toBe(false);
    });

    it('is false without a user', async () => {
        await expect(isInternalUser(null)).resolves.toBe(false);
        expect(mockMaybeSingle).not.toHaveBeenCalled();
    });
});

// ─── Per-user state ──────────────────────────────────────────────────────────

describe('feedback state', () => {
    it('starts empty, and an unreadable value reads as null (do not ask)', () => {
        expect(parseFeedbackState(null)).toEqual(emptyFeedbackState());
        expect(parseFeedbackState('{oops')).toBeNull();
        expect(parseFeedbackState('[]')).toBeNull();
        expect(parseFeedbackState(JSON.stringify({ lastShownAt: 'yesterday' }))).toBeNull();
        expect(parseFeedbackState(JSON.stringify({ shownAt: ['x'] }))).toBeNull();
        expect(parseFeedbackState(JSON.stringify({ consecutiveNonAnswers: -1 }))).toBeNull();
        expect(parseFeedbackState(JSON.stringify({ perJourney: { expense_log: 'x' } }))).toBeNull();
    });

    it('round-trips through AsyncStorage per user, one write at a time', async () => {
        await Promise.all([
            updateFeedbackState('u1', (s) => applyShown(s, 'expense_log', NOW)),
            updateFeedbackState('u1', (s) => applyOutcome(s, 'not_now', NOW + 1000)),
        ]);
        const stored = await readFeedbackState('u1');
        expect(stored).toEqual({
            lastShownAt: NOW,
            perJourney: { expense_log: NOW },
            shownAt: [NOW],
            consecutiveNonAnswers: 1,
            lifetimeNotNow: 1,
            lastNotNowAt: NOW + 1000,
        });
        expect(await AsyncStorage.getItem(feedbackStateKey('u2'))).toBeNull();
        expect(feedbackStateKey('u1')).toBe('@stashai:feedback_prompt_v1:u1');
    });

    it('does not write over an unreadable value', async () => {
        await AsyncStorage.setItem(feedbackStateKey('u1'), '{oops');
        await expect(updateFeedbackState('u1', (s) => applyShown(s, 'expense_log', NOW))).resolves.toBeNull();
        expect(await AsyncStorage.getItem(feedbackStateKey('u1'))).toBe('{oops');
    });

    it('keeps only the last 60 days of showings', () => {
        const next = applyShown(state({ shownAt: [NOW - 70 * DAY, NOW - 30 * DAY] }), 'account', NOW);
        expect(next.shownAt).toEqual([NOW - 30 * DAY, NOW]);
        expect(next.perJourney).toEqual({ account: NOW });
    });
});

describe('isTabRootRoute', () => {
    it('is true only for the four visible tab roots', () => {
        for (const route of FEEDBACK_TAB_ROOTS) expect(isTabRootRoute(route)).toBe(true);
        expect(FEEDBACK_TAB_ROOTS).toEqual(['/', '/goals', '/chat', '/profile']);
        for (const route of ['/goals/new', '/plan', '/scanner', '', null, undefined]) expect(isTabRootRoute(route)).toBe(false);
    });
});

// ─── Decision ────────────────────────────────────────────────────────────────

describe('decideFeedbackPrompt', () => {
    it('shows the intent question when every rule holds', () => {
        expect(decideFeedbackPrompt(eligible())).toEqual({ show: true, key: 'expense_log.intent' });
    });

    it('asks discovery first, once per account, then intent', () => {
        const both = config({ questions: { 'expense_log.intent': true, 'account.discovery': true } });
        expect(decideFeedbackPrompt(eligible({ config: both, discoveryDone: false }))).toEqual({ show: true, key: 'account.discovery' });
        expect(decideFeedbackPrompt(eligible({ config: both, discoveryDone: true }))).toEqual({ show: true, key: 'expense_log.intent' });
        const discoveryOnly = config({ questions: { 'expense_log.intent': false, 'account.discovery': true } });
        expect(decideFeedbackPrompt(eligible({ config: discoveryOnly, discoveryDone: false }))).toEqual({ show: true, key: 'account.discovery' });
        expect(decideFeedbackPrompt(eligible({ config: discoveryOnly, discoveryDone: true }))).toEqual({ show: false, reason: 'no_question' });
    });

    it('applies the internal audience', () => {
        const internal = config({ audience: 'internal' });
        expect(decideFeedbackPrompt(eligible({ config: internal, isInternal: false }))).toEqual({ show: false, reason: 'audience' });
        expect(decideFeedbackPrompt(eligible({ config: internal, isInternal: true }))).toEqual({ show: true, key: 'expense_log.intent' });
        // 'all' does not care.
        expect(decideFeedbackPrompt(eligible({ isInternal: false }))).toEqual({ show: true, key: 'expense_log.intent' });
    });

    // One case per eligibility rule and hard floor; each must say no with its own reason.
    it.each<[string, Partial<FeedbackDecisionInput>]>([
        ['disabled', { config: null }],
        ['no_question', { config: config({ questions: { 'expense_log.intent': false, 'account.discovery': false } }) }],
        ['signed_out', { signedIn: false }],
        ['anonymous', { isAnonymous: true }],
        ['too_new', { accountCreatedAt: NOW - 71 * HOUR }],
        ['too_new', { accountCreatedAt: null }],
        ['too_new', { config: config({ min_account_age_hours: 24 * 60 }), accountCreatedAt: NOW - 30 * DAY }],
        ['stopped', { stopped: true }],
        ['stopped', { state: state({ lifetimeNotNow: 3 }) }],
        ['state_unavailable', { state: null }],
        ['session_cap', { shownThisSession: true }],
        ['session_ask', { lastAskAt: NOW - 8 * MIN, sessionStartedAt: NOW - 10 * MIN }],
        // The session floor on its own: the other ask is past the 30-minute window.
        ['session_ask', { lastAskAt: NOW - 40 * MIN, sessionStartedAt: NOW - 60 * MIN }],
        ['recent_ask', { lastAskAt: NOW - 29 * MIN, sessionStartedAt: NOW - 10 * MIN }],
        ['recent_error', { lastErrorAt: NOW - 4 * MIN }],
        ['min_gap', { state: state({ lastShownAt: NOW - 2 * DAY, shownAt: [NOW - 2 * DAY] }) }],
        ['global_cooldown', { state: state({ lastShownAt: NOW - 6 * DAY, shownAt: [NOW - 6 * DAY] }) }],
        ['global_cooldown', { config: config({ global_cooldown_days: 30 }), state: state({ lastShownAt: NOW - 20 * DAY, shownAt: [NOW - 20 * DAY] }) }],
        ['journey_cooldown', { state: state({ lastShownAt: NOW - 10 * DAY, perJourney: { expense_log: NOW - 10 * DAY }, shownAt: [NOW - 10 * DAY] }) }],
        ['cap_60d', { state: state({ lastShownAt: NOW - 20 * DAY, perJourney: { expense_log: NOW - 20 * DAY }, shownAt: [NOW - 50 * DAY, NOW - 35 * DAY, NOW - 20 * DAY] }) }],
        ['cap_60d', { config: config({ max_asks_per_60d: 1 }), state: state({ lastShownAt: NOW - 20 * DAY, shownAt: [NOW - 20 * DAY] }) }],
        ['not_now_cooldown', { state: state({ lastShownAt: NOW - 20 * DAY, shownAt: [NOW - 20 * DAY], lastNotNowAt: NOW - 20 * DAY, consecutiveNonAnswers: 1, lifetimeNotNow: 1 }) }],
        ['non_answer_cooldown', { state: state({ lastShownAt: NOW - 60 * DAY, consecutiveNonAnswers: 2 }) }],
        ['app_inactive', { appActiveSinceMs: null }],
        ['app_inactive', { appActiveSinceMs: 999 }],
        ['keyboard', { keyboardVisible: true }],
        ['vault_locked', { vaultUnlocked: false }],
        ['not_tab_root', { routeIsTabRoot: false }],
        ['busy_surface', { busySurface: true }],
        ['undone', { undone: true }],
        ['new_journey', { newJourneySinceTrigger: true }],
    ])('says no: %s', (reason, over) => {
        expect(decideFeedbackPrompt(eligible(over))).toEqual({ show: false, reason });
    });

    it('lets an old ask or error pass once its window is over', () => {
        expect(decideFeedbackPrompt(eligible({ lastAskAt: NOW - 31 * MIN, sessionStartedAt: NOW - 10 * MIN, lastErrorAt: NOW - 6 * MIN })))
            .toEqual({ show: true, key: 'expense_log.intent' });
    });

    it('keeps journey cooldowns per journey: a recent discovery ask does not block intent', () => {
        const both = config({ questions: { 'expense_log.intent': true, 'account.discovery': true } });
        const asked = state({ lastShownAt: NOW - 10 * DAY, perJourney: { account: NOW - 10 * DAY }, shownAt: [NOW - 10 * DAY] });
        expect(decideFeedbackPrompt(eligible({ config: both, discoveryDone: true, state: asked })))
            .toEqual({ show: true, key: 'expense_log.intent' });
    });

    it('never throws: a broken input is a no', () => {
        const broken = eligible({ state: { shownAt: null } as unknown as FeedbackPromptState });
        expect(decideFeedbackPrompt(broken)).toEqual({ show: false, reason: 'error' });
    });
});

describe('dismissal memory', () => {
    /** Show the intent card at `at`, then apply `outcome`. */
    const asked = (s: FeedbackPromptState, at: number, outcome: Parameters<typeof applyOutcome>[1]) =>
        applyOutcome(applyShown(s, 'expense_log', at), outcome, at + 5000);
    const decideAt = (s: FeedbackPromptState, at: number) => decideFeedbackPrompt(eligible({ now: at, state: s, accountCreatedAt: at - 400 * DAY }));

    it('answered: the journey (14 d) and global (7 d) cooldowns run from the showing', () => {
        const s = asked(state(), NOW, 'answered');
        expect(s.consecutiveNonAnswers).toBe(0);
        expect(decideAt(s, NOW + 5 * DAY)).toEqual({ show: false, reason: 'global_cooldown' });
        expect(decideAt(s, NOW + 8 * DAY)).toEqual({ show: false, reason: 'journey_cooldown' });
        expect(decideAt(s, NOW + 15 * DAY)).toEqual({ show: true, key: 'expense_log.intent' });
    });

    it('an answer resets the non-answer streak', () => {
        const s = asked(asked(state(), NOW - 40 * DAY, 'ignored_timeout'), NOW, 'answered');
        expect(s.consecutiveNonAnswers).toBe(0);
    });

    it('Not now: 30 days', () => {
        const s = asked(state(), NOW, 'not_now');
        expect(s).toMatchObject({ lifetimeNotNow: 1, consecutiveNonAnswers: 1 });
        expect(decideAt(s, NOW + 20 * DAY)).toEqual({ show: false, reason: 'not_now_cooldown' });
        expect(decideAt(s, NOW + 31 * DAY)).toEqual({ show: true, key: 'expense_log.intent' });
    });

    it('2 non-answers in a row: 90 days', () => {
        const first = asked(state(), NOW - 100 * DAY, 'ignored_timeout');
        const second = asked(first, NOW, 'navigated_away');
        expect(second.consecutiveNonAnswers).toBe(2);
        expect(decideAt(second, NOW + 60 * DAY)).toEqual({ show: false, reason: 'non_answer_cooldown' });
        expect(decideAt(second, NOW + 91 * DAY)).toEqual({ show: true, key: 'expense_log.intent' });
    });

    it('backgrounded counts as a non-answer; undo changes nothing', () => {
        expect(applyOutcome(state(), 'backgrounded', NOW).consecutiveNonAnswers).toBe(1);
        const before = state({ consecutiveNonAnswers: 1, lifetimeNotNow: 1 });
        expect(applyOutcome(before, 'undo', NOW)).toEqual(before);
    });

    it('3 lifetime Not now: stopped for good', () => {
        let s = state();
        s = asked(s, NOW - 200 * DAY, 'not_now');
        s = asked(s, NOW - 100 * DAY, 'answered');
        s = asked(s, NOW - 60 * DAY, 'not_now');
        expect(decideAt(s, NOW)).toEqual({ show: true, key: 'expense_log.intent' });
        s = asked(s, NOW, 'not_now');
        expect(s.lifetimeNotNow).toBe(3);
        expect(decideAt(s, NOW + 400 * DAY)).toEqual({ show: false, reason: 'stopped' });
    });
});
