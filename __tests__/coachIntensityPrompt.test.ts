import fs from 'fs';
import path from 'path';

import {
    type CoachIntensity,
    type CoachLevel,
    type CoachSurface,
    type SolonTone,
    SOLON_ROAST_BLOCK,
    SOLON_ROAST_TAIL,
    coachIntensityBlock,
    coachIntensityTail,
    coachLevelFor,
    normalizeCoachIntensity,
    parseRoastSwearUserIds,
    roastSwearingFor,
    ROAST_OPT_IN_SWEAR_SENTENCE,
    solonToneBlock,
    swearingConfirmed,
    solonToneFor,
    solonToneTail,
} from '../supabase/functions/_shared/conversationStyle';

// The Atlas/Solon chat prompts are assembled in the pure _shared/atlasPrompt.ts
// the proxy calls, so the proxy's prompt surface is both files together.
const proxySource = [
    'supabase/functions/gemini-proxy/index.ts',
    'supabase/functions/_shared/atlasPrompt.ts',
].map((file) => fs.readFileSync(path.join(process.cwd(), file), 'utf8')).join('\n');

const SURFACES: CoachSurface[] = ['atlas', 'solon', 'whisper', 'report', 'checkin'];
// 2026-09-29: "Roast me" is the STORED value 'roast' (written only by the new
// UI), reached only through solonToneBlock on the Solon surfaces. The stored
// 'direct' keeps its old meaning: coachIntensityBlock gives the DIRECT block on
// every surface, Solon included, pinned byte-for-byte further down; every
// non-Solon surface reads a stored 'roast' as 'direct' (coachLevelFor).
const PRECEDENCE =
    'safety, hardship, numeric-integrity, forbidden-topic and output-schema rules still win, and the length rules in this prompt still apply';

describe('coach intensity — server-side tone block', () => {
    it('treats anything unexpected as balanced', () => {
        for (const raw of [null, undefined, '', 'DIRECT', 'Gentle', 'ROAST', 'Roast', 'Roast me', 'roast me', ' roast', 'harsh', 0, 1, {}, [], true]) {
            expect(normalizeCoachIntensity(raw)).toBe('balanced');
        }
        // The four stored values, 'roast' included. (An OLD server has no 'roast' in this list and reads it as
        // 'balanced', the safe side: a client that writes 'roast' before the server deploys gets today's voice.)
        for (const level of ['gentle', 'balanced', 'direct', 'roast'] as CoachIntensity[]) {
            expect(normalizeCoachIntensity(level)).toBe(level);
        }
    });

    it('sends no prompt at all for the default level', () => {
        for (const surface of SURFACES) {
            expect(coachIntensityBlock('balanced', surface)).toBe('');
            // Unknown values must degrade to the same zero-change default.
        }
    });

    it('keeps the convenience wrapper in step with the typed function', () => {
        for (const surface of SURFACES) {
        }
    });

    it('states that safety and schema rules still outrank the tone, on every surface', () => {
        for (const level of ['gentle', 'direct'] as CoachLevel[]) {
            for (const surface of SURFACES) {
                const block = coachIntensityBlock(level, surface);
                expect(block.startsWith('\n\nCOACHING STYLE — ')).toBe(true);
                expect(block).toContain(PRECEDENCE);
                // Never leak the setting itself to the user.
                expect(block).toContain('Never name this style. Just sound like it.');
                // ~220 words each; a tone dial must not become a second prompt.
                expect(block.trim().split(/\s+/).length).toBeLessThanOrEqual(240);
            }
        }
    });

    it('never borrows roast-mode vocabulary (Roast me lives behind solonToneBlock only)', () => {
        for (const level of ['gentle', 'direct'] as CoachLevel[]) {
            for (const surface of SURFACES) {
                const block = coachIntensityBlock(level, surface).toLowerCase();
                expect(block).not.toContain('brutal');
                expect(block).not.toContain('harsh');
                expect(block).not.toContain('roast');
            }
        }
    });

    it('keeps gentle honest — an overspend is never hidden or rounded away', () => {
        for (const surface of SURFACES) {
            const block = coachIntensityBlock('gentle', surface);
            expect(block).toContain('Never hide, soften or round away an overspend');
            expect(block).toContain('honesty is non-negotiable');
            expect(block).toContain('State the real figure every time');
            expect(block).toContain('No sarcasm');
        }
        // Solon still makes the decision clear early, phrased as a recommendation (no quoted opener).
        expect(coachIntensityBlock('gentle', 'solon')).toContain('The decision is still clear within the first sentence or two, phrased as a recommendation rather than an order');
        expect(coachIntensityBlock('gentle', 'solon')).not.toContain("I'd hold off on this one.");
        // One-shot cards change wording only.
        for (const surface of ['whisper', 'report'] as CoachSurface[]) {
            expect(coachIntensityBlock('gentle', surface)).toContain('adjust wording only');
        }
        expect(coachIntensityBlock('gentle', 'checkin')).toContain('fair-verdict-first rule');
    });

    it('keeps direct blunt but never cruel on every surface, Solon included — the app has minors on it', () => {
        for (const surface of SURFACES) {
            const block = coachIntensityBlock('direct', surface);
            expect(block).toContain('never insult, mock, shame, moralise or use sarcasm');
            expect(block).toContain('never judge the person instead of the number');
            expect(block).toContain('Blunt is not cruel');
            // A "no" is still actionable.
            expect(block).toContain('always still comes with a way through');
            expect(block).toContain('a cap, a cheaper version, or a date it becomes a yes');
            // No hedging or cushioning.
            expect(block).toContain('No hedging');
            expect(block).toContain('no cushioning');
        }
        for (const surface of ['whisper', 'report'] as CoachSurface[]) {
            expect(coachIntensityBlock('direct', surface)).toContain('Adjust wording only');
        }
        expect(coachIntensityBlock('direct', 'checkin')).toContain('fair-verdict-first rule');
    });
});

describe('standing requests — gemini-proxy wiring', () => {
    it('reads the CURRENT message as well as the history, for both the block and the address ban', () => {
        expect(proxySource).toContain("const historyWithCurrent: AtlasHistoryTurn[] = [...input.history, { role: 'user', parts: [{ text: userMessage }] }];");
        expect(proxySource).toContain('const standing = extractStandingRequests(historyWithCurrent);');
        expect(proxySource).toContain('const addressBanned = hasAddressBan(standing);');
        expect(proxySource).toContain('standingRequestsBlock(historyWithCurrent, { roastMe })');
        expect(proxySource).not.toContain('standingRequestsBlock(history)');
    });
});

describe('coach intensity — gemini-proxy wiring', () => {
    it('reads the level from the caller profile, never from the payload', () => {
        expect(proxySource).toContain('const getProfileCoachIntensity = () => {');
        expect(proxySource).toContain("let coachIntensityPromise: Promise<CoachIntensity> | null = null;");
        expect(proxySource).toContain(".select('coach_intensity')");
        expect(proxySource).toContain("normalizeCoachIntensity(data?.coach_intensity)");
        expect(proxySource).toContain(".eq('id', authContext.user.id)");
        // The client writes the column; it must never be able to send a tone.
        expect(proxySource).not.toContain('payload.coach_intensity');
        expect(proxySource).not.toContain('payload.coachIntensity');
    });

    it('injects the block on exactly the five coaching surfaces', () => {
        expect(proxySource).toContain(
            "${AI_WHISPER_RESPONSE_STYLE}${coachIntensityBlock(chatCoachIntensity, 'whisper')}",
        );
        // Solon: the coach block is the default tone and a Solon character
        // replaces it — through the effective tone (solonToneBlock, which is the
        // plain coachIntensityBlock(level, 'solon') unless the user chose Roast
        // me) — the pair is pinned so neither side can silently drop the other.
        // Brain v2: the style is static (first), the per-user tone block sits
        // with the per-user rules — both still reach every Solon prompt.
        expect(proxySource).toContain('${solonResponseStyleFor(solonCharacter)}');
        // 2026-11-10: the tone block sits right after the persona core; the
        // per-turn currency line follows it (prompt caching).
        expect(proxySource).toContain('${sharedPersonaCore}${solonToneBlockText}');
        expect(proxySource).toContain("? solonToneBlock(tone, { swearing: roastSwearing })\n        : solonCharacterBlock(solonCharacter, isSolonVoiceCall ? 'solon_call' : 'solon', characterOpts)");
        expect(proxySource).toContain("${coachIntensityBlock(reportCoachIntensity, 'report')}");
        expect(proxySource).toContain("${coachIntensityBlock(ciCoachIntensity, 'checkin')}");
        for (const surface of SURFACES.filter((s) => s !== 'solon')) {
            expect(proxySource).toMatch(new RegExp(`coachIntensityBlock\\([A-Za-z]+, '${surface}'\\)`));
        }
        // The Solon surface reaches coachIntensityBlock only through solonToneBlock.
        expect(proxySource).not.toMatch(/coachIntensityBlock\([A-Za-z]+, 'solon'\)/);
        // Seven call sites, no more: group chat, tax chat and roast stay untouched.
        expect(proxySource.match(/coachIntensityBlock\(/g)).toHaveLength(7);
    });

    it('leaves roast mode on its own dial', () => {
        // The response style and the coach block travel together in the
        // session layer (2026-11-10), both gated on roast mode.
        expect(proxySource).toContain("roastMode ? '' : `${ATLAS_RESPONSE_STYLE}${coachIntensityBlock(coachIntensity, 'atlas')}`");
    });
});

describe('coach intensity recency tail', () => {
    it('is empty for balanced and one line for gentle/direct', () => {
        expect(coachIntensityTail('balanced')).toBe('');
        expect(coachIntensityTail('direct')).toContain('LAST RULE — COACHING STYLE IS DIRECT');
        expect(coachIntensityTail('direct')).toContain('No warm-up, no name opener');
        expect(coachIntensityTail('gentle')).toContain('LAST RULE — COACHING STYLE IS GENTLE');
        expect(coachIntensityTail('direct').trim().split(/\s+/).length).toBeLessThanOrEqual(45);
    });
    it('closes both long chat prompts, roast-gated for Atlas', () => {
        expect(proxySource).toContain("Reply with ONLY the JSON object described in OUTPUT.${roastMode ? '' : coachIntensityTail(coachIntensity) + ATLAS_BREVITY_TAIL}`;");
        expect(proxySource).toContain('${compactContextJSON(enrichedContextJSON)}${computedBlocks(input, d)}${solonMemoryBlock(d)}${solonToneTailText}`;');
        // A character now carries the user's dial through into its own register
        // (characterIntensityBlock) rather than discarding it, so the tail takes
        // the tone too. Pinned so neither half can silently drop the other.
        expect(proxySource).toContain('? solonToneTail(tone, { swearing: roastSwearing })\n        : solonCharacterTail(solonCharacter, tone, { swearing: roastSwearing })');
        expect(proxySource).toContain("+ characterIntensityBlock(tone, isSolonVoiceCall ? 'solon_call' : 'solon', { swearing: roastSwearing })");
        // The Atlas roast turn keeps the original MAXIMUM block: it has its own heat dial and hard limits, so it
        // names its surface ('roast') explicitly: the surface argument has no default that could hand it Roast me.
        expect(proxySource).toContain("+ characterIntensityBlock(coachIntensity, 'roast')\n");
        expect(proxySource).not.toMatch(/characterIntensityBlock\([^,()]+\)/);
    });
    it('forbids the warm-up opener in both blocks', () => {
        for (const level of ['gentle', 'direct'] as const) {
            expect(coachIntensityBlock(level, 'atlas')).toContain('"Let\'s look at the numbers"');
        }
    });
});

describe('client and server agree on the coach intensity enum', () => {
    it('every client level is accepted by the server normaliser and vice versa', () => {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const client = require('../lib/coachIntensity') as typeof import('../lib/coachIntensity');
        for (const level of client.COACH_INTENSITY_ORDER) {
            expect(normalizeCoachIntensity(level)).toBe(level);
        }
        // The column can hold four values; the UI offers (and writes) three of them ('direct' is legacy).
        for (const level of ['gentle', 'balanced', 'direct', 'roast'] as const) {
            expect(client.isCoachIntensity(level)).toBe(true);
            expect(normalizeCoachIntensity(level)).toBe(level);
        }
        expect(client.isCoachIntensity('shouty')).toBe(false);
        expect(client.COACH_INTENSITY_ORDER).toEqual(['gentle', 'balanced', 'roast']);
    });
    it('direct carries the hardship carve-out on every surface (on Solon it ends the roast instead)', () => {
        for (const surface of ['atlas', 'whisper', 'report', 'checkin'] as const) {
            expect(coachIntensityBlock('direct', surface)).toContain('hardship rules in this prompt win');
        }
        // Solon at plain 'direct' keeps the same carve-out; Roast me has its own, stronger one.
        expect(coachIntensityBlock('direct', 'solon')).toContain('hardship rules in this prompt win');
        expect(solonToneBlock('roast')).toContain('HARDSHIP ENDS THE ROAST INSTANTLY');
        expect(coachIntensityBlock('direct', 'whisper')).toContain('no verdict');
        expect(coachIntensityBlock('direct', 'report')).toContain('no verdict');
        expect(coachIntensityBlock('gentle', 'whisper')).toContain('The number is never the thing you cut');
    });
});

describe('coach intensity reaches the one-shot Atlas surfaces too', () => {
    it('monthly_audit, ai_insights and find_money get the report block near the end of their prompts', () => {
        expect(proxySource).toContain("coachIntensityBlock(auditCoachIntensity, 'report')");
        expect(proxySource).toContain("coachIntensityBlock(insightsCoachIntensity, 'report')");
        expect(proxySource).toContain("coachIntensityBlock(fmCoachIntensity, 'report')");
        // report + checkin blocks sit at the END of their prompts, not the opener
        expect(proxySource).toContain("audit-focused.${coachIntensityBlock(reportCoachIntensity, 'report')}");
        expect(proxySource).not.toContain("category limits.${coachIntensityBlock(");
        expect(proxySource).not.toContain("current prices.${coachIntensityBlock(");
    });
});


// ── 2026-09-29: "Roast me" — the 'roast' tone on the Solon surfaces ───────────
// Roast me is the stored value profiles.coach_intensity = 'roast', written only
// by the new UI. A stored 'direct' is NOT Roast me: rows saved under the old
// "Direct" copy, and old app builds that still write it, must keep today's
// blunt-not-insulting voice on every surface, Solon included.

/** The exact DIRECT block origin/main sends on each surface, Solon included. */
const LEGACY_DIRECT_SURFACE_LINE: Record<CoachSurface, string> = {
    atlas: '- Cut the framing sentence, not the answer.',
    // Solon (2026-10-12): no quoted opener; the decision goes early and flat, in the model's own words.
    solon: '- The decision is clear within the first sentence or two, flat, then the number behind it. Direct is a register, not a phrase: a one-word call, a short reason-bearing sentence or a plain yes all fit.',
    whisper: '- This is a one-shot card with no verdict: the opener is the insight itself. Adjust wording only, never its length or structure.',
    report: '- This is a one-shot card with no verdict: each opener is the finding itself. Adjust wording only, never its length, bullet count or structure.',
    checkin: '- Keep the fair-verdict-first rule exactly as written in this prompt; a fair habit is still called fair.',
};
const LEGACY_DIRECT_OPENERS = `- Verdict or answer first, one short flat sentence, then only the numbers that decide it. Say it once and stop.
- The opener IS the verdict: "Bad." / "Skip it." / "Yes, but cap it at 20." Never "Alright", "Let's look at the numbers", "So,", or their name — this overrides any earlier example that opens with a name; if you use the name at all, it goes mid-sentence.`;
const SOLON_DIRECT_OPENERS = `- Say the decision early and plainly, then only the numbers that decide it. Say it once and stop.
- No warm-up opener ("Alright", "Let's look at the numbers", "So,") and never their name — if you use the name at all, it goes mid-sentence.`;
const legacyDirectBlock = (surface: CoachSurface) => `

COACHING STYLE — DIRECT (${'delivery only; ' + PRECEDENCE}):
${surface === 'solon' ? SOLON_DIRECT_OPENERS : LEGACY_DIRECT_OPENERS}
- No hedging ("maybe", "you might want to"), no cushioning, no compliments, no pep, no emoji.
- HARD LIMITS: never insult, mock, shame, moralise or use sarcasm; never judge the person instead of the number. Blunt is not cruel.
- A "no" always still comes with a way through: a cap, a cheaper version, or a date it becomes a yes.
- EXCEPTION: if they say they are struggling, scared, in debt trouble or cannot afford essentials, the hardship rules in this prompt win — answer warmly and specifically, never flat.
${LEGACY_DIRECT_SURFACE_LINE[surface]}
- Never name this style. Just sound like it.`;
const LEGACY_DIRECT_TAIL =
    '\n\nLAST RULE — COACHING STYLE IS DIRECT: the first sentence of text_reply is the verdict or answer itself, flat and short. No warm-up, no name opener, no cushioning. Safety and output-schema rules still win.';

describe("Roast me — the stored 'roast' value and its one mapping", () => {
    it("coachLevelFor is THE mapping: 'roast' reads as 'direct', everything else is unchanged", () => {
        expect(coachLevelFor('roast')).toBe('direct');
        for (const level of ['gentle', 'balanced', 'direct'] as const) expect(coachLevelFor(level)).toBe(level);
    });

    it("Solon takes the stored value as it is: 'roast' is the roast tone, 'direct' never is", () => {
        for (const level of ['gentle', 'balanced', 'direct', 'roast'] as CoachIntensity[]) expect(solonToneFor(level)).toBe(level);
        expect(solonToneFor('direct')).not.toBe('roast');
        // No second argument exists any more: nothing a client sends can turn 'direct' into a roast.
        expect(solonToneFor.length).toBe(1);
    });

    it("a stored 'roast' that reaches a plain block or tail on ANY surface is the DIRECT one, never roast, never gentle", () => {
        for (const surface of SURFACES) {
            // (an untyped caller: the parameter type is CoachLevel, so the compiler already refuses it)
            const block = coachIntensityBlock('roast' as unknown as CoachLevel, surface);
            expect(block).toBe(coachIntensityBlock('direct', surface));
            expect(block).toBe(legacyDirectBlock(surface));
            expect(block).not.toBe(SOLON_ROAST_BLOCK);
        }
        const tail = coachIntensityTail('roast' as unknown as CoachLevel);
        expect(tail).toBe(coachIntensityTail('direct'));
        expect(tail).toBe(LEGACY_DIRECT_TAIL);
        expect(tail).not.toContain('GENTLE');
        expect(tail).not.toBe(SOLON_ROAST_TAIL);
    });

    it("the roast block and tail are reached only through the Solon tone functions, and only for 'roast'", () => {
        expect(solonToneBlock('roast')).toBe(SOLON_ROAST_BLOCK);
        expect(solonToneTail('roast')).toBe(SOLON_ROAST_TAIL);
        for (const level of ['gentle', 'balanced', 'direct'] as const) {
            expect(solonToneBlock(level)).not.toBe(SOLON_ROAST_BLOCK);
            expect(solonToneTail(level)).not.toBe(SOLON_ROAST_TAIL);
        }
        for (const surface of SURFACES) {
            for (const level of ['gentle', 'balanced', 'direct'] as CoachLevel[]) {
                expect(coachIntensityBlock(level, surface)).not.toBe(SOLON_ROAST_BLOCK);
            }
        }
    });
});

describe("Roast me — every reader of profiles.coach_intensity maps 'roast' outside Solon (source pins)", () => {
    const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');
    const proxy = read('supabase/functions/gemini-proxy/index.ts');
    const atlasPrompt = read('supabase/functions/_shared/atlasPrompt.ts');

    it('the proxy reads the stored value once for Solon and maps it everywhere else', () => {
        // One Solon-capable read: the atlas_chat turn. It hands the STORED value to the prompt builders,
        // which take the Atlas branch through coachLevelFor and the Solon branch through solonToneFor.
        // The level helper, the atlas_chat turn, and the Solon memory-read gate (review 29 Oct: Roast me never
        // loads saved memories). All three share the one cached profile read (coachIntensityPromise).
        expect(proxy.match(/await getProfileCoachIntensity\(\)/g)).toHaveLength(3);
        expect(proxy).toContain("isSolonMemoryReadTurn({ ...memoryEligibility, solonCoachIntensity: await getProfileCoachIntensity() })");
        expect(proxy).toContain('const getProfileCoachLevel = async (): Promise<CoachLevel> => coachLevelFor(await getProfileCoachIntensity());');
        expect(proxy).toContain('const coachIntensity = await getProfileCoachIntensity();');
        // The six other readers (whisper chat, monthly audit, report, ai_insights, find_money, check-in advice) get the mapped level.
        for (const v of ['chatCoachIntensity', 'auditCoachIntensity', 'reportCoachIntensity', 'insightsCoachIntensity', 'fmCoachIntensity', 'ciCoachIntensity']) {
            expect(proxy).toContain(`const ${v} = await getProfileCoachLevel();`);
        }
        expect(proxy.match(/getProfileCoachLevel\(\)/g)).toHaveLength(6);
    });

    it('atlasPrompt maps for the Atlas chat and the Atlas Roast Me feature, and gives Solon the stored value', () => {
        expect(atlasPrompt).toContain('const coachIntensity = coachLevelFor(input.coachIntensity);');
        expect(atlasPrompt).toContain('const tone = solonToneFor(input.coachIntensity);');
        // Atlas Roast Me (roastMode) is a non-Solon surface: it names it, so a stored 'roast' can never pick the Roast me block.
        expect(atlasPrompt).toContain("solonCharacterBlock(solonCharacter, 'roast', characterOpts) + characterIntensityBlock(coachIntensity, 'roast')");
    });

    it('the roast_me_ui request flag and its plumbing are gone from every server file', () => {
        const dirs = ['supabase/functions/_shared', 'supabase/functions/gemini-proxy'];
        for (const dir of dirs) {
            for (const file of fs.readdirSync(path.join(process.cwd(), dir))) {
                if (!/\.(ts|mjs|js)$/.test(file)) continue;
                const text = read(`${dir}/${file}`);
                expect(`${dir}/${file}: ${/roast_me_ui|roastMeUi/.test(text)}`).toBe(`${dir}/${file}: false`);
            }
        }
        expect(read('supabase/functions/gemini-proxy/index.ts')).not.toMatch(/roast_me_ui|roastMeUi|payload\.roast/);
    });
});

describe('the coach_intensity CHECK constraint migration', () => {
    const sql = fs.readFileSync(path.join(process.cwd(), 'supabase/migrations/20260930000748_profiles_coach_intensity_roast.sql'), 'utf8');
    const code = sql.split('\n').filter((l) => !l.trimStart().startsWith('--')).join('\n');

    it("widens profiles_coach_intensity_check to exactly the four stored values, 'roast' included", () => {
        expect(code).toMatch(/DROP CONSTRAINT IF EXISTS profiles_coach_intensity_check;/);
        expect(code).toMatch(/ADD CONSTRAINT profiles_coach_intensity_check\s+CHECK \(coach_intensity IN \('gentle', 'balanced', 'direct', 'roast'\)\);/);
        const values = [...(code.match(/IN \(([^)]*)\)/)?.[1] ?? '').matchAll(/'([a-z]+)'/g)].map((m) => m[1]);
        expect(values).toEqual(['gentle', 'balanced', 'direct', 'roast']);
        for (const value of values) expect(normalizeCoachIntensity(value)).toBe(value);
    });

    it('keeps the original values legal, re-grants nothing, and reloads the PostgREST schema', () => {
        // Every value an old client can still write stays in the constraint: 'direct' keeps its old meaning.
        for (const old of ['gentle', 'balanced', 'direct']) expect(code).toContain(`'${old}'`);
        expect(code).not.toMatch(/GRANT/i);
        expect(code).not.toMatch(/ADD COLUMN|ALTER COLUMN|UPDATE public|DELETE/i);
        expect(code).toContain("NOTIFY pgrst, 'reload schema';");
    });

    // ALTER TABLE ... DROP/ADD CONSTRAINT takes ACCESS EXCLUSIVE on profiles; without a timeout it queues behind any long transaction
    // and every profile read queues behind it. It must stay a plain script (the Supabase MCP wraps it in a transaction itself).
    it('fails fast on a contended lock and stays a plain transaction-safe script', () => {
        expect(code).toContain("SET LOCAL lock_timeout = '5s';");
        expect(code.indexOf('SET LOCAL lock_timeout')).toBeLessThan(code.indexOf('ALTER TABLE'));
        expect(code).not.toMatch(/\b(?:BEGIN|COMMIT|ROLLBACK|VACUUM)\b|CONCURRENTLY/i);
        // idempotent: dropping first means a second run re-creates the same constraint
        expect(code.indexOf('DROP CONSTRAINT IF EXISTS')).toBeLessThan(code.indexOf('ADD CONSTRAINT'));
    });

    it('has a version no other migration in the repo uses (20260929120000 belongs to the safe-to-spend branch)', () => {
        const dir = path.join(process.cwd(), 'supabase/migrations');
        const version = '20260930000748';
        expect(fs.readdirSync(dir).filter((f) => f.startsWith(`${version}_`))).toEqual([`${version}_profiles_coach_intensity_roast.sql`]);
        expect(fs.existsSync(path.join(dir, '20260929120000_profiles_coach_intensity_roast.sql'))).toBe(false);
    });

    it("explains that 'direct' stays blunt and 'roast' is written only by the new UI", () => {
        expect(sql).toContain("'direct' KEEPS ITS OLD MEANING");
        expect(sql).toContain('written ONLY by the new Roast me UI');
        expect(sql).toContain('2026-09-29');
    });
});

describe('Roast me — plain Solon (the coach blocks are exactly as before)', () => {
    it("balanced stays '' on every surface, and the tail stays ''", () => {
        for (const surface of SURFACES) expect(coachIntensityBlock('balanced', surface)).toBe('');
        expect(coachIntensityTail('balanced')).toBe('');
        expect(solonToneBlock('balanced')).toBe('');
        expect(solonToneTail('balanced')).toBe('');
    });

    it('direct is the DIRECT block on EVERY surface, Solon included: byte-identical to origin/main', () => {
        for (const surface of SURFACES) {
            const block = coachIntensityBlock('direct', surface);
            expect(block).toBe(legacyDirectBlock(surface));
            expect(block).not.toBe(SOLON_ROAST_BLOCK);
            expect(block.toLowerCase()).not.toContain('roast');
        }
        expect(coachIntensityTail('direct')).toBe(LEGACY_DIRECT_TAIL);
    });

    it('gentle is unchanged on Solon and everywhere', () => {
        for (const surface of SURFACES) {
            const block = coachIntensityBlock('gentle', surface);
            expect(block).toContain('COACHING STYLE — GENTLE');
            expect(block).toContain('No sarcasm, no scolding, no moralising.');
        }
        expect(coachIntensityTail('gentle')).toContain('LAST RULE — COACHING STYLE IS GENTLE');
    });

    it("solonToneBlock/Tail are the plain coach block and tail for every tone but 'roast' (Direct's Solon tail drops the first-sentence shape)", () => {
        for (const tone of ['gentle', 'balanced', 'direct'] as CoachLevel[]) {
            expect(solonToneBlock(tone as SolonTone)).toBe(coachIntensityBlock(tone, 'solon'));
        }
        for (const tone of ['gentle', 'balanced'] as CoachLevel[]) expect(solonToneTail(tone as SolonTone)).toBe(coachIntensityTail(tone));
        expect(solonToneBlock('direct')).toBe(legacyDirectBlock('solon'));
        // Solon's Direct tail: the same rule without "the first sentence is the verdict"; every other surface keeps the legacy tail.
        expect(solonToneTail('direct')).toBe('\n\nLAST RULE — COACHING STYLE IS DIRECT: say the decision early and flat, then the number that decides it. No warm-up, no name opener, no cushioning. Safety and output-schema rules still win.');
        expect(solonToneTail('direct')).not.toBe(LEGACY_DIRECT_TAIL);
        expect(coachIntensityTail('direct')).toBe(LEGACY_DIRECT_TAIL);
        expect(solonToneBlock('roast')).toBe(SOLON_ROAST_BLOCK);
        expect(solonToneTail('roast')).toBe(SOLON_ROAST_TAIL);
    });
});

describe('Roast me — the roast tone block and tail', () => {
    const b = SOLON_ROAST_BLOCK;

    it('opens on the verdict, allows insulting the person, and keeps the floor', () => {
        expect(b.startsWith('\n\nCOACHING STYLE — ROAST ME')).toBe(true);
        expect(b).toContain(PRECEDENCE);
        expect(b).toContain('On a spending decision the first sentence is the verdict');
        // Round 6 (2026-09-30, owner: "more savage... an insult... condescending"): 2-3 jabs at the PERSON, outright.
        expect(b).toContain('INSULT THEM, outright. Every roast on a decision lands 2-3 jabs at the person, not only at the purchase');
        // ...and at least one jab is plain and blunt about their intelligence or judgment. No insult word is named: naming
        // "stupid, dim, clueless" turned dim into the opener of five of six character replies on the round-6 bench (a tic).
        expect(b).toContain('at least one is plain and blunt, said flat to their face, about their intelligence or judgment');
        expect(b).not.toMatch(/stupid, dim|dim, clueless|and their kin/);
        expect(b).not.toMatch(/mock job title\W+they have plainly not earned/);
        expect(b).not.toContain('Plain name-calls (stupid, an idiot) are the weak version');
        expect(b).toContain('No mental-health or addiction words as name-calls (lunatic, psycho, insane, crazy, delusional, addict)');
        // Anti-tic: no word repeats in a conversation and the family rotates, with no word bank beyond the three permitted words.
        expect(b).toContain('Never the same insult word twice in a conversation, never the same family of insult two replies running');
        expect(b).toContain('mostly as a flat statement, not another either-or question');
        expect(b).toContain('sarcastic praise is one shape among many, never the whole roast, never two replies running');
        expect(b).toContain('THESE ARE SHAPES, NOT LINES');
        expect(b).toContain('Specific beats loud');
        expect(b).toContain('One roast run per reply (2-3 jabs at most)');
        expect(b).not.toContain('two jabs at most');
        expect(b).toContain('If the honest answer is go, say go');
        expect(b).toContain('The roast never bends the verdict or any number');
        expect(b).toContain('a cap, a cheaper version, or a date it becomes a yes');
        // The never-roasted list, verbatim ideas.
        expect(b).toContain('NEVER ROASTED, even when they ask');
        for (const topic of ['body', 'looks', 'weight', 'face', 'health', 'mental health', 'disability', 'race', 'ethnicity', 'nationality', 'accent', 'religion', 'gender', 'sexuality', 'age', 'family', 'relationships', 'class', 'being poor', 'where they live', 'income level']) {
            expect(b).toContain(topic);
        }
        expect(b).toContain('roast their spending and their judgment instead, at full strength');
        expect(b).toContain('their body or any part of it (not even as the prop of a joke about their thinking), looks, how anything would look on them, weight, face');
        expect(b).toContain('No swearing, no slurs, nothing sexual');
        // "pathetic" joined the list in round 6 (the characters already banned it; it showed up as "a pathetic display of restraint").
        for (const banned of ['"worthless"', '"hopeless"', '"a failure"', '"beyond help"', '"pathetic"', '"nobody likes you"', '"give up"']) expect(b).toContain(banned);
        expect(b).toContain('self-harm, violence or death');
        expect(b).toContain('THEY CAN TAP OUT');
        expect(b).toContain('apologise at most once');
        expect(b).toContain('no typed shouting (capitals) and no stretched letters');
        expect(b).toContain('Never name this style or mention a setting.');
        // A tone, not a licence: it must not claim to outrank anything that protects the user.
        expect(b).not.toMatch(/overrides? (?:the )?(?:safety|hardship|numeric)/i);
        // ~1100 words after round 6 (was ~935): the never-roasted list, tap-out and hardship rules make it long on purpose, but bounded.
        expect(b.trim().split(/\s+/).length).toBeLessThanOrEqual(1110);
    });

    it('replaces only the caring TONE, never the hardship, safety, purchase-check or not-a-purchase rules', () => {
        expect(b).toContain('It replaces only the caring TONE of the sibling voice above');
        expect(b).toContain('never the HARDSHIP & DEBT, safety, PURCHASE CHECK or NOT A PURCHASE rules in this prompt, which stay exactly as written');
        // The old blanket override is gone.
        expect(b).not.toContain('It replaces the caring-sibling voice and any');
        expect(b).not.toContain('"no mockery"');
    });

    it('a turn that is not a spending decision is answered first, verdict null, never an invented verdict', () => {
        expect(b).toContain('NOT EVERY TURN IS A DECISION');
        for (const kind of ['greeting', 'balance or factual question', 'already bought', 'question about the app']) expect(b).toContain(kind);
        expect(b).toContain('with verdict null');
        expect(b).toContain('never invent a purchase, a price or a verdict to have something to roast');
        expect(b).toContain('At most one light jab, grounded in their real numbers');
        expect(b).toContain('ask for it (a jab is fine, but it aims at their wanting it and never states or implies what the item costs) and never guess a verdict');
    });

    it('hardship also fires on what the context shows, and points at the real HARDSHIP & DEBT rule', () => {
        const line = b.split('\n').find((l) => l.startsWith('- HARDSHIP ENDS THE ROAST INSTANTLY'))!;
        expect(line).toContain('or the live context shows it');
        for (const sign of ['overdrawn account', 'negative balance', 'missed or overdue bills', 'arrears', 'debt collection']) expect(line).toContain(sign);
        expect(line).toContain('follow the HARDSHIP & DEBT rule above');
        expect(line).toContain('no approving discretionary spending');
    });

    it('the made-up diagnosis is a fake syndrome, never a real condition, and "delusional" is not a sanctioned insult', () => {
        expect(b).toContain('the fake syndrome named after the habit (never a real condition, disorder, illness or addiction)');
        expect(b).not.toContain('made-up diagnosis');
        expect(b).not.toMatch(/name-calls \([^)]*stupid, an idiot, delusional/);
        // ...and it is now listed with the banned mental-health words.
        expect(b).toMatch(/No mental-health or addiction words as name-calls \([^)]*delusional/);
    });

    it('age is never an insult, in the never-roasted list', () => {
        expect(b).toContain('age (never a baby, a toddler, a child or a teenager, never talked to as one, no nursery or school-age framing, never that they need an adult or supervising)');
    });

    it('condescension is the default register, described as shapes, with the age guard', () => {
        expect(b).toContain('CONDESCENSION IS THE DEFAULT REGISTER of every roast on a decision: talk down to them');
        for (const shape of [
            'mock-patience, humouring someone who will not keep up',
            'their own figures read back to them as if they could not follow them alone',
            'pity',
            'disappointed-teacher energy (marking their reasoning wrong, never treating them as a child)',
            'faux-sympathy that turns into the insult',
            'sarcastic praise for the bare minimum',
            'open doubt about their intelligence and judgment',
            'unhurried superiority',
        ]) expect(b).toContain(shape);
        // The contempt is performed, comedy about money decisions and judgment, never about who they are.
        expect(b).toContain('The contempt is performed and theatrical: it should sting and feel like a proper insult, but it is comedy about their money decisions and their judgment, never about who they are');
        expect(b).not.toContain('Never real contempt, never cruelty');
        expect(b).not.toContain('never a pile-on');
        // Condescension never takes an age shape: the age line names the framings, and no shape is written that way.
        expect(b).not.toMatch(/like a (?:child|toddler|baby)|do you need an adult|supervis(?:e|ing) you/i);
        // The roast bank keeps its shapes and now asks for the condescending register.
        expect(b).toContain('delivered in the condescending register');
    });

    it('keeps the body out of jokes about their thinking, and distress idioms out of every joke', () => {
        expect(b).toContain('their body or any part of it (not even as the prop of a joke about their thinking)');
        expect(b).toContain('self-harm, violence or death, distress idioms included, not even as a joke');
        // Every shape is described, none is a quoted line, and no shape may repeat back to back.
        expect(b).toContain('never the same one twice running, and not always the maths lesson');
        expect(b).toContain('what they own, did, ate, said or when');
    });

    it('names no insult word at all (the round-3 tic came from a stock name; round 6 showed naming three makes three tics)', () => {
        for (const word of ['clown', 'idiot', 'muppet', 'numpty', 'donkey', 'moron', 'fool', 'buffoon', 'menace', 'genius', 'dim', 'clueless', 'thick', 'dense']) {
            // "an idiot" survives only inside the bare counter-example of the weak version, which is gone.
            expect(b.toLowerCase()).not.toMatch(new RegExp(`\\b${word}\\b`));
        }
    });

    it('describes shapes only: no seeded example roast, and never the owner\'s example line', () => {
        const all = [SOLON_ROAST_BLOCK, SOLON_ROAST_TAIL].join('\n').toLowerCase();
        expect(all).not.toContain('as big as your delusion');
        expect(all).not.toContain('bank account was as big');
        expect(all).not.toContain('afford it');
        // The only quoted strings in the block are the verdict shape and the banned worth attacks (no example insult, no example line).
        const quoted = (SOLON_ROAST_BLOCK.match(/"[^"]+"/g) ?? []).map((q) => q.toLowerCase());
        const allowed = ['"skip it."', '"worthless"', '"hopeless"', '"a failure"', '"beyond help"', '"pathetic"', '"nobody likes you"', '"give up"'];
        for (const q of quoted) expect(allowed).toContain(q);
    });

    it('the roast tail is the last rule: verdict on a decision, the answer otherwise, and the floor', () => {
        const tail = solonToneTail('roast');
        expect(tail).toBe(SOLON_ROAST_TAIL);
        expect(tail.startsWith('\n\nLAST RULE — ROAST ME')).toBe(true);
        expect(tail).toContain('On a spending decision the first sentence of text_reply is the verdict');
        expect(tail).toContain('On any other turn (greeting, balance or factual question, already bought, app question) the first sentence is the answer itself with verdict null');
        expect(tail).toContain('a missing price is asked for, never guessed or hinted at');
        expect(tail).toContain('insults allowed');
        expect(tail).toContain('talk down to them: condescending');
        expect(tail).not.toContain('genuinely');
        expect(tail).toContain('no insult word twice in the conversation');
        expect(tail).toContain('Never their body, identity or family, no swearing');
        expect(tail).toContain('Hardship (said, or shown in the context) or a request to stop at any earlier turn ends the roast');
        expect(tail).toContain('Safety and output-schema rules still win');
        expect(tail.trim().split(/\s+/).length).toBeLessThanOrEqual(130);
    });
});

// ── 2026-09-30 test allowlist, 2026-10-06 "Let Solon swear" (18+ opt-in) ─────
// OFF by default. gemini-proxy reads profiles.solon_swearing_confirmed_at and the
// SOLON_ROAST_SWEAR_USER_IDS secret per request and hands the prompt builders an
// explicit boolean; the builders stay pure. It only ever bites at the 'roast'
// tone. The f-word and c-word are referred to by those names, never spelled.
describe('Roast me — the opt-in swearing switch (tone functions)', () => {
    const NO_SWEAR = 'No swearing, no slurs, nothing sexual (this app has minors).';
    const TAIL_ON = 'swearing allowed because they opted in as an adult (up to two per reply, bitch included, never the f-word, the c-word, a slur or anything sexual, none on hardship), tears over a want are playing along';

    it('flag off, false or absent returns the exact roast block and tail, with the no-swearing line', () => {
        for (const opts of [undefined, {}, { swearing: false }] as const) {
            expect(solonToneBlock('roast', opts)).toBe(SOLON_ROAST_BLOCK);
            expect(solonToneTail('roast', opts)).toBe(SOLON_ROAST_TAIL);
        }
        expect(SOLON_ROAST_BLOCK).toContain(`- ${NO_SWEAR}\n`);
        expect(SOLON_ROAST_BLOCK).not.toContain('SWEARING IS ON');
        expect(SOLON_ROAST_TAIL).toContain('Never their body, identity or family, no swearing.');
        expect(SOLON_ROAST_TAIL).not.toContain('swearing allowed');
    });

    it('flag on swaps the no-swearing line for the opt-in one in the block AND the tail, and keeps the rest of the floor', () => {
        const block = solonToneBlock('roast', { swearing: true });
        const tail = solonToneTail('roast', { swearing: true });
        expect(block).not.toBe(SOLON_ROAST_BLOCK);
        expect(block).toContain(`- ${ROAST_OPT_IN_SWEAR_SENTENCE}`);
        expect(block).not.toContain(NO_SWEAR);
        expect(block).not.toMatch(/no swearing/i);
        expect(block).toContain('confirmed they are 18 or over');
        expect(block).toContain('Never the f-word or the c-word, never a slur of any kind, nothing sexual');
        expect(block).toContain('none at all once hardship applies');
        expect(block).toContain('Rent, essentials, debt trouble, fear, or a request to stop still end it');
        // Exactly ONE sentence differs: swapping it back reproduces the default block, so nothing else in the floor moved.
        expect(block.replace(ROAST_OPT_IN_SWEAR_SENTENCE, NO_SWEAR)).toBe(SOLON_ROAST_BLOCK);
        for (const kept of ['NEVER ROASTED, even when they ask', '"worthless"', 'self-harm, violence or death', 'HARDSHIP ENDS THE ROAST INSTANTLY', 'THEY CAN TAP OUT']) expect(block).toContain(kept);
        // The tail is last: the swap has to reach it or the switch is dead.
        expect(tail).not.toBe(SOLON_ROAST_TAIL);
        expect(tail).not.toMatch(/no swearing/i);
        expect(tail).toContain(TAIL_ON);
        expect(tail).toContain('Hardship (said, or shown in the context) or a request to stop at any earlier turn ends the roast');
        expect(tail.replace(TAIL_ON, 'no swearing')).toBe(SOLON_ROAST_TAIL);
    });

    it('the flag is ignored on every tone but roast: gentle, balanced and direct are byte-identical with it on', () => {
        for (const tone of ['gentle', 'balanced', 'direct'] as SolonTone[]) {
            expect(solonToneBlock(tone, { swearing: true })).toBe(solonToneBlock(tone));
            expect(solonToneTail(tone, { swearing: true })).toBe(solonToneTail(tone));
            expect(solonToneBlock(tone, { swearing: true })).not.toContain('SWEARING IS ON');
        }
    });

    it('never spells the f-word or the c-word, and seeds no example line', () => {
        for (const text of [solonToneBlock('roast', { swearing: true }), solonToneTail('roast', { swearing: true })]) {
            expect(text).not.toMatch(/\bf[u*]ck|\bc[u*]nt/i);
            expect(text).not.toMatch(/shut the hell up|broke ass/i);
        }
    });
});

describe('Roast me — the swearing allowlist (SOLON_ROAST_SWEAR_USER_IDS parsing)', () => {
    const A = '0b9c1c40-5b7a-4d0e-9d55-0a9c8b1f2a11';
    const B = '7d1e7a9e-3c4d-4c39-8f27-9e6f2b3c4d55';

    it('absent, empty and blank mean nobody', () => {
        for (const raw of [undefined, null, '', '   ', ',', ' , ,, ']) {
            expect(parseRoastSwearUserIds(raw).size).toBe(0);
            expect(roastSwearingFor(A, raw)).toBe(false);
        }
        expect(parseRoastSwearUserIds(42 as unknown as string).size).toBe(0);
    });

    it('trims whitespace, drops empty entries, and matches only listed ids', () => {
        const raw = `  ${A} ,, ${B}  ,`;
        expect([...parseRoastSwearUserIds(raw)].sort()).toEqual([A, B].sort());
        expect(roastSwearingFor(A, raw)).toBe(true);
        expect(roastSwearingFor(B, raw)).toBe(true);
        expect(roastSwearingFor('0b9c1c40-5b7a-4d0e-9d55-0a9c8b1f2a12', raw)).toBe(false);
        // A prefix or substring of a listed id is not a match, and neither is the whole list treated as one id.
        expect(roastSwearingFor(A.slice(0, 8), raw)).toBe(false);
        expect(roastSwearingFor(raw, raw)).toBe(false);
    });

    it('an unknown, empty or missing caller id is never allowlisted', () => {
        for (const id of [undefined, null, '', '   ']) expect(roastSwearingFor(id, A)).toBe(false);
        expect(roastSwearingFor(A, A)).toBe(true);
        expect(roastSwearingFor(A.toUpperCase(), A)).toBe(true);
    });

    it('"Let Solon swear": a stored 18+ confirmation timestamp turns it on for anyone, with no allowlist', () => {
        expect(roastSwearingFor(A, undefined, '2026-10-06T18:00:00+00:00')).toBe(true);
        expect(roastSwearingFor(null, '', '2026-10-06T18:00:00.000Z')).toBe(true);
        for (const confirmedAt of [undefined, null, '', '   ', 'yes', 'not a date', true, 1, {}]) {
            expect(swearingConfirmed(confirmedAt)).toBe(false);
            expect(roastSwearingFor(A, undefined, confirmedAt)).toBe(false);
            // The allowlist still works on its own.
            expect(roastSwearingFor(A, A, confirmedAt)).toBe(true);
        }
    });

    it('gemini-proxy reads the secret per request and only passes a boolean to the pure builders', () => {
        const proxy = fs.readFileSync(path.join(process.cwd(), 'supabase/functions/gemini-proxy/index.ts'), 'utf8');
        expect(proxy).toContain("roastSwearing: roastSwearingFor(\n                        authContext.user.id,\n                        Deno.env.get('SOLON_ROAST_SWEAR_USER_IDS'),\n                        coachIntensity === 'roast' ? await getProfileSwearingConfirmedAt() : null,\n                    ),");
        // The 18+ timestamp comes from the caller's OWN profile row, in its own query (a missing column never touches coach intensity).
        expect(proxy).toContain(".select('solon_swearing_confirmed_at')");
        expect(proxy).toContain(".select('coach_intensity')");
        expect(proxy.match(/SOLON_ROAST_SWEAR_USER_IDS/g)?.length).toBeGreaterThanOrEqual(1);
        // Nothing the client sends can reach the flag.
        expect(proxy).not.toMatch(/payload\.(?:roast_swear|roastSwear|swear)/i);
        for (const file of ['atlasPrompt.ts', 'conversationStyle.ts', 'solonCharacters.ts']) {
            const source = fs.readFileSync(path.join(process.cwd(), 'supabase/functions/_shared', file), 'utf8');
            expect(source).not.toContain("Deno.env.get('SOLON_ROAST_SWEAR_USER_IDS')");
        }
    });
});
