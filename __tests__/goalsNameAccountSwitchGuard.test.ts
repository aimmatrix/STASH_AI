/**
 * Source-scan guard (the goals tab has no render harness): the "<name>'s goals"
 * header must never show a previous account's name. The profile effect has to
 * reset on every account change (including sign-out) and drop a late response
 * for a previous account via an alive flag released in the cleanup.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const src = readFileSync(join(__dirname, '..', 'app/(tabs)/goals/index.tsx'), 'utf8');

function nameEffect(): string {
    const start = src.indexOf("select('full_name, nickname')");
    expect(start).toBeGreaterThan(-1);
    const from = src.lastIndexOf('useEffect(() => {', start);
    const end = src.indexOf('}, [user?.id]);', start);
    expect(from).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    return src.slice(from, end);
}

test('the name effect clears the name before the null-user early return', () => {
    const body = nameEffect();
    const reset = body.indexOf("setFirstName('')");
    const early = body.indexOf('if (!user?.id) return;');
    expect(reset).toBeGreaterThan(-1);
    expect(early).toBeGreaterThan(-1);
    expect(reset).toBeLessThan(early);
});

test('a late response for a previous account is ignored', () => {
    const body = nameEffect();
    expect(body).toMatch(/let alive = true;/);
    expect(body).toMatch(/if \(alive\) setFirstName\(/);
    expect(body).toMatch(/return \(\) => \{ alive = false; \};/);
});
