import fs from 'fs';
import path from 'path';

import {
    AI_WHISPER_RESPONSE_STYLE,
    ATLAS_RESPONSE_STYLE,
    GROUP_CHAT_RESPONSE_STYLE,
    SOLON_RESPONSE_STYLE,
    TAX_RESPONSE_STYLE,
} from '../supabase/functions/_shared/conversationStyle';

const proxySource = fs.readFileSync(
    path.join(process.cwd(), 'supabase/functions/gemini-proxy/index.ts'),
    'utf8',
);
const assistantSource = fs.readFileSync(
    path.join(process.cwd(), 'app/assistant/[id].tsx'),
    'utf8',
);
// The AI Whisper prompts moved out of the component into lib/aiWhisperPrompt.ts.
const whisperSource = fs.readFileSync(
    path.join(process.cwd(), 'lib/aiWhisperPrompt.ts'),
    'utf8',
);
const regionTaxChatSource = fs.readFileSync(
    path.join(process.cwd(), 'app/region-tax-chat.tsx'),
    'utf8',
);

describe('conversational AI response style', () => {
    it('gives normal Atlas chat an answer-first, adaptive brevity contract', () => {
        expect(ATLAS_RESPONSE_STYLE).toContain('Answer first');
        expect(ATLAS_RESPONSE_STYLE).toContain('exactly one natural sentence');
        expect(ATLAS_RESPONSE_STYLE).toContain('1-3 short sentences');
        expect(ATLAS_RESPONSE_STYLE).toContain('70 words or fewer');
        expect(ATLAS_RESPONSE_STYLE).toContain('Explicit request for a deep analysis');
        expect(ATLAS_RESPONSE_STYLE).toContain('130 words or fewer');
        expect(ATLAS_RESPONSE_STYLE).toContain('Ask at most one short question');
        expect(ATLAS_RESPONSE_STYLE).toContain('Never add a follow-up question merely to keep the conversation alive');
        expect(ATLAS_RESPONSE_STYLE).toContain("Match the current message's energy and brevity");
    });

    it('keeps the friend tone concrete instead of performative', () => {
        expect(ATLAS_RESPONSE_STYLE).toContain('sharp, caring friend');
        expect(ATLAS_RESPONSE_STYLE).toContain('never force slang, pet names, or fake banter');
        expect(ATLAS_RESPONSE_STYLE).toContain('Do not warm up, restate their question');
        expect(ATLAS_RESPONSE_STYLE).toContain('Avoid stock AI openings');
        expect(ATLAS_RESPONSE_STYLE).toContain('Great question');
        expect(ATLAS_RESPONSE_STYLE).toContain('Do not tack on generic offers');
    });

    it('makes Solon shorter without weakening verdict quality or safety exceptions', () => {
        expect(SOLON_RESPONSE_STYLE).toContain('lead with the verdict');
        expect(SOLON_RESPONSE_STYLE).toContain('one or two numbers');
        expect(SOLON_RESPONSE_STYLE).toContain('2-4 short spoken sentences');
        expect(SOLON_RESPONSE_STYLE).toContain('80 words or fewer');
        expect(SOLON_RESPONSE_STYLE).toContain('Do not force a closing question');
        expect(SOLON_RESPONSE_STYLE).toContain('complex or sensitive money question');
    });

    it('uses compact variants for every other conversational surface', () => {
        expect(AI_WHISPER_RESPONSE_STYLE).toContain('1-2 short sentences');
        expect(AI_WHISPER_RESPONSE_STYLE).toContain('45 words or fewer');
        expect(GROUP_CHAT_RESPONSE_STYLE).toContain('60 words or fewer');
        expect(TAX_RESPONSE_STYLE).toContain('2-3 short sentences');
        expect(TAX_RESPONSE_STYLE).toContain('accuracy, scope, disclaimer, and citation rules still win');
    });

    it('actually injects the shared contracts into production prompts', () => {
        for (const contract of [
            'AI_WHISPER_RESPONSE_STYLE',
            'ATLAS_RESPONSE_STYLE',
            'GROUP_CHAT_RESPONSE_STYLE',
            'SOLON_RESPONSE_STYLE',
            'TAX_RESPONSE_STYLE',
        ]) {
            expect(proxySource).toContain(contract);
        }

        expect(proxySource).toContain("${roastMode ? '' : ATLAS_RESPONSE_STYLE}");
        expect(proxySource).toContain('${SOLON_RESPONSE_STYLE}');
        expect(proxySource).toContain('${TAX_RESPONSE_STYLE}');
    });

    it('removes the old rules that mechanically made replies long', () => {
        expect(proxySource).not.toContain('Aim for 4-7 spoken sentences');
        expect(proxySource).not.toContain('End with a short follow-up question that keeps the conversation alive');
        expect(proxySource).not.toContain('Keep replies concise (3-5 sentences max for advice)');
        expect(proxySource).not.toContain('Keep it under 80 words');
    });

    it('keeps structured and exceptional replies intact', () => {
        expect(proxySource).toContain('150 words TOTAL maximum');
        expect(proxySource).toContain('maxOutputTokens: roastMode ? 8192 : 1024');
        expect(ATLAS_RESPONSE_STYLE).toContain('safety, numeric-integrity, tool, and output-schema rules still win');
        expect(ATLAS_RESPONSE_STYLE).toContain('simulation, cascade, affordability, nearby places, complaint');
    });

    it('opens a new chat with one useful line instead of a financial report', () => {
        const openerBlock = assistantSource.slice(
            assistantSource.indexOf('// One useful line is enough.'),
            assistantSource.indexOf('const openerMsg: Message'),
        );

        expect(openerBlock).toContain("const opener = persona === 'solon'");
        expect(openerBlock).toContain('safe-to-spend today');
        expect(openerBlock).not.toContain('monthlyIncome');
        expect(openerBlock).not.toContain("You're working with {amount}/month.");
        expect(openerBlock).not.toContain("I'm Atlas, your AI financial coach");
    });

    it('keeps read-aloud beside normal replies instead of making every bubble taller', () => {
        const normalReplyBlock = assistantSource.slice(
            assistantSource.indexOf("parsed?.type === 'simulation'"),
            assistantSource.indexOf('Atlas Nearby — renders EXCLUSIVELY'),
        );

        expect(normalReplyBlock).toContain('styles.atlasReplyRow');
        expect(normalReplyBlock).not.toContain('styles.atlasBubbleFooter');
        expect(assistantSource).not.toContain('atlasBubbleFooter:');
    });

    it('keeps first-impression and specialist openers short too', () => {
        expect(whisperSource).toContain('one or two short sentences, 35 words max');
        expect(whisperSource).toContain('A little wit is fine only when it comes naturally');
        expect(whisperSource).not.toContain('End with a motivating emoji');
        expect(whisperSource).not.toContain('exactly ONE witty sentence');

        // app/region-tax-chat.tsx is the single tax chat screen for every region
        // including the UK — the bespoke app/uk-tax-chat.tsx was deleted.
        expect(regionTaxChatSource).toContain("I'll keep it plain and cite the official");
    });

    it('uses calm waiting copy instead of turning every pause into a gimmick', () => {
        expect(assistantSource).toContain('Atlas is checking your numbers…');
        expect(assistantSource).toContain('Solon is weighing it up…');
        expect(assistantSource).not.toContain('discombobulating your data');
        expect(assistantSource).not.toContain('loading the lecture');
        expect(assistantSource).not.toContain('summoning the regret oracle');
    });
});
