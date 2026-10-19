/**
 * Life mode in the scene (stash-pet/scene.js): the director's vocabulary and the scene's must
 * match, every command is answered, and each behaviour fits inside the director's watchdog.
 * How they look is checked in the playground (stash-pet/life-check.html).
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { CATALOGUE, LIFE_BEHAVIOURS } from '../lib/stashBot/life';

const source = readFileSync(join(__dirname, '../stash-pet/scene.js'), 'utf8');
const section = source.slice(source.indexOf('   Life mode.'), source.indexOf('   Host API'));
const lifeDefs = [...section.matchAll(/^LIFE\.(\w+) = \{\n {2}dur: ([\d.]+),/gm)].map(([, name, dur]) => ({ name, dur: Number(dur) }));
const sceneActions = (section.match(/const LIFE_SCENE_ACTIONS = new Set\(\[([^\]]+)\]\)/)?.[1] ?? '').match(/'(\w+)'/g)?.map((s) => s.slice(1, -1)) ?? [];

describe('Stash Bot life mode, in the scene', () => {
    it('answers the host’s life messages', () => {
        for (const type of ['life', 'do', 'cancel', 'attend']) expect(source).toContain(`case '${type}':`);
        expect(section).toContain("emitHost('did', { id: c.id, behaviour: c.behaviour, outcome");
        expect(section).toContain("emitHost('did', { id, behaviour: name, outcome: 'skipped' })");
        expect(section).toContain("emitHost('lifeFacts', facts)");
    });

    it('knows every behaviour the director can ask for', () => {
        const known = new Set([...lifeDefs.map((d) => d.name), ...sceneActions]);
        const missing = LIFE_BEHAVIOURS.filter((b) => b !== 'resume' && !known.has(b));
        expect(missing).toEqual([]);
        for (const name of sceneActions) expect(source).toMatch(new RegExp(`\\n  ${name}: \\{`)); // the older actions really exist
    });

    it('finishes each behaviour well inside the director’s watchdog', () => {
        for (const { name, dur } of lifeDefs) {
            if (name === 'coinBalance') continue; // its length is planned per run (at most 10.8 s)
            const expect_ms = CATALOGUE[name as keyof typeof CATALOGUE].durationMs;
            expect({ name, close: Math.abs(dur * 1000 - expect_ms) <= 600 }).toEqual({ name, close: true });
        }
        const longest = 1.2 + 3 * 2.4 + 2.4;
        expect(longest * 1000).toBeLessThan(CATALOGUE.coinBalance.durationMs * 1.6 + 4000);
    });

    it('stops choosing for itself in life mode, and steps aside for the user’s finger', () => {
        expect(source).toContain('if (anim.nextIdle <= 0 && !inBed() && !lifeMode.on)');
        expect(section).toContain("(anim.fingerAt ?? -10) < 2.5");
        expect(source).toContain('anim.lastPointer = anim.t; anim.fingerAt = anim.t;');
    });

    it('lets a tap interrupt a routine but not a celebration, and keeps the coin in his hand', () => {
        expect(source).toContain("if (lifeMode.cmd && !LIFE_TAP_KEEPS.has(lifeMode.cmd.behaviour)) lifeEnd('interrupted');");
        expect(section).toContain("const LIFE_TAP_KEEPS = new Set(['goalCheer', 'goalComplete'])");
        expect(section).toMatch(/cleanup: \(\) => \{ headG\.rotation\.z = 0; if \(coinPhys\.where !== 'hidden'\) LIFE\.coinBalance\.interrupt\(\); \}/);
    });

    it('tells the same story with Reduce Motion, without moving', () => {
        expect(section).toContain('if (reduceMotion) return;'); // no arm poses
        expect(section).toContain('anim.bounceV = 0; anim.spin = 0;');
        expect(section).toContain('if (reduceMotion) { // no tumbling');
    });
});
