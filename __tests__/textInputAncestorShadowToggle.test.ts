// Regression guard for the "keyboard comes up and goes straight back down"
// class (budget editor, 2026-09-04, build 118 / 2.2.0).
//
// On iOS with the New Architecture (RN 0.81 Fabric), ADDING or REMOVING the
// legacy `shadow*` props on a View that is an ANCESTOR of a focused TextInput
// makes Fabric rebuild that ancestor's native view, which drops the
// UITextField's first-responder status ~100ms after focus. The user sees the
// keyboard rise and immediately dismiss on every tap; they report it as the
// screen being "frozen". A shadow that is toggled by focus/active/error state
// is therefore never allowed on a container that holds a text input. Toggling
// backgroundColor / borderColor on the same container is fine (verified live
// on iOS 26.4), and the TextInput's own style may change freely.
//
// Verified live in the simulator via native os_log: becomeFirstResponder ->
// keyboardWillShow -> "key-window scene responder: (null)" within 60ms, with
// no JS blur call (TextInputState.blurTextInput / Keyboard.dismiss patched to
// log). Disabling only the focus-time shadow made the field keep focus.

import fs from 'fs';
import path from 'path';

const ROOT = path.join(__dirname, '..');
const SCAN_DIRS = ['app', 'components'];

// A style block whose NAME says it is state-driven. This is the enumeration
// axis of the class: a style that exists only while the input is focused /
// active / errored is, by construction, added and removed while typing.
const STATE_STYLE_NAME = /^\s*(\w*(?:[Ff]ocus|[Aa]ctive|[Ee]rror|[Ss]elected|[Ii]nvalid)\w*)\s*:\s*\{/;
const SHADOW_PROP = /\b(shadowColor|shadowOpacity|shadowRadius|shadowOffset|elevation|boxShadow)\b/;
const HAS_TEXT_INPUT = /<(TextInput|RNTextInput|BottomSheetTextInput)\b/;

function walk(dir: string, out: string[]): string[] {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
            walk(full, out);
        } else if (/\.(tsx|ts)$/.test(entry.name)) {
            out.push(full);
        }
    }
    return out;
}

/** Style blocks (name -> body) of every `name: { ... }` inside a StyleSheet-like literal. */
export function stateStylesWithShadow(source: string): string[] {
    const lines = source.split('\n');
    const offenders: string[] = [];
    for (let i = 0; i < lines.length; i += 1) {
        const m = STATE_STYLE_NAME.exec(lines[i]);
        if (!m) continue;
        // Collect until the matching close at the same indentation depth.
        let depth = 0;
        let body = '';
        for (let j = i; j < lines.length; j += 1) {
            body += `${lines[j]}\n`;
            depth += (lines[j].match(/\{/g) ?? []).length;
            depth -= (lines[j].match(/\}/g) ?? []).length;
            if (depth <= 0) break;
        }
        if (SHADOW_PROP.test(body)) offenders.push(m[1]);
    }
    return offenders;
}

describe('state-driven shadow styles never sit on a TextInput container (Fabric focus drop)', () => {
    const files = SCAN_DIRS.flatMap((d) => walk(path.join(ROOT, d), []));

    it('scans a meaningful number of screens', () => {
        expect(files.length).toBeGreaterThan(50);
    });

    it('finds no focus/active/error style with shadow props in a file that renders a text input', () => {
        const violations: string[] = [];
        for (const file of files) {
            const src = fs.readFileSync(file, 'utf8');
            if (!HAS_TEXT_INPUT.test(src)) continue;
            for (const name of stateStylesWithShadow(src)) {
                violations.push(`${path.relative(ROOT, file)} -> ${name}`);
            }
        }
        expect(violations).toEqual([]);
    });

    it('detector catches the original EditBudgetModal shape', () => {
        const bad = `
const styles = StyleSheet.create({
    row: { borderWidth: 1 },
    rowFocused: {
        backgroundColor: '#000',
        ...Platform.select({
            ios: { shadowColor: '#0f0', shadowOpacity: 0.35, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } },
            android: { elevation: 3 },
        }),
    },
});`;
        expect(stateStylesWithShadow(bad)).toEqual(['rowFocused']);
        const good = `
const styles = StyleSheet.create({
    rowFocused: { backgroundColor: '#000', borderColor: '#0f0' },
    card: { shadowColor: '#000', shadowOpacity: 0.2 },
});`;
        expect(stateStylesWithShadow(good)).toEqual([]);
    });
});
