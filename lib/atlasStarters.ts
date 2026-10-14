/**
 * lib/atlasStarters.ts
 *
 * Stable intent registry for the Atlas / Solon starter chips. Routing and
 * analytics use the `id`; the label and the text that is inserted or sent are
 * derived from the English source through the existing translation system, so
 * a Dutch user never sends English.
 *
 * Pure: no React, no router. `translate` defaults to translateUiString.
 */

import { translateUiString } from './i18n/translationStore';

export type AtlasStarterKind = 'prefill' | 'send' | 'action';

export type AtlasStarterId =
    | 'atlas.can_i_afford'
    | 'atlas.find_money'
    | 'atlas.roast'
    | 'atlas.spend_today'
    | 'atlas.money_win'
    | 'solon.should_i_buy'
    | 'solon.talk_me_out'
    | 'solon.just_spent'
    | 'solon.biggest_leak'
    | 'solon.how_am_i_doing';

export interface AtlasStarter {
    id: AtlasStarterId;
    persona: 'atlas' | 'solon';
    kind: AtlasStarterKind;
    labelEn: string;
    textEn: string;
}

/** Order = display order within each persona. */
export const ATLAS_STARTERS: readonly AtlasStarter[] = [
    { id: 'atlas.can_i_afford', persona: 'atlas', kind: 'prefill', labelEn: 'Can I afford…', textEn: 'Can I afford ' },
    { id: 'atlas.find_money', persona: 'atlas', kind: 'action', labelEn: 'Find me money', textEn: 'Find me money' },
    { id: 'atlas.roast', persona: 'atlas', kind: 'action', labelEn: 'Roast my spending', textEn: 'Roast my spending' },
    {
        id: 'atlas.spend_today',
        persona: 'atlas',
        kind: 'send',
        labelEn: 'What can I spend today without breaking anything?',
        textEn: 'What can I spend today without breaking anything?',
    },
    {
        id: 'atlas.money_win',
        persona: 'atlas',
        kind: 'send',
        labelEn: 'Give me one money win I can do this week.',
        textEn: 'Give me one money win I can do this week.',
    },
    { id: 'solon.should_i_buy', persona: 'solon', kind: 'prefill', labelEn: 'Should I buy…', textEn: 'Should I buy ' },
    {
        id: 'solon.talk_me_out',
        persona: 'solon',
        kind: 'prefill',
        labelEn: 'Talk me out of…',
        textEn: 'Talk me out of spending ',
    },
    { id: 'solon.just_spent', persona: 'solon', kind: 'prefill', labelEn: 'I just spent…', textEn: 'I just spent ' },
    {
        id: 'solon.biggest_leak',
        persona: 'solon',
        kind: 'send',
        labelEn: "What's my biggest money leak right now?",
        textEn: "What's my biggest money leak right now?",
    },
    {
        id: 'solon.how_am_i_doing',
        persona: 'solon',
        kind: 'send',
        labelEn: 'How am I doing this month?',
        textEn: 'How am I doing this month?',
    },
];

export function startersFor(persona: 'atlas' | 'solon'): readonly AtlasStarter[] {
    return ATLAS_STARTERS.filter((s) => s.persona === persona);
}

export function getStarter(id: string): AtlasStarter | null {
    return ATLAS_STARTERS.find((s) => s.id === id) ?? null;
}

/** Translate `en`, never returning empty: a missing/blank translation falls back to English. */
function safeTranslate(translate: (en: string) => string, en: string): string {
    let out: string;
    try {
        out = translate(en);
    } catch {
        return en;
    }
    return typeof out === 'string' && out.trim().length > 0 ? out : en;
}

/**
 * Localized label + payload. A 'prefill' payload always ends with exactly one
 * space so the cursor lands after it; the trimmed source is tried when the
 * spaced one has no translation.
 */
export function resolveStarter(
    s: AtlasStarter,
    translate: (en: string) => string = translateUiString,
): { id: AtlasStarterId; kind: AtlasStarterKind; label: string; text: string } {
    const label = safeTranslate(translate, s.labelEn).trim();

    if (s.kind !== 'prefill') {
        return { id: s.id, kind: s.kind, label, text: safeTranslate(translate, s.textEn).trim() };
    }

    const spaced = safeTranslate(translate, s.textEn);
    let body = spaced;
    if (spaced === s.textEn) {
        // Possibly no translation for the spaced key; try the trimmed one.
        const trimmedEn = s.textEn.trim();
        const viaTrimmed = safeTranslate(translate, trimmedEn);
        if (viaTrimmed !== trimmedEn) body = viaTrimmed;
    }
    const clean = body.trim() || s.textEn.trim();
    return { id: s.id, kind: s.kind, label, text: `${clean} ` };
}
