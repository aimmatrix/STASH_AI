/**
 * Stash Bot leads sign-up (botOnboarding flag, canvas "Stash Bot leads sign-up").
 *
 * Guards:
 *   - the name rules (what the server accepts) and Shuffle;
 *   - only the eight free, non-Pro shells are offered on day one;
 *   - each step's line comes from a translated source, and its tokens are filled;
 *   - every source is translated in all seven languages with its {tokens} intact and
 *     "Stash Bot" / "Pro" left as they are;
 *   - the sign-up choice reaches the account after the plan saves, survives an offline
 *     save, and a server without stash_pet_set_name keeps the name on the phone;
 *   - Back from Bills skips the statement step only when the bot leads sign-up;
 *   - the asleep card's call can never run the old battery clock (its own function);
 *   - the migration only stops the clock for accounts that are not Pro.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { STASH_BOT_ONBOARDING_TRANSLATIONS, STASH_BOT_ONBOARDING_UI_STRINGS } from '../constants/i18n/stashBotOnboardingStrings';
import { vnextBackScreen } from '../lib/plan/planBills';
import { persistBotIdentity, readBotName, readPendingBotIdentity, savePendingBotIdentity } from '../lib/stashBot/botIdentity';
import { BOT_NAMES, FREE_SHELLS, cleanBotName, isFreeShell, nextBotName } from '../lib/stashBot/botNames';
import { billsLine, botA11yLabel, dateLine, meetLine, moneyLine, revealLine, usernameLine } from '../lib/stashBot/onboardingLines';
import { parseState, sleepStashPet } from '../lib/stashPet/api';

const mockRpc = jest.fn();
jest.mock('../lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a), from: jest.fn() } }));

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter((c) => c !== 'en');
const TOKEN = /\{[a-z]+\}/g;
const ROOT = join(__dirname, '..');

beforeEach(async () => {
    mockRpc.mockReset();
    await AsyncStorage.clear();
});

describe('the name and colour', () => {
    it('keeps a name to what the server accepts', () => {
        expect(cleanBotName('  Bix  the   bot ')).toBe('Bix the bot ');
        expect(cleanBotName('<b>Pip</b>')).toBe('bPipb');
        expect(cleanBotName('Zoë-Mae O’Neil')).toBe('Zoë-Mae O’Neil');
        expect(cleanBotName('بكس')).toBe('بكس');
        expect(cleanBotName('A very very long bot name')).toHaveLength(16);
    });

    it('shuffles to a different name every time, round the list', () => {
        expect(nextBotName('Bix')).toBe('Pip');
        expect(nextBotName('somebody')).toBe(BOT_NAMES[0]);
        expect(nextBotName(BOT_NAMES[BOT_NAMES.length - 1])).toBe(BOT_NAMES[0]);
    });

    it('offers only the free, non-Pro shells on day one', () => {
        expect(FREE_SHELLS.map((s) => s.id)).toEqual(['cloud', 'mint', 'peach', 'blush', 'lilac', 'sky', 'lemon', 'coral']);
        expect(isFreeShell('gold')).toBe(false);
        expect(isFreeShell('holo')).toBe(false);
    });
});

describe('what the bot says', () => {
    it('reacts to each kind of answer, not each keystroke', () => {
        expect(meetLine({ kind: 'colour', colourName: 'Mint' })).toEqual({ line: 'Mint? Ooh, very me.', reaction: 'celebrate' });
        expect(meetLine({ kind: 'name', name: ' Pip ' }).line).toBe('Pip. Yes. That’s my name now.');
        expect(meetLine({ kind: 'name', name: '' }).reaction).toBeNull();
        expect(moneyLine(null, false).reaction).toBeNull();
        expect(moneyLine('£40', true)).toEqual({ line: '£40. Tight, but we’ll make it stretch.', reaction: null });
        expect(moneyLine('£640', false).line).toBe('£640. I’ll guard it with my life.');
        expect(dateLine(null).reaction).toBeNull();
        expect(dateLine(1).line).toBe('That’s soon. Easy.');
        expect(dateLine(5).line).toBe('5 days. I’ll count them down with you.');
        expect(dateLine(19).reaction).toBe('point');
        expect(billsLine('from_statement').reaction).toBe('celebrate');
        expect(revealLine('£33.28').line).toBe('£33.28 a day! We can work with that.');
        expect(revealLine(null).reaction).toBeNull();
        expect(botA11yLabel('Bix')).toBe('Bix, your Stash Bot');
    });

    it('never frowns: the worried face reads as cross on a phone', () => {
        const all = [moneyLine('£6', true), moneyLine('£600', false), dateLine(1), dateLine(5), dateLine(30), revealLine(null), revealLine('£1'),
            billsLine('empty'), billsLine('listed'), billsLine('from_statement'), billsLine('nothing_due'), usernameLine()];
        for (const l of all) expect(l.reaction).not.toBe('worried');
    });

    it('says only sources this module translates', () => {
        const said = [
            meetLine({ kind: 'start' }), meetLine({ kind: 'colour', colourName: 'Sky' }), meetLine({ kind: 'name', name: 'x' }), meetLine({ kind: 'name', name: '' }),
            moneyLine(null, false), moneyLine('1', true), moneyLine('1', false),
            dateLine(null), dateLine(1), dateLine(5), dateLine(20),
            billsLine('empty'), billsLine('listed'), billsLine('from_statement'), billsLine('nothing_due'),
            revealLine('1'), revealLine(null), usernameLine(),
        ];
        const sources = new Set<string>(STASH_BOT_ONBOARDING_UI_STRINGS);
        const shapes = [...sources].map((src) => new RegExp(`^${src.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{[a-z]+\}/g, '.+')}$`));
        for (const { line } of said) expect(shapes.some((re) => re.test(line))).toBe(true);
    });
});

describe('translations', () => {
    it('translates every source in every language, tokens and brand intact', () => {
        for (const code of NON_ENGLISH) {
            const table = STASH_BOT_ONBOARDING_TRANSLATIONS[code] ?? {};
            expect(Object.keys(table).sort()).toEqual([...STASH_BOT_ONBOARDING_UI_STRINGS].sort());
            for (const source of STASH_BOT_ONBOARDING_UI_STRINGS) {
                const out = table[source];
                expect(out && out.trim()).toBeTruthy();
                expect(out).not.toBe(source);
                expect((out.match(TOKEN) ?? []).sort()).toEqual((source.match(TOKEN) ?? []).sort());
                if (source.includes('Stash Bot')) expect(out).toContain('Stash Bot');
                if (/\bPro\b/.test(source)) expect(out).toContain('Pro');
            }
        }
    });

    it('is what the screens render', () => {
        const files = [
            'lib/stashBot/onboardingLines.ts', 'components/onboarding/plan/ui/BotMeet.tsx', 'components/onboarding/plan/ui/BotHost.tsx',
            'components/onboarding/plan/screens/VNextScreens.tsx', 'components/onboarding/plan/PlanOnboardingFlow.tsx',
            'components/onboarding/ReminderStep.tsx', 'components/stashBot/StashBotAsleepCard.tsx',
        ].map((f) => readFileSync(join(ROOT, f), 'utf8')).join('\n');
        for (const source of STASH_BOT_ONBOARDING_UI_STRINGS) {
            const quoted = [`'${source}'`, `"${source}"`, `>${source}<`];
            expect(quoted.some((q) => files.includes(q)) ? source : `missing: ${source}`).toBe(source);
        }
    });
});

describe('the bot reaches the account after the plan saves', () => {
    const state = (extra: Record<string, unknown> = {}) => ({ balance: 100, lifetime: 100, dead: false, days_since_log: 0, look: { shell: 'cloud' }, ...extra });

    it('creates the pet, paints it and names it, then forgets the pending choice', async () => {
        await savePendingBotIdentity({ name: 'Pip', colour: 'sky' });
        mockRpc.mockImplementation(async (fn: string) => ({ data: fn === 'stash_pet_sync' ? state() : { ok: true, ...state({ name: 'Pip' }) }, error: null }));
        await expect(persistBotIdentity('u1')).resolves.toBe('saved');
        expect(mockRpc.mock.calls.map((c) => c[0])).toEqual(['stash_pet_sync', 'stash_pet_set_look', 'stash_pet_set_name']);
        expect(mockRpc.mock.calls[1][1]).toEqual({ p_look: expect.objectContaining({ shell: 'sky' }) });
        expect(mockRpc.mock.calls[2][1]).toEqual({ p_name: 'Pip' });
        await expect(readPendingBotIdentity()).resolves.toBeNull();
        await expect(readBotName('u1')).resolves.toBe('Pip');
    });

    it('keeps the choice for another try when offline', async () => {
        await savePendingBotIdentity({ name: 'Pip', colour: 'mint' });
        mockRpc.mockRejectedValue(new Error('Network request failed'));
        await expect(persistBotIdentity('u1')).resolves.toBe('retry_later');
        await expect(readPendingBotIdentity()).resolves.toEqual({ name: 'Pip', colour: 'mint' });
        await expect(readBotName('u1')).resolves.toBe('Pip');
    });

    it('keeps the name on the phone when the server has no stash_pet_set_name yet', async () => {
        await savePendingBotIdentity({ name: 'Bix', colour: 'mint' });
        mockRpc.mockImplementation(async (fn: string) => (fn === 'stash_pet_set_name'
            ? { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } }
            : { data: { ok: true, ...state({ look: { shell: 'mint' } }) }, error: null }));
        await expect(persistBotIdentity('u1')).resolves.toBe('name_local_only');
        expect(mockRpc.mock.calls.map((c) => c[0])).toEqual(['stash_pet_sync', 'stash_pet_set_name']); // already Mint: no repaint
        await expect(readBotName('u1')).resolves.toBe('Bix');
    });

    it('does nothing with nothing waiting', async () => {
        await expect(persistBotIdentity('u1')).resolves.toBe('nothing_pending');
        expect(mockRpc).not.toHaveBeenCalled();
    });

    it('falls back to Bix and Mint for a damaged choice', async () => {
        await AsyncStorage.setItem('stash_bot_pending_identity_v1', JSON.stringify({ name: '   ', colour: 'gold' }));
        await expect(readPendingBotIdentity()).resolves.toEqual({ name: 'Bix', colour: 'mint' });
    });
});

describe('the server side', () => {
    it('reads the name and the asleep flag', () => {
        expect(parseState({ name: ' Bix ', asleep: true })).toMatchObject({ name: 'Bix', asleep: true });
        expect(parseState({})).toMatchObject({ name: null, asleep: false });
    });

    it('asleep card: a server without stash_pet_sleep shows nothing', async () => {
        mockRpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } });
        await expect(sleepStashPet()).resolves.toBeNull();
        mockRpc.mockResolvedValue({ data: { none: true }, error: null });
        await expect(sleepStashPet()).resolves.toBeNull();
        expect(mockRpc).toHaveBeenCalledWith('stash_pet_sleep', undefined);
    });

    it('the card never syncs (sync runs the battery clock on a server without the migration)', () => {
        const card = readFileSync(join(ROOT, 'components/stashBot/StashBotAsleepCard.tsx'), 'utf8');
        expect(card).not.toMatch(/syncStashPet\s*\(/);
        expect(card).toMatch(/sleepStashPet\(\)/);
    });

    it('the migration stops the clock only when not Pro, and restarts it from zero', () => {
        const sql = readFileSync(join(ROOT, 'supabase/migrations/20261027120000_stash_bot_name_and_sleep.sql'), 'utf8');
        expect(sql).toMatch(/^-- NOT APPLIED YET/);
        expect(sql).toMatch(/v_pro := public\.stash_pet_is_pro\(v_user\);\s*\n\s*if v_pet\.died_at is null and not v_pro then/);
        expect(sql).toMatch(/asleep_since is not null then\s*\n\s*v_pet\.last_charged_at := now\(\);/);
        expect(sql).toMatch(/grant execute on function public\.stash_pet_set_name\(text\), public\.stash_pet_sleep\(\) to authenticated;/);
        expect(sql).toMatch(/revoke all on function public\.stash_pet_set_name\(text\), public\.stash_pet_sleep\(\) from public, anon;/);
    });
});

describe('Back from Bills', () => {
    it('goes to the statement step only when it exists', () => {
        expect(vnextBackScreen('payments')).toBe('statement');
        expect(vnextBackScreen('payments', true)).toBe('date');
        expect(vnextBackScreen('welcome', true)).toBeNull();
    });
});
