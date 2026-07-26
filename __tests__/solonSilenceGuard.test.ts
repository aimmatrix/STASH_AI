// Unit tests for the Solon-call silence-hallucination guard and the yes/no
// detection behind the "want cheaper options?" offer (lib/voiceTurnLogic.ts).
//
// Both are pure — no expo-av, no network — so they run in plain node.
//
// The guard exists because Whisper INVENTS stock phrases when handed
// near-silence ("Thank you.", subtitle credits, a bare "You"). isBlankTranscript
// only caught empty/punctuation, so those sailed through to the brain and Solon
// answered a question the user never asked. The tests below pin both halves of
// the contract: reject the hallucinations, but NEVER drop a real utterance.

import {
    isAffirmativeReply,
    isNegativeReply,
    looksLikeSilenceHallucination,
    type SpeechEvidence,
} from '../lib/voiceTurnLogic';

/** A clip that clearly held real, projected speech. */
const STRONG: SpeechEvidence = {
    peakDb: -18,
    floorDb: -48,   // 30 dB SNR
    speechMs: 1400,
    softLatchOnly: false,
};

/** A clip that barely rose above room noise — the hallucination precursor. */
const WEAK: SpeechEvidence = {
    peakDb: -46,
    floorDb: -52,   // 6 dB SNR, under MIN_SPEECH_SNR_DB
    speechMs: 900,
    softLatchOnly: true,
};

describe('looksLikeSilenceHallucination — rejects invented speech', () => {
    it('rejects blank and punctuation-only transcripts', () => {
        expect(looksLikeSilenceHallucination('', STRONG)).toBe(true);
        expect(looksLikeSilenceHallucination('   ', STRONG)).toBe(true);
        expect(looksLikeSilenceHallucination('...', STRONG)).toBe(true);
    });

    it('rejects on a decisive no_speech_prob alone, even with strong audio', () => {
        // Whisper is certain there was no speech; believe it over the metering.
        expect(looksLikeSilenceHallucination('Sounds good to me.', {
            ...STRONG,
            noSpeechProb: 0.94,
        })).toBe(true);
    });

    it('rejects on the canonical no_speech_prob + avg_logprob pairing', () => {
        expect(looksLikeSilenceHallucination('Thanks for watching!', {
            ...STRONG,
            noSpeechProb: 0.72,
            avgLogprob: -1.4,
        })).toBe(true);
    });

    it('does NOT reject on a high no_speech_prob with a confident logprob', () => {
        // Only one half of the pair fires, and it is below the decisive bar.
        expect(looksLikeSilenceHallucination('what can I spend today', {
            ...STRONG,
            noSpeechProb: 0.7,
            avgLogprob: -0.2,
        })).toBe(false);
    });

    it('rejects a stock phrase recorded over weak audio', () => {
        expect(looksLikeSilenceHallucination('Thank you.', WEAK)).toBe(true);
        expect(looksLikeSilenceHallucination('You', WEAK)).toBe(true);
        expect(looksLikeSilenceHallucination('Bye bye', WEAK)).toBe(true);
    });

    it('rejects caption-corpus bleed', () => {
        expect(looksLikeSilenceHallucination(
            'Subtitles by the Amara.org community', WEAK,
        )).toBe(true);
    });

    it('rejects stock phrases in the other supported languages', () => {
        expect(looksLikeSilenceHallucination('Vielen Dank', WEAK)).toBe(true);   // de
        expect(looksLikeSilenceHallucination('Merci beaucoup', WEAK)).toBe(true); // fr
        expect(looksLikeSilenceHallucination('Gracias', WEAK)).toBe(true);        // es
        expect(looksLikeSilenceHallucination('Grazie mille', WEAK)).toBe(true);   // it
        expect(looksLikeSilenceHallucination('Bedankt', WEAK)).toBe(true);        // nl
        expect(looksLikeSilenceHallucination('Teşekkürler', WEAK)).toBe(true);    // tr
        expect(looksLikeSilenceHallucination('شكرا لك', WEAK)).toBe(true);        // ar
    });

    it('matches ACCENTED forms — Whisper does not return ASCII', () => {
        // Regression: the phrase table is written folded/ASCII, so without
        // diacritic folding every non-English hallucination silently missed.
        expect(looksLikeSilenceHallucination('Teşekkür ederim', WEAK)).toBe(true); // tr
        expect(looksLikeSilenceHallucination('Dankeschön', WEAK)).toBe(true);      // de
        expect(looksLikeSilenceHallucination('Tschüss', WEAK)).toBe(true);         // de
        expect(looksLikeSilenceHallucination('Adiós', WEAK)).toBe(true);           // es
        expect(looksLikeSilenceHallucination('Suscríbete', WEAK)).toBe(true);      // es
        expect(looksLikeSilenceHallucination('Sí', WEAK)).toBe(true);              // es
        expect(looksLikeSilenceHallucination('Sous-titres', WEAK)).toBe(true);     // fr
    });
});

describe('looksLikeSilenceHallucination — never drops real speech', () => {
    it('KEEPS a stock phrase when the audio was strong (they really said it)', () => {
        expect(looksLikeSilenceHallucination('Thank you.', STRONG)).toBe(false);
        expect(looksLikeSilenceHallucination('Gracias', STRONG)).toBe(false);
    });

    it('KEEPS a long transcript however weak the audio', () => {
        // A quiet talker must never be silenced — only SHORT stock phrases are
        // eligible for the phrase rule.
        expect(looksLikeSilenceHallucination(
            'thank you for that, can you tell me how much I have left this month',
            WEAK,
        )).toBe(false);
    });

    it('KEEPS a short NON-stock phrase over weak audio', () => {
        expect(looksLikeSilenceHallucination('buy the trainers', WEAK)).toBe(false);
    });

    it('KEEPS anything the user committed with the Send button', () => {
        // An explicit send has no latch timestamps, which would otherwise read
        // as weak audio and silently discard a deliberate utterance.
        expect(looksLikeSilenceHallucination('Thank you.', {
            ...WEAK,
            manualSend: true,
        })).toBe(false);
    });

    it('still honours Whisper\'s own verdict on a manual send', () => {
        // Nothing to send on: the clip genuinely held no speech.
        expect(looksLikeSilenceHallucination('Thank you.', {
            ...WEAK,
            manualSend: true,
            noSpeechProb: 0.95,
        })).toBe(true);
    });

    it('KEEPS a stock phrase when only ONE weakness signal is marginal', () => {
        // Good SNR + good duration + a strict latch = believable.
        expect(looksLikeSilenceHallucination('Yes', {
            peakDb: -20,
            floorDb: -50,
            speechMs: 600,
            softLatchOnly: false,
        })).toBe(false);
    });
});

describe('isAffirmativeReply / isNegativeReply — the recommendations offer', () => {
    it('matches plain affirmations', () => {
        for (const yes of ['yes', 'Yes please', 'yeah', 'sure', 'go ahead', 'do it', 'OK']) {
            expect(isAffirmativeReply(yes)).toBe(true);
        }
    });

    it('matches affirmations in the other supported languages', () => {
        for (const yes of ['ja bitte', 'oui', 'claro', 'certo', 'graag', 'evet', 'نعم']) {
            expect(isAffirmativeReply(yes)).toBe(true);
        }
    });

    it('matches ACCENTED affirmations and refusals', () => {
        expect(isAffirmativeReply('Natürlich')).toBe(true);        // de
        expect(isAffirmativeReply("D'accord")).toBe(true);         // fr
        expect(isAffirmativeReply('Evet lütfen')).toBe(true);      // tr
        expect(isAffirmativeReply('Sí, por favor')).toBe(true);    // es
        expect(isNegativeReply('Hayır teşekkürler')).toBe(true);   // tr
        expect(isNegativeReply('Déjalo')).toBe(true);              // es
    });

    it('treats a contraction as one word (apostrophes are dropped, not spaced)', () => {
        // Regression: spacing apostrophes made every contraction entry in the
        // tables unreachable — "I'm good" became "i m good".
        expect(isNegativeReply("I'm good")).toBe(true);
        expect(isNegativeReply("it's fine")).toBe(true);
        expect(isNegativeReply('I’m good')).toBe(true);   // curly apostrophe
        expect(isAffirmativeReply("s'il te plaît")).toBe(true);
    });

    it('never reads a refusal as a yes', () => {
        // "no thanks" contains "thanks" — negatives are checked first precisely
        // so this can never trigger a search the user just declined.
        for (const no of ['no', 'no thanks', 'nope', 'not now', 'nein danke', 'non merci']) {
            expect(isAffirmativeReply(no)).toBe(false);
            expect(isNegativeReply(no)).toBe(true);
        }
    });

    it('does NOT treat a qualified answer as a bare yes', () => {
        // This is a conversation for the brain, not a search trigger.
        expect(isAffirmativeReply('yes but I still want the expensive ones')).toBe(false);
        expect(isAffirmativeReply('yes if they are under fifty pounds')).toBe(false);
    });

    it('ignores punctuation and casing', () => {
        expect(isAffirmativeReply('  Yes, please!  ')).toBe(true);
        expect(isNegativeReply('No thanks.')).toBe(true);
    });

    it('returns false for empty input', () => {
        expect(isAffirmativeReply('')).toBe(false);
        expect(isNegativeReply('   ')).toBe(false);
    });
});
