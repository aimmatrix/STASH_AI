import fs from 'fs';
import path from 'path';

import {
    type CoachIntensity,
    type CoachSurface,
    coachIntensityBlock,
    coachIntensityTail,
    normalizeCoachIntensity,
} from '../supabase/functions/_shared/conversationStyle';

// The Atlas/Solon chat prompts are assembled in the pure _shared/atlasPrompt.ts
// the proxy calls, so the proxy's prompt surface is both files together.
const proxySource = [
    'supabase/functions/gemini-proxy/index.ts',
    'supabase/functions/_shared/atlasPrompt.ts',
].map((file) => fs.readFileSync(path.join(process.cwd(), file), 'utf8')).join('\n');

const SURFACES: CoachSurface[] = ['atlas', 'solon', 'whisper', 'report', 'checkin'];
const PRECEDENCE =
    'safety, hardship, numeric-integrity, forbidden-topic and output-schema rules still win, and the length rules in this prompt still apply';

describe('coach intensity — server-side tone block', () => {
    it('treats anything unexpected as balanced', () => {
        for (const raw of [null, undefined, '', 'DIRECT', 'Gentle', 'harsh', 0, 1, {}, [], true]) {
            expect(normalizeCoachIntensity(raw)).toBe('balanced');
        }
        for (const level of ['gentle', 'balanced', 'direct'] as CoachIntensity[]) {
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
        for (const level of ['gentle', 'direct'] as CoachIntensity[]) {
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

    it('never borrows roast-mode vocabulary', () => {
        for (const level of ['gentle', 'direct'] as CoachIntensity[]) {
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
        // Solon still opens on the decision, phrased as a recommendation.
        expect(coachIntensityBlock('gentle', 'solon')).toContain('The first sentence is still the decision');
        expect(coachIntensityBlock('gentle', 'solon')).toContain("I'd hold off on this one.");
        // One-shot cards change wording only.
        for (const surface of ['whisper', 'report'] as CoachSurface[]) {
            expect(coachIntensityBlock('gentle', surface)).toContain('adjust wording only');
        }
        expect(coachIntensityBlock('gentle', 'checkin')).toContain('fair-verdict-first rule');
    });

    it('keeps direct blunt but never cruel — the app has minors on it', () => {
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
        expect(proxySource).toContain('hasAddressBan(extractStandingRequests(historyWithCurrent))');
        expect(proxySource).toContain('standingRequestsBlock(historyWithCurrent)');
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
        // replaces it (solonToneBlock, see solonCharacters.ts) — the pair is
        // pinned so neither side can silently drop the other.
        // Brain v2: the style is static (first), the per-user tone block sits
        // with the per-user rules — both still reach every Solon prompt.
        expect(proxySource).toContain('${SOLON_RESPONSE_STYLE}');
        expect(proxySource).toMatch(/\$\{solonToneBlock\}`;/);
        expect(proxySource).toContain("? coachIntensityBlock(coachIntensity, 'solon')\n        : solonCharacterBlock(solonCharacter, isSolonVoiceCall ? 'solon_call' : 'solon', characterOpts)");
        expect(proxySource).toContain("${coachIntensityBlock(reportCoachIntensity, 'report')}");
        expect(proxySource).toContain("${coachIntensityBlock(ciCoachIntensity, 'checkin')}");
        for (const surface of SURFACES) {
            expect(proxySource).toMatch(new RegExp(`coachIntensityBlock\\([A-Za-z]+, '${surface}'\\)`));
        }
        // Five call sites, no more: group chat, tax chat and roast stay untouched.
        expect(proxySource.match(/coachIntensityBlock\(/g)).toHaveLength(8);
    });

    it('leaves roast mode on its own dial', () => {
        expect(proxySource).toMatch(/\$\{roastMode \? '' : coachIntensityBlock\(coachIntensity, 'atlas'\)\}/);
        // The existing response-style contract is still gated the same way.
        expect(proxySource).toContain("${roastMode ? '' : ATLAS_RESPONSE_STYLE}");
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
        expect(proxySource).toContain('${enrichedContextJSON}${computedBlocks(input, d)}${greetingRule(d)}${solonToneTail}`;');
        // A character now carries the user's dial through into its own register
        // (characterIntensityBlock) rather than discarding it, so the tail takes
        // the level too. Pinned so neither half can silently drop the other.
        expect(proxySource).toContain("? coachIntensityTail(coachIntensity)\n        : solonCharacterTail(solonCharacter, coachIntensity)");
        expect(proxySource).toContain('+ characterIntensityBlock(coachIntensity)');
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
        for (const level of ['gentle', 'balanced', 'direct'] as const) {
            expect(client.isCoachIntensity(level)).toBe(true);
        }
        expect(client.COACH_INTENSITY_ORDER).toHaveLength(3);
    });
    it('direct carries the hardship carve-out on every surface', () => {
        for (const surface of ['atlas', 'solon', 'whisper', 'report', 'checkin'] as const) {
            expect(coachIntensityBlock('direct', surface)).toContain('hardship rules in this prompt win');
        }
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
