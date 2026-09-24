/**
 * Atlas's APP KNOWLEDGE names the bottom tabs. It shipped for months with tabs
 * that no longer exist (Audit, Calendar, Spending) and sent users looking for
 * them. This pins the prompt to the real tab bar: if a tab is added, removed,
 * renamed or hidden in app/(tabs)/_layout.tsx, this fails until APP KNOWLEDGE
 * says the same thing.
 */
import fs from 'fs';
import path from 'path';
import { APP_KNOWLEDGE_TABS, buildAtlasSystemPrompt, type AtlasTurnInput } from '../supabase/functions/_shared/atlasPrompt';

const root = process.cwd();
const layout = fs.readFileSync(path.join(root, 'app/(tabs)/_layout.tsx'), 'utf8');
const strings = fs.readFileSync(path.join(root, 'constants/i18n/strings.ts'), 'utf8');

/** The English label of every tab the bar shows, in order. */
function visibleTabLabels(): string[] {
    const screens = layout.split('<Tabs.Screen').slice(1).map((chunk) => chunk.slice(0, chunk.indexOf('/>')));
    const labels: string[] = [];
    for (const screen of screens) {
        if (/href:\s*null/.test(screen)) continue;
        const key = screen.match(/title:\s*t\('([a-z_]+)'\)/)?.[1];
        if (!key) throw new Error(`A visible tab has no t('…') title: ${screen.slice(0, 80)}`);
        const label = strings.match(new RegExp(`\\b${key}:\\s*'([^']+)'`))?.[1];
        if (!label) throw new Error(`No English string for ${key}`);
        labels.push(label);
    }
    return labels;
}

const helpTurn: AtlasTurnInput = {
    persona: 'atlas',
    voiceCall: false,
    userMessage: 'where do I find my goals?',
    history: [],
    contextJSON: '{}',
    regionCode: 'GB',
    currencySymbol: '£',
    currencyCode: 'GBP',
    affordabilityEnabled: true,
    nearbyMode: 'no_location',
    hasLocation: false,
    halalOnly: false,
    roastMode: false,
    shoppingListAttached: false,
    coachIntensity: 'balanced',
    solonCharacter: 'solon',
    languageDirective: '',
    now: Date.parse('2026-09-24T12:00:00Z'),
};

describe('APP KNOWLEDGE tab names', () => {
    it('match the visible tabs in app/(tabs)/_layout.tsx, in order', () => {
        const tabs = visibleTabLabels();
        expect(tabs.length).toBeGreaterThanOrEqual(3);
        expect([...APP_KNOWLEDGE_TABS]).toEqual(tabs);
    });

    it('are what the prompt actually says on an app-help turn', () => {
        const prompt = buildAtlasSystemPrompt(helpTurn);
        const line = prompt.split('\n').find((l) => l.startsWith('- TABS'));
        expect(line).toBeDefined();
        const listed = line!.slice(line!.indexOf(':') + 1, line!.indexOf('.')).split(',').map((s) => s.trim());
        expect(listed).toEqual(visibleTabLabels());
    });

    it('never sends anyone to a hidden screen as if it were a tab', () => {
        const prompt = buildAtlasSystemPrompt(helpTurn);
        for (const hidden of ['Audit tab', 'Calendar tab', 'Spending tab', 'Chat tab →']) {
            expect(prompt).not.toContain(hidden);
        }
    });

    it('says plainly that no bank linking works', () => {
        const prompt = buildAtlasSystemPrompt({ ...helpTurn, userMessage: 'can I connect my bank account?' });
        expect(prompt).toContain('no bank linking works in Stash right now');
        expect(prompt).not.toMatch(/TrueLayer|Connect a bank"|auto-pulls balances/);
    });

    it('describes bank linking only when the server re-enables Open Banking', () => {
        const off = buildAtlasSystemPrompt({ ...helpTurn, userMessage: 'can I connect my bank account?' });
        expect(off).toContain('"Track a credit card manually" or "Track a debit card manually"');
        const on = buildAtlasSystemPrompt({ ...helpTurn, userMessage: 'can I connect my bank account?', openBankingEnabled: true });
        expect(on).toContain('Tap "Connect a bank"');
        expect(on).not.toContain('no bank linking works in Stash right now');
    });
});
