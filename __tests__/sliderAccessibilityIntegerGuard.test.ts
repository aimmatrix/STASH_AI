/**
 * Guard: iOS (Fabric) converts accessibilityValue min/max/now to `long long`
 * and THROWS on a fractional number ("Loss of precision during arithmetic
 * conversion"), which the ErrorBoundary turns into "Something went wrong".
 *
 * Reproduced natively 2026-10-14 (session 09, iPhone 17e sim, nl/EUR): typing
 * "25,9" into an onboarding plan amount made the slider's max 3 x 25.9 =
 * 77.69999999999999 and crashed onboarding. Any decimal amount (9.99) did it.
 *
 * The spoken `text` keeps the exact amount; min/max/now must be integers.
 */
import fs from 'fs';
import path from 'path';

const ROOT = path.join(__dirname, '..');

function sourcesWithAccessibilityValue(): string[] {
    const out: string[] = [];
    const walk = (dir: string) => {
        for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, e.name);
            if (e.isDirectory()) { if (e.name !== 'node_modules') walk(full); continue; }
            if (!/\.tsx$/.test(e.name)) continue;
            if (fs.readFileSync(full, 'utf8').includes('accessibilityValue={{')) out.push(full);
        }
    };
    walk(path.join(ROOT, 'components'));
    walk(path.join(ROOT, 'app'));
    return out;
}

describe('accessibilityValue min/max/now are integers', () => {
    it('the onboarding plan slider rounds max and now', () => {
        const src = fs.readFileSync(path.join(ROOT, 'components/onboarding/plan/screens/SwipeV3Screens.tsx'), 'utf8');
        expect(src).toContain('max: Math.round(max)');
        expect(src).toMatch(/now: Math\.round\(/);
        expect(src).not.toMatch(/accessibilityValue=\{\{ min: 0, max, now: row\.unit/);
    });

    it('every min/max/now in the app is a literal, a rounded value or a known-integer state', () => {
        const offenders: string[] = [];
        for (const file of sourcesWithAccessibilityValue()) {
            const src = fs.readFileSync(file, 'utf8');
            for (const m of src.matchAll(/accessibilityValue=\{\{([^}]*)\}\}/g)) {
                for (const k of ['min', 'max', 'now']) {
                    const v = new RegExp(`\\b${k}:\\s*([^,}]+)`).exec(m[1]);
                    if (!v) continue;
                    const expr = v[1].trim();
                    // Literals, Math.round(...), and the two audited integer states.
                    if (/^\d+$/.test(expr) || /^Math\.round\(/.test(expr) || ['level', 'safeScore'].includes(expr)) continue;
                    offenders.push(`${path.relative(ROOT, file)}: ${k}: ${expr}`);
                }
            }
        }
        expect(offenders).toEqual([]);
    });

    it('Math.round makes the reproduced value safe', () => {
        expect(Number.isInteger(Math.round(3 * 25.9))).toBe(true);
        expect(Math.round(3 * 25.9)).toBe(78);
    });
});
