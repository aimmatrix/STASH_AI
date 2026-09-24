/**
 * __tests__/i18nInformalRegisterOutsideTables.test.ts
 *
 * i18nInformalRegister.test.ts keeps every language informal in every string
 * the i18n tables render. Two catalogs live outside those tables and were
 * missed by the 2026-09-24 sweeps: the home-screen widget's String Catalog
 * ("Choisissez ce que ce widget affiche") and the lifecycle push/email copy
 * (the Turkish day-7 invite email still said "davet et, ikiniz de ...
 * kazanın"). This holds them to the same register, with the same detectors.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import {
    ALL_TOUCHES,
    INACTIVITY_TOUCHES,
    getEmailCopy,
    getPushCopy,
    type CohortUser,
} from '../supabase/functions/_shared/lifecycleTouches';
import { FORMAL, INFORMAL_LANGS, turkishSizCommands, type Lang } from './helpers/informalRegister';

/** Language → where → why the formal-looking word is right there. */
const ALLOWED: Record<Lang, Record<string, string>> = {
    fr: { 'email:email_d7_invite': 'plural: "vous gagnez chacun", the user and the friend' },
    de: {},
    es: {},
    it: {},
    nl: {},
    tr: { 'email:email_d7_invite': 'plural: "ikiniz de ... kazanırsınız", the user and the friend' },
};

type Catalog = { strings: Record<string, { localizations?: Partial<Record<Lang, { stringUnit?: { value?: string } }>> }> };

function widgetStrings(lang: Lang): [string, string][] {
    const catalog: Catalog = JSON.parse(readFileSync(join(__dirname, '../targets/widget/assets/Localizable.xcstrings'), 'utf8'));
    return Object.entries(catalog.strings)
        .map(([key, entry]): [string, string] => [`widget:${key}`, entry.localizations?.[lang]?.stringUnit?.value ?? ''])
        .filter(([, value]) => value);
}

function lifecycleStrings(lang: Lang): [string, string][] {
    const user = { nickname: 'Sam' } as CohortUser;
    return [...ALL_TOUCHES, ...INACTIVITY_TOUCHES].flatMap(({ key }): [string, string][] => {
        const push = getPushCopy(key, lang, user);
        const email = getEmailCopy(key, lang, user);
        return [
            [`push:${key}`, `${push.title} ${push.body}`],
            ...(email ? [[`email:${key}`, [email.subject, email.heading, ...email.body].join(' ')] as [string, string]] : []),
        ];
    });
}

describe.each(INFORMAL_LANGS)('%s outside the i18n tables', lang => {
    const copy = [...widgetStrings(lang), ...lifecycleStrings(lang)];
    const formal = copy.filter(([, text]) => FORMAL[lang](text).length > 0);

    it('covers the widget and the lifecycle copy', () => {
        expect(copy.some(([where]) => where.startsWith('widget:'))).toBe(true);
        expect(copy.some(([where]) => where.startsWith('email:'))).toBe(true);
    });

    it('addresses the user informally outside the allowlist', () => {
        const unexpected = formal
            .filter(([where]) => !(where in ALLOWED[lang]))
            .map(([where, text]) => `${where} → ${text} [${FORMAL[lang](text).join(', ')}]`);
        expect(unexpected).toEqual([]);
    });

    it('allowlists only copy that still reads formal', () => {
        const hits = new Set(formal.map(([where]) => where));
        expect(Object.keys(ALLOWED[lang]).filter(where => !hits.has(where))).toEqual([]);
    });
});

it('keeps the allowlisted Turkish plurals statements, not siz commands', () => {
    const copy = new Map([...widgetStrings('tr'), ...lifecycleStrings('tr')]);
    const commands = Object.keys(ALLOWED.tr)
        .map(where => [where, turkishSizCommands(copy.get(where) ?? '')] as const)
        .filter(([, found]) => found.length > 0)
        .map(([where, found]) => `${where} [${found.join(', ')}]`);
    expect(commands).toEqual([]);
});
