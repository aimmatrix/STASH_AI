/**
 * __tests__/i18nInformalRegisterOutsideTables.test.ts
 *
 * i18nInformalRegister.test.ts keeps French on tu in every string the i18n
 * tables render. Two French catalogs live outside those tables and were
 * missed by the 2026-09-24 sweep: the home-screen widget's String Catalog
 * ("Choisissez ce que ce widget affiche") and the lifecycle push/email copy.
 * This holds them to the same register.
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

/** Where → why the formal-looking word is right there. */
const ALLOWED: Record<string, string> = {
    'email:email_d7_invite': 'plural: "vous gagnez chacun", the user and the friend',
};

const FORMAL = new Set(['vous', 'votre', 'vos', 'vôtre', 'vôtres', 'veuillez']);
/** Words ending in -ez that are not a vous verb form like "Appuyez". */
const NOT_A_VERB = new Set(['chez', 'assez', 'nez']);

function formalWords(text: string): string[] {
    return (text.replace(/rendez-vous/gi, '').match(/\p{L}+/gu) ?? []).filter(word => {
        const lower = word.toLowerCase();
        return FORMAL.has(lower) || (lower.endsWith('ez') && !NOT_A_VERB.has(lower));
    });
}

function widgetStrings(): [string, string][] {
    const catalog = JSON.parse(readFileSync(join(__dirname, '../targets/widget/assets/Localizable.xcstrings'), 'utf8'));
    return Object.entries(catalog.strings as Record<string, { localizations?: { fr?: { stringUnit?: { value?: string } } } }>)
        .map(([key, entry]): [string, string] => [`widget:${key}`, entry.localizations?.fr?.stringUnit?.value ?? ''])
        .filter(([, value]) => value);
}

function lifecycleStrings(): [string, string][] {
    const user = { nickname: 'Sam' } as CohortUser;
    return [...ALL_TOUCHES, ...INACTIVITY_TOUCHES].flatMap(({ key }): [string, string][] => {
        const push = getPushCopy(key, 'fr', user);
        const email = getEmailCopy(key, 'fr', user);
        return [
            [`push:${key}`, `${push.title} ${push.body}`],
            ...(email ? [[`email:${key}`, [email.subject, email.heading, ...email.body].join(' ')] as [string, string]] : []),
        ];
    });
}

describe('French outside the i18n tables', () => {
    const formal = [...widgetStrings(), ...lifecycleStrings()].filter(([, text]) => formalWords(text).length > 0);

    it('covers the widget and the lifecycle copy', () => {
        expect(widgetStrings().length).toBeGreaterThan(0);
        expect(lifecycleStrings().some(([where]) => where.startsWith('email:'))).toBe(true);
    });

    it('addresses the user with tu outside the allowlist', () => {
        const unexpected = formal
            .filter(([where]) => !(where in ALLOWED))
            .map(([where, text]) => `${where} → ${text} [${formalWords(text).join(', ')}]`);
        expect(unexpected).toEqual([]);
    });

    it('allowlists only copy that still reads formal', () => {
        const hits = new Set(formal.map(([where]) => where));
        expect(Object.keys(ALLOWED).filter(where => !hits.has(where))).toEqual([]);
    });
});
