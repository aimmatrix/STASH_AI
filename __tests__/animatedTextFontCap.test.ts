/**
 * Animated.Text is react-native's Text, not the app Text, so it never gets the
 * app-wide text-size cap (components/fontScaleCap). On Home that drew "Today's
 * tip" at about 3x at the largest iOS text size. Every Animated.Text must set
 * its own maxFontSizeMultiplier (or allowFontScaling).
 */
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

const root = join(__dirname, '..');

function sources(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) return sources(path);
        return /\.tsx$/.test(name) ? [path] : [];
    });
}

/** The opening tag starting at `from`: up to the first `>` outside braces that is not `=>`. */
function openingTag(code: string, from: number): string {
    let depth = 0;
    for (let i = from; i < code.length; i++) {
        const c = code[i];
        if (c === '{') depth++;
        else if (c === '}') depth--;
        else if (c === '>' && depth === 0 && code[i - 1] !== '=') return code.slice(from, i);
    }
    return code.slice(from);
}

it('every Animated.Text caps its text size', () => {
    const uncapped: string[] = [];
    for (const file of [...sources(join(root, 'app')), ...sources(join(root, 'components'))]) {
        const code = readFileSync(file, 'utf8');
        for (const match of code.matchAll(/<Animated\.Text\b/g)) {
            const tag = openingTag(code, match.index);
            if (!/maxFontSizeMultiplier|allowFontScaling/.test(tag)) {
                uncapped.push(`${file.slice(root.length + 1)}:${code.slice(0, match.index).split('\n').length}`);
            }
        }
    }
    expect(uncapped).toEqual([]);
});

it('Home holds its half-width cards at the chrome cap', () => {
    const home = readFileSync(join(root, 'app/(tabs)/index.tsx'), 'utf8');
    const open = home.indexOf('<FontScaleCap max={CHROME_FONT_SCALE}>');
    expect(open).toBeGreaterThan(-1);
    expect(home.slice(open, open + 200)).toContain('<View style={styles.grid}>');
});
