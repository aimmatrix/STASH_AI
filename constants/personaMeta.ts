/**
 * constants/personaMeta.ts
 *
 * Static copy for the two chat personas. Every string here is an ENGLISH
 * SOURCE KEY: the screen runs it through translateUiString at render time and
 * constants/i18n/supplementalStrings.ts carries the translation for every
 * supported language (pinned by __tests__/personaMetaI18n.test.ts). Pure
 * module so the test can import it without mounting the chat screen.
 */

export type Persona = 'atlas' | 'solon';

export interface PersonaMeta {
    name: string;
    introTitle: string;
    introEmoji: string;
    introSubtitle: string;
    thinkingLabels: readonly string[];
}

export const PERSONA_META: Record<Persona, PersonaMeta> = {
    atlas: {
        name: 'Atlas',
        introTitle: 'Atlas',
        introEmoji: '👋',
        introSubtitle: "Ask about your money. I'll keep it simple.",
        thinkingLabels: [
            'Atlas is thinking…',
            'Atlas is checking your numbers…',
            'Atlas is looking at the trade-offs…',
            'Atlas is checking your goals…',
            'Atlas is doing the maths…',
            'Atlas is reading the recent pattern…',
        ],
    },
    solon: {
        name: 'Solon',
        introTitle: 'Solon',
        introEmoji: '🦉',
        introSubtitle: "Run a spend past me. I'll tell you straight.",
        thinkingLabels: [
            'Solon is thinking…',
            'Solon is checking the numbers…',
            'Solon is weighing it up…',
            'Solon is looking at the trade-off…',
            'Solon is checking what this leaves you…',
            'Solon is comparing it with your goals…',
        ],
    },
};

