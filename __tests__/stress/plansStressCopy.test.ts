// Stress F: heroPlanLine + plan copy (lib/heroPlanLine.ts, lib/planCopy.ts, the i18n modules).
//
//  F1  random plan states in every language: never throws; the line's KIND follows the
//      spec's priority list (shortfall > comeback pending > offer > running-comeback-over
//      > planned today > day after > running comeback > saving-for), computed here by an
//      independent decision function; no NaN / undefined / Infinity / null / [object /
//      unsubstituted {token} in the text.
//  F2  hostile user labels (RTL marks, emoji, 60 characters, '{label}' / '{amount}' /
//      '{count}' text, regex-replacement specials '$&' '$1' '$$') render VERBATIM, in
//      every language.
//  F3  every plan source string in every language: the {tokens} equal the English set,
//      nothing is empty, Arabic never keeps the English sentence inside; Arabic amounts
//      come out bidi-isolated.

import { currencyMinorUnitFactor } from '../../constants/Currencies';
import { ATLAS_ACTION_TRANSLATIONS } from '../../constants/i18n/atlasActionStrings';
import { AUTO_TRANSLATIONS } from '../../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES, type LanguageCode } from '../../constants/i18n/languages';
import { SPEND_PLAN_TRANSLATIONS, SPEND_PLAN_UI_STRINGS } from '../../constants/i18n/spendPlanStrings';
import { isolateName, stripIsolates } from '../../lib/currencyBidi';
import { heroPlanLine, type HeroPlanDetail, type HeroPlanLineInput } from '../../lib/heroPlanLine';
import { setActiveTranslationLanguage } from '../../lib/i18n/translationStore';
import { formatPlanMoney, planTf } from '../../lib/planCopy';
import type { ComebackProgress } from '../../lib/spendPlans';
import { check, keyFromNumber, localAt, localNumber, runProperty, type PropertyCtx, RANGE_START } from './plansStressKit';

const LANGS = SUPPORTED_LANGUAGE_CODES as readonly LanguageCode[];
const CURRENCIES = ['GBP', 'USD', 'EUR', 'AED', 'OMR', 'NGN'] as const;
const stats: Record<string, number> = {};
const bump = (k: string): void => { stats[k] = (stats[k] ?? 0) + 1; };

const HOSTILE_LABELS = [
    'Night out', '{label}', '{amount}', '{count}', '{day}', '{spent}', '{planned}', '{diff}', '{total}', '{kept}', '{amount} {label} {count}',
    'Cost: $&', '$1', '$$', "$'", '$`', 'back\\slash \\1', '100% $0 %s %d', 'نزهة ليلية', 'מסיבה', 'RLM‏ mark', 'LRM‎ mark', '‮RLO text‬',
    'emoji 🎉🎉🎉', '👩‍👩‍👧‍👦 family', 'x'.repeat(60), 'word '.repeat(12).trim(), '  padded  ', 'two\nlines', 'tab\there', '</b><script>', '"q" \'s\'',
];

const FORBIDDEN = /NaN|undefined|Infinity|\bnull\b|\[object/;

function genDetail(ctx: PropertyCtx, now: Date, cur: string, labelPool: readonly (string | null)[]): HeroPlanLineInput {
    const { rng } = ctx;
    const today = localNumber(now);
    const label = (): string | null => rng.pick(labelPool);
    const money = (): number => rng.money(0, rng.chance(0.1) ? 2000 : 120);
    const plannedToday = rng.chance(0.3) ? { date: keyFromNumber(today), amount: money(), label: label(), ...(rng.chance(0.85) ? { id: 'pt' } : {}) } : null;
    const aheadCount = rng.pick([0, 0, 1, 1, 2, 3]);
    const plansAhead = Array.from({ length: aheadCount }, (_, i) => ({ date: keyFromNumber(today + 1 + i * rng.int(1, 5)), amount: money(), label: label(), ...(rng.chance(0.85) ? { id: `pa${i}` } : {}) }));
    const total = rng.int(1, 31);
    const dayIndex = rng.int(1, total);
    const started = rng.chance(0.75);
    const finished = !started ? false : rng.chance(0.2);
    const progress = rng.chance(0.55)
        ? {
            started, dayIndex: started ? dayIndex : 0, totalDays: total, kept: rng.int(0, Math.max(0, dayIndex - 1)), missed: rng.int(0, 2), dots: [],
            finished, finishedYesterday: finished && rng.chance(0.5), ...(rng.chance(0.2) ? { tallyKnown: false } : {}),
        } as const
        : null;
    const normal = money() + 1;
    const offer = rng.chance(0.4)
        ? { over: money() + 0.01, unplannedDaily: rng.chance(0.15) ? 0 : Math.max(0, normal - rng.money(0, normal)), normalDaily: normal }
        : null;
    const yesterdayKinds = ['under', 'over', 'exact', 'ask'] as const;
    const result = rng.chance(0.35) ? (() => { const kind = rng.pick(yesterdayKinds); const spent = kind === 'ask' ? 0 : money(); return { kind, spent, diff: kind === 'exact' || kind === 'ask' ? 0 : money() }; })() : null;
    const detail: HeroPlanDetail = {
        supported: rng.chance(0.96),
        plannedToday: plannedToday as HeroPlanDetail['plannedToday'],
        plansAhead: plansAhead as HeroPlanDetail['plansAhead'],
        planAdjustment: plansAhead.length && !plannedToday ? -rng.money(0, 30) : rng.money(0, 30),
        planShortfall: rng.chance(0.12) ? rng.money(0.01, 60) : 0,
        comebackProgress: progress as HeroPlanDetail['comebackProgress'],
        yesterdayBigDayResult: result,
        comebackOffer: offer,
    };
    return {
        planDetail: detail,
        activeComeback: rng.chance(0.85) ? { id: 'cb', daily_amount: rng.chance(0.9) ? rng.money(0, 60) : null } : null,
        yesterdayBigDay: rng.chance(0.85) ? { id: 'yb', label: label(), amount: money() } : null,
        currencyCode: cur,
        now,
    };
}

/** The spec's priority list, as an independent decision function. */
function expectedKind(i: HeroPlanLineInput): string | null {
    const d = i.planDetail;
    if (!d || !d.supported) return null;
    const eps = 0.5 / currencyMinorUnitFactor(i.currencyCode);
    const p = d.comebackProgress;
    const cb = i.activeComeback;
    if (d.planShortfall > eps) return 'shortfall';
    if (cb && p && !p.started && !p.finished) return 'comeback_pending';
    const o = d.comebackOffer;
    const meaningful = !!o && o.unplannedDaily > eps && o.normalDaily - o.unplannedDaily >= 2 * eps - 1e-9;   // shortfall already ruled out
    if (!d.plannedToday && o && meaningful) return cb && p && p.started && !p.finished ? 'comeback_over' : 'comeback_offer';
    if (d.plannedToday) return 'planned_today';
    if (i.yesterdayBigDay && d.yesterdayBigDayResult) return d.yesterdayBigDayResult.kind === 'ask' ? 'day_after_ask' : 'day_after_result';
    if (p && cb) {
        if (p.finished) { if (p.finishedYesterday && p.tallyKnown !== false) return 'comeback_done'; }
        else if (p.started) return 'comeback_active';
    }
    if (d.plansAhead[0] && d.planAdjustment < -eps) return 'saving_for';
    return null;
}

const tokensOf = (s: string): string[] => (s.match(/\{[a-zA-Z_]+\}/g) ?? []).sort();

afterAll(() => { setActiveTranslationLanguage('en'); });

describe('F1. heroPlanLine: priority and clean text, every language', () => {
    it.each(LANGS)('%s: 1,500 random plan states', lang => {
        setActiveTranslationLanguage(lang);
        runProperty(`heroFuzz-${lang}`, 100_000_000 + LANGS.indexOf(lang) * 10_000, 1500, ctx => {
            const { rng } = ctx;
            const nowNum = rng.int(RANGE_START, RANGE_START + 100);
            const now = localAt(nowNum, rng.pick([0, 12, 23]), rng.int(0, 59));
            const input = genDetail(ctx, now, rng.pick(CURRENCIES), [null, null, 'Night out', 'Birthday', 'نزهة']);
            ctx.repro({ lang, ...input, now: now.toISOString() });
            const line = heroPlanLine(input);
            const want = expectedKind(input);
            check((line?.kind ?? null) === want, 'wrong line for the state (priority order)', { got: line?.kind ?? null, want });
            if (!line) { bump('hero.null'); return; }
            const text = stripIsolates(line.text);
            check(!FORBIDDEN.test(text), 'forbidden text in a hero line', { text });
            check(!/\{[a-zA-Z_]+\}/.test(text), 'unsubstituted {token} in a hero line', { text });
            check(text.trim().length > 0, 'empty hero line');
            check((line.target === null) === (line.kind === 'day_after_result' || line.kind === 'comeback_done' || (line.kind === 'planned_today' && !input.planDetail!.plannedToday!.id) || (line.kind === 'saving_for' && !input.planDetail!.plansAhead[0].id) || (line.kind === 'shortfall' && !(input.planDetail!.plannedToday?.id ?? input.planDetail!.plansAhead[0]?.id))), 'tappable iff there is somewhere to go', { line });
            bump(`hero.kind.${line.kind}`);
        });
    });
});

describe('F2. hostile labels render verbatim, every language', () => {
    it.each(LANGS)('%s', lang => {
        setActiveTranslationLanguage(lang);
        const now = localAt(RANGE_START + 40, 12);
        const today = localNumber(now);
        for (const raw of HOSTILE_LABELS) {
            const trimmed = raw.trim();
            const shown = isolateName(trimmed);
            const base: HeroPlanDetail = {
                supported: true, plannedToday: null, plansAhead: [], planAdjustment: 0, planShortfall: 0,
                comebackProgress: null, yesterdayBigDayResult: null, comebackOffer: null,
            };
            const lines: [string, ReturnType<typeof heroPlanLine>][] = [
                ['planned_today', heroPlanLine({ planDetail: { ...base, plannedToday: { date: keyFromNumber(today), amount: 30, label: raw, id: 'p' } }, currencyCode: 'GBP', now })],
                ['saving_for', heroPlanLine({ planDetail: { ...base, plansAhead: [{ date: keyFromNumber(today + 3), amount: 30, label: raw, id: 'p' }], planAdjustment: -1.54 }, currencyCode: 'GBP', now })],
                ['day_after_ask', heroPlanLine({
                    planDetail: { ...base, yesterdayBigDayResult: { kind: 'ask', spent: 0, diff: 0 } },
                    yesterdayBigDay: { id: 'y', label: raw, amount: 30 }, currencyCode: 'GBP', now,
                })],
                ['day_after_result', heroPlanLine({
                    planDetail: { ...base, yesterdayBigDayResult: { kind: 'under', spent: 26, diff: 4 } },
                    yesterdayBigDay: { id: 'y', label: raw, amount: 30 }, currencyCode: 'GBP', now,
                })],
            ];
            for (const [kind, line] of lines) {
                check(line !== null && line.kind === kind, `expected the ${kind} line`, { line, raw });
                check(line.text.includes(shown), `${lang}/${kind}: the label was not rendered verbatim`, { raw, text: line.text });
                // Nothing else in the sentence may have been substituted INSIDE the label, and no token may survive outside it.
                const rest = line.text.split(shown).join('');
                check(!/\{[a-zA-Z_]+\}/.test(rest), `${lang}/${kind}: an unsubstituted token survived`, { raw, text: line.text });
                check(line.text.split(shown).length === 2, `${lang}/${kind}: the label appears more than once (a token inside it was expanded)`, { raw, text: line.text });
                bump('label.checked');
            }
            // planTf itself, the shared filler: a value is never re-scanned for tokens.
            const filled = planTf('{label}: {amount} planned for today', { '{label}': raw, '{amount}': '£30' });
            check(filled.includes(raw) && filled.split('£30').length === 2, 'planTf expanded a token inside a value', { raw, filled });
        }
    });
});

describe('F3. translations: tokens, emptiness, Arabic isolation', () => {
    const atlasSources = (lang: LanguageCode) => Object.keys(ATLAS_ACTION_TRANSLATIONS[lang] ?? {});
    const BREAKDOWN_SOURCES = ['{label} plan', 'Your plan for today', 'Saving for {count} planned days', 'Saving for {day}: {label}', 'Saving for {day}'];

    it.each(LANGS.filter(l => l !== 'en'))('%s: every plan source keeps its {tokens} and is not empty', lang => {
        const problems: string[] = [];
        const check1 = (source: string, translated: unknown, where: string) => {
            if (typeof translated !== 'string' || !translated.trim()) { problems.push(`${where}: "${source}" has no translation`); return; }
            if (JSON.stringify(tokensOf(translated)) !== JSON.stringify(tokensOf(source))) problems.push(`${where}: "${source}" tokens ${tokensOf(translated)} != ${tokensOf(source)}`);
            if (lang === 'ar' && /[A-Za-z]{4,}/.test(translated.replace(/Stash|Atlas|Solon|Pro|Runway|App Store/g, '').replace(/\{[a-zA-Z_]+\}/g, ''))) {
                problems.push(`${where}: "${source}" still has English words in Arabic: ${translated}`);
            }
            if (lang === 'ar' && translated.includes(source) && /[A-Za-z]{4,}/.test(source.replace(/\{[a-zA-Z_]+\}/g, ''))) problems.push(`${where}: Arabic contains the English source "${source}"`);
        };
        for (const source of SPEND_PLAN_UI_STRINGS) check1(source, SPEND_PLAN_TRANSLATIONS[lang]?.[source], 'spendPlanStrings');
        for (const source of atlasSources(lang)) check1(source, ATLAS_ACTION_TRANSLATIONS[lang]?.[source], 'atlasActionStrings');
        for (const source of BREAKDOWN_SOURCES) check1(source, AUTO_TRANSLATIONS[lang]?.[source], 'breakdown/autoStrings');
        expect(problems).toEqual([]);
    });

    it('Arabic: every amount substituted into a plan sentence is bidi-isolated', () => {
        setActiveTranslationLanguage('ar');
        const now = localAt(RANGE_START + 40, 12);
        const today = localNumber(now);
        for (const cur of CURRENCIES) {
            const m = (n: number) => formatPlanMoney(n, cur);
            const detail = (over: Partial<HeroPlanDetail>): HeroPlanDetail => ({
                supported: true, plannedToday: null, plansAhead: [], planAdjustment: 0, planShortfall: 0, comebackProgress: null, yesterdayBigDayResult: null, comebackOffer: null, ...over,
            });
            const progress: ComebackProgress = { started: true, dayIndex: 3, totalDays: 13, kept: 2, missed: 0, dots: [], finished: false, finishedYesterday: false };
            const cases: [string, HeroPlanLineInput, number[]][] = [
                ['planned today', { planDetail: detail({ plannedToday: { date: keyFromNumber(today), amount: 30, label: 'Night out', id: 'p' } }), currencyCode: cur, now }, [30]],
                ['offer', { planDetail: detail({ comebackOffer: { over: 15, unplannedDaily: 8.85, normalDaily: 10 } }), currencyCode: cur, now }, [15]],
                ['over while running', { planDetail: detail({ comebackOffer: { over: 15, unplannedDaily: 8.85, normalDaily: 10 }, comebackProgress: progress }), activeComeback: { id: 'c', daily_amount: 8.85 }, currencyCode: cur, now }, [15]],
                ['pending', { planDetail: detail({ comebackProgress: { ...progress, started: false, dayIndex: 0 } }), activeComeback: { id: 'c', daily_amount: 8.85 }, currencyCode: cur, now }, [8.85]],
                ['saving', { planDetail: detail({ plansAhead: [{ date: keyFromNumber(today + 3), amount: 30, label: 'Night out', id: 'p' }], planAdjustment: -1.54 }), currencyCode: cur, now }, [1.54]],
                ['day after under', { planDetail: detail({ yesterdayBigDayResult: { kind: 'under', spent: 26, diff: 4 } }), yesterdayBigDay: { id: 'y', label: 'Night out', amount: 30 }, currencyCode: cur, now }, [26, 30, 4]],
                ['day after over', { planDetail: detail({ yesterdayBigDayResult: { kind: 'over', spent: 38, diff: 8 } }), yesterdayBigDay: { id: 'y', label: 'Night out', amount: 30 }, currencyCode: cur, now }, [38, 8]],
            ];
            for (const [name, input, amounts] of cases) {
                const line = heroPlanLine(input);
                check(line !== null, `no line for ${name}`, { cur });
                for (const amount of amounts) {
                    check(line.text.includes(m(amount)), `ar/${cur}/${name}: amount ${amount} was not substituted bidi-isolated`, { text: line.text, want: m(amount) });
                    check(m(amount).startsWith('⁦') && m(amount).endsWith('⁩'), 'formatPlanMoney must wrap in LRI..PDI', { m: m(amount) });
                }
                bump('ar.isolated');
            }
        }
        setActiveTranslationLanguage('en');
    });
});

it('copy stress reaches the states it claims to (coverage floor)', () => {
    const kinds = ['shortfall', 'comeback_pending', 'comeback_offer', 'comeback_over', 'planned_today', 'day_after_result', 'day_after_ask', 'comeback_active', 'comeback_done', 'saving_for'];
    const missing = kinds.filter(k => (stats[`hero.kind.${k}`] ?? 0) < 50);
    console.log('plansStressCopy', JSON.stringify(stats));
    expect(missing).toEqual([]);
    expect(stats['label.checked']).toBeGreaterThanOrEqual(HOSTILE_LABELS.length * 4 * LANGS.length);
    expect(stats['ar.isolated']).toBe(CURRENCIES.length * 7);
});
