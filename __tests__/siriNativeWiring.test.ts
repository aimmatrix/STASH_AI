import fs from 'fs';
import path from 'path';

const root = path.join(__dirname, '..');
const read = (...parts: string[]) => fs.readFileSync(path.join(root, ...parts), 'utf8');

describe('Siri native intent wiring', () => {
    const source = read('plugins', 'siri', 'StashAppIntents.swift');
    const plugin = read('plugins', 'withQuickExpenseAppIntent.js');

    it('includes the plugin in the build and has it copy and compile the Swift source', () => {
        expect(read('app.config.js')).toContain("'./plugins/withQuickExpenseAppIntent'");
        expect(plugin).toContain("const SWIFT_SOURCE = fs.readFileSync(path.join(__dirname, 'siri/StashAppIntents.swift'), 'utf8');");
        expect(plugin).toContain('withDangerousMod');
        expect(plugin).toContain('withAppDelegate');
        expect(plugin).toContain('withXcodeProject');
        expect(plugin).toContain('project.addSourceFile');
        expect(plugin).toContain('StashAIAppShortcuts.updateAppShortcutParameters()');
    });

    it('uses the same private App Group for entitlement, native mailbox, and JS bridge', () => {
        const group = 'group.com.ammadd04.stashai';
        expect(source).toContain(`UserDefaults(suiteName: "${group}")`);
        // ios/ is generated and absent in clean CI checkouts.
        expect(JSON.parse(read('app.json')).expo.ios.entitlements['com.apple.security.application-groups']).toContain(group);
        expect(read('lib', 'siriMailbox.ts')).toContain(`ExtensionStorage('${group}')`);
    });

    it('requires device authentication for spoken financial actions and cleans a late orphan result', () => {
        for (const intent of ['LogSpokenExpenseAppIntent', 'SpeakExpenseAppIntent', 'NextSubscriptionAppIntent', 'DailySafeToSpendAppIntent', 'CallSolonAppIntent', 'QuickExpenseAppIntent', 'QuickSubscriptionAppIntent']) {
            const body = source.slice(source.indexOf(`struct ${intent}`), source.indexOf('\n}', source.indexOf(`struct ${intent}`)));
            expect(body).toContain('authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication');
        }
        expect(source).toContain('key.hasPrefix("siri_result_")');
        expect(source).toContain('if store.string(forKey: requestKey) == nil');
    });

    // AppShortcut(intent: X(), phrases: [ ... ]) → intent name and its phrase literals.
    const shortcuts = [...source.matchAll(/AppShortcut\(intent: (\w+)\(\), phrases: \[([\s\S]*?)\]/g)]
        .map(([, intent, body]) => ({ intent, phrases: [...body.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map(m => m[1]) }));

    it('gives every Siri phrase the app name and exactly one owner, so Siri never asks "which one?"', () => {
        expect(shortcuts.length).toBeGreaterThanOrEqual(6);
        const owners = new Map<string, string>();
        for (const { intent, phrases } of shortcuts) {
            for (const phrase of phrases) {
                expect(phrase).toContain('\\(.applicationName)');
                const key = phrase.toLowerCase();
                expect(owners.get(key) ?? intent).toBe(intent);
                owners.set(key, intent);
            }
        }
    });

    it('sends every spoken-expense phrase to in-app listening, not to a Siri follow-up question', () => {
        const speak = shortcuts.find(s => s.intent === 'SpeakExpenseAppIntent')!;
        for (const phrase of ['\\(.applicationName) it', 'Tell \\(.applicationName) I spent', 'Log it with \\(.applicationName)', 'Log expense in \\(.applicationName)']) {
            expect(speak.phrases).toContain(phrase);
        }
        expect(shortcuts.some(s => s.intent === 'LogSpokenExpenseAppIntent')).toBe(false);
        // "Stash" must stay a registered app-name synonym for "Stash it" to exist.
        expect(plugin).toContain("INAlternativeAppName: 'Stash'");
    });

    it('marks its requests with the acknowledgement protocol the JavaScript checks', () => {
        expect(source).toContain('"protocol": 2');
    });
});
