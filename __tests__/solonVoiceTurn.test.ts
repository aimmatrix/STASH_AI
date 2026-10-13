import {
    appendTurn,
    classifyVoiceError,
    isBlankTranscript,
    looksLikeSilenceHallucination,
    MAX_HISTORY_TURNS,
    normalizeHistoryRoles,
    VOICE_SERVICE_UNAVAILABLE_MESSAGE,
    windowHistory,
    type ChatTurn,
} from '../lib/voiceTurnLogic';
import {
    extractStandingRequests,
    extractTapOuts,
    hasAddressBan,
    PINNED_HEADER,
    standingRequestsBlock,
} from '../supabase/functions/_shared/standingRequests';

describe('isBlankTranscript', () => {
    it('treats null/undefined as blank', () => {
        expect(isBlankTranscript(null)).toBe(true);
        expect(isBlankTranscript(undefined)).toBe(true);
    });

    it('treats empty and whitespace-only as blank', () => {
        expect(isBlankTranscript('')).toBe(true);
        expect(isBlankTranscript('   ')).toBe(true);
        expect(isBlankTranscript('\t\n  ')).toBe(true);
    });

    it('treats punctuation-only as blank (no letters or digits)', () => {
        expect(isBlankTranscript('.')).toBe(true);
        expect(isBlankTranscript('?')).toBe(true);
        expect(isBlankTranscript('...?!')).toBe(true);
        expect(isBlankTranscript('  -- ,  ')).toBe(true);
    });

    it('treats real content as not blank', () => {
        expect(isBlankTranscript('hello')).toBe(false);
        expect(isBlankTranscript('how much can I spend?')).toBe(false);
        expect(isBlankTranscript('  3  ')).toBe(false); // a digit counts
        expect(isBlankTranscript('£50')).toBe(false);
    });
});

describe('appendTurn', () => {
    it('appends a new {role, parts:[{text}]} turn', () => {
        const out = appendTurn([], 'user', 'hi');
        expect(out).toEqual([{ role: 'user', parts: [{ text: 'hi' }] }]);
    });

    it('appends onto an existing history in order', () => {
        const start: ChatTurn[] = [{ role: 'user', parts: [{ text: 'hi' }] }];
        const out = appendTurn(start, 'model', 'hello there');
        expect(out).toEqual([
            { role: 'user', parts: [{ text: 'hi' }] },
            { role: 'model', parts: [{ text: 'hello there' }] },
        ]);
    });

    it('caps the result to the last maxTurns items', () => {
        let h: ChatTurn[] = [];
        // Alternate user/model for 8 turns, cap at 4.
        for (let i = 0; i < 4; i++) {
            h = appendTurn(h, 'user', `u${i}`, 4);
            h = appendTurn(h, 'model', `m${i}`, 4);
        }
        expect(h).toHaveLength(4);
        // Last 4 of u0,m0,u1,m1,u2,m2,u3,m3 = u2,m2,u3,m3
        expect(h.map((t) => t.parts[0].text)).toEqual(['u2', 'm2', 'u3', 'm3']);
    });

    it('drops leading model turns so the result starts with user', () => {
        // Build a history whose last maxTurns window would start on a model turn.
        const start: ChatTurn[] = [
            { role: 'user', parts: [{ text: 'u0' }] },
            { role: 'model', parts: [{ text: 'm0' }] },
            { role: 'user', parts: [{ text: 'u1' }] },
        ];
        // Append a model turn with maxTurns=3 → window is [m0, u1, model], leading model dropped.
        const out = appendTurn(start, 'model', 'm1', 3);
        expect(out[0].role).toBe('user');
        expect(out.map((t) => t.parts[0].text)).toEqual(['u1', 'm1']);
    });

    it('defaults to a 24-turn history window (12 exchanges)', () => {
        let h: ChatTurn[] = [];
        for (let i = 0; i < 13; i++) {
            h = appendTurn(h, 'user', `u${i}`);
            h = appendTurn(h, 'model', `m${i}`);
        }
        expect(h).toHaveLength(MAX_HISTORY_TURNS);
        expect(h[0]!.parts[0]!.text).toBe('u1');
        expect(h[h.length - 1]!.parts[0]!.text).toBe('m12');
    });

    it('never mutates the input array', () => {
        const start: ChatTurn[] = [{ role: 'user', parts: [{ text: 'hi' }] }];
        const snapshot = JSON.parse(JSON.stringify(start));
        const out = appendTurn(start, 'model', 'reply');
        expect(start).toEqual(snapshot);
        expect(start).toHaveLength(1);
        expect(out).not.toBe(start);
    });
});

// A real call keeps going well past the 24-turn window. These run the same
// appendTurn the call screen runs, then hand the history to the SAME server
// extractors the prompt builder and the nickname strip use.
describe('a long call keeps what the user asked for', () => {
    const text = (t: ChatTurn) => t.parts[0]!.text;
    const callOf = (userLines: string[]): ChatTurn[] => {
        let h: ChatTurn[] = [];
        userLines.forEach((line, i) => {
            h = appendTurn(h, 'user', line);
            h = appendTurn(h, 'model', `reply ${i}`);
        });
        return h;
    };
    // what the server sees on the next turn: the history plus the new message
    const serverView = (h: ChatTurn[], next: string) => [...h, { role: 'user', parts: [{ text: next }] }];
    const filler = (n: number, from = 0) => Array.from({ length: n }, (_, i) => `can I afford thing number ${from + i}?`);

    it('REPRODUCES the old loss and fixes it: a nickname ban from turn 1 still applies after 40 exchanges', () => {
        const h = callOf(["Please don't call me bestie. Can I afford a coffee?", ...filler(39, 1)]);
        expect(h).toHaveLength(MAX_HISTORY_TURNS);
        // the original sentence is long gone from the window...
        expect(h.some((t) => text(t).includes("Please don't call me bestie. Can I afford a coffee?"))).toBe(false);
        // ...but the server still reads the ban, so the prompt quote and the post-generation strip both stay on
        const requests = extractStandingRequests(serverView(h, 'what about lunch?'));
        expect(requests).toEqual(["Please don't call me bestie."]);
        expect(hasAddressBan(requests)).toBe(true);
        expect(standingRequestsBlock(serverView(h, 'what about lunch?'))).toContain("- \"Please don't call me bestie.\"");
    });

    it('is bounded: still 24 turns, starts with user, alternates, and the carried block stays small', () => {
        const h = callOf([
            "Don't call me bestie.", 'no jokes please', 'just give me the numbers', 'no emojis', 'no lectures', 'no puns',
            ...filler(40),
        ]);
        expect(h).toHaveLength(MAX_HISTORY_TURNS);
        expect(h[0]!.role).toBe('user');
        h.forEach((t, i) => expect(t.role).toBe(i % 2 === 0 ? 'user' : 'model'));
        const lead = text(h[0]!).split('\n\n')[0]!;
        expect(lead.length).toBeLessThan(1700);
        expect(lead.split('\n').length - 1).toBeLessThanOrEqual(8);
    });

    it('does not re-pin on every turn: the first kept turn carries the block exactly once', () => {
        const h = callOf(['no jokes please', ...filler(60)]);
        const first = text(h[0]!);
        expect(first.split(PINNED_HEADER)).toHaveLength(2);
        expect(first.startsWith(PINNED_HEADER)).toBe(true);
        expect(first.endsWith('?')).toBe(true); // the turn's own words are still there
    });

    it('a later "you can joke again" retires the ban even after the original sentence trimmed away', () => {
        const early = callOf(['no jokes please', ...filler(20)]);
        expect(extractStandingRequests(serverView(early, 'ok'))).toEqual(['no jokes please.']);
        const later = appendTurn(appendTurn(early, 'user', 'you can joke again, I am in a better mood'), 'model', 'ha');
        expect(extractStandingRequests(serverView(later, 'so, a £40 jumper?'))).toEqual([]);
        // and once trimmed again it stays retired
        const much = callOf(['no jokes please', ...filler(10), 'you can joke again', ...filler(40, 100)]);
        expect(extractStandingRequests(serverView(much, 'hello'))).toEqual([]);
    });

    it('a ban that is asked for again after a lift is carried', () => {
        const h = callOf(['no jokes', 'you can joke again', 'actually no jokes', ...filler(40)]);
        expect(extractStandingRequests(serverView(h, 'hi'))).toEqual(['actually no jokes.']);
    });

    it('does not carry purchase facts: an old price or item never rides into a new question', () => {
        const h = callOf(['Can I buy trainers for £120?', "don't mention the £120 again", 'no jokes about the 3 pizzas', ...filler(40)]);
        expect(h.map(text).join(' ')).not.toContain('£120');
        expect(h.map(text).join(' ')).not.toContain('pizzas');
        expect(h.map(text).join(' ')).not.toContain('trainers');
    });

    it('carries a roast tap-out so a roast does not resume 12 exchanges later', () => {
        const h = callOf(['ok stop insulting me', ...filler(40)]);
        expect(extractTapOuts(serverView(h, 'hi'))).toEqual(['ok stop insulting me.']);
        expect(standingRequestsBlock(serverView(h, 'hi'), { roastMe: true })).toContain('ends any roast');
    });

    it('is a no-op for an ordinary call: no preferences, identical history to the old window', () => {
        const h = callOf(filler(30));
        expect(h).toHaveLength(MAX_HISTORY_TURNS);
        expect(text(h[0]!)).toBe('can I afford thing number 18?'); // 30 exchanges, last 12 kept: 18..29
        expect(h.map(text).join(' ')).not.toContain(PINNED_HEADER);
    });

    it('windowHistory trims by characters too and keeps the carried block', () => {
        const big = 'x'.repeat(3000);
        const h: ChatTurn[] = [];
        h.push({ role: 'user', parts: [{ text: "don't call me bestie." }] }, { role: 'model', parts: [{ text: 'ok' }] });
        for (let i = 0; i < 10; i++) {
            h.push({ role: 'user', parts: [{ text: `${big} ${i}` }] }, { role: 'model', parts: [{ text: `ok ${i}` }] });
        }
        const out = windowHistory(h, { maxTurns: 24, maxChars: 10_000 });
        expect(out.length).toBeLessThan(h.length);
        expect(out[0]!.role).toBe('user');
        expect(hasAddressBan(extractStandingRequests(out))).toBe(true);
        expect(out.reduce((n, t) => n + text(t).length, 0)).toBeLessThan(10_000 + 400);
    });

    it('windowHistory never mutates its input and returns [] for a zero window', () => {
        const h: ChatTurn[] = [{ role: 'user', parts: [{ text: 'no jokes' }] }, { role: 'model', parts: [{ text: 'ok' }] }, { role: 'user', parts: [{ text: 'hi' }] }];
        const snapshot = JSON.parse(JSON.stringify(h));
        windowHistory(h, { maxTurns: 1 });
        expect(h).toEqual(snapshot);
        expect(windowHistory(h, { maxTurns: 0 })).toEqual([]);
    });
});

describe('normalizeHistoryRoles', () => {
    const t = (role: 'user' | 'model', s: string): ChatTurn => ({ role, parts: [{ text: s }] });

    it('merges a saved user message whose reply never arrived into the next one', () => {
        expect(normalizeHistoryRoles([t('user', 'can I buy trainers?'), t('user', 'hello?'), t('model', 'Hi.')])).toEqual([
            t('user', 'can I buy trainers?\n\nhello?'),
            t('model', 'Hi.'),
        ]);
    });

    it('drops empty turns and leading model turns, and leaves a valid history alone', () => {
        expect(normalizeHistoryRoles([t('model', 'hi'), t('user', ' '), t('user', 'a'), t('model', 'b')])).toEqual([t('user', 'a'), t('model', 'b')]);
        const ok = [t('user', 'a'), t('model', 'b'), t('user', 'c')];
        expect(normalizeHistoryRoles(ok)).toEqual(ok);
        expect(normalizeHistoryRoles([])).toEqual([]);
    });
});

describe('classifyVoiceError', () => {
    it('PRO_REQUIRED → pro, fatal', () => {
        const r = classifyVoiceError(new Error('PRO_REQUIRED'));
        expect(r.kind).toBe('pro');
        expect(r.fatal).toBe(true);
        expect(r.message).toBe('Solon voice calls are a Pro feature.');
    });

    it('STT/TTS "Pro subscription required" gate → pro, fatal', () => {
        // requireProUser (supabase/functions/_shared/auth.ts) throws this verbatim;
        // whisper.ts / tts.ts re-throw it as Error('Pro subscription required').
        const r = classifyVoiceError(new Error('Pro subscription required'));
        expect(r.kind).toBe('pro');
        expect(r.fatal).toBe(true);
        expect(r.message).toBe('Solon voice calls are a Pro feature.');
    });

    it('AUTH_ERROR → auth, fatal', () => {
        const r = classifyVoiceError(new Error('AUTH_ERROR'));
        expect(r.kind).toBe('auth');
        expect(r.fatal).toBe(true);
        expect(r.message).toBe('Session expired — sign out and back in.');
    });

    it('whisper/tts "Sign in required" → auth, fatal (not retried)', () => {
        const r1 = classifyVoiceError(new Error('Sign in required for voice transcription.'));
        expect(r1.kind).toBe('auth');
        expect(r1.fatal).toBe(true);
        const r2 = classifyVoiceError(new Error('Sign in required for read-aloud.'));
        expect(r2.kind).toBe('auth');
        expect(r2.fatal).toBe(true);
    });

    it('daily budget message → budget, fatal, keeps original message', () => {
        const msg = 'Daily read-aloud limit reached — try again tomorrow.';
        const r = classifyVoiceError(new Error(msg));
        expect(r.kind).toBe('budget');
        expect(r.fatal).toBe(true);
        expect(r.message).toBe(msg);
    });

    it('daily transcription budget message → budget, fatal', () => {
        const msg = 'Daily voice transcription limit reached.';
        const r = classifyVoiceError(new Error(msg));
        expect(r.kind).toBe('budget');
        expect(r.fatal).toBe(true);
        expect(r.message).toBe(msg);
    });

    it('RATE_LIMIT → rate, not fatal', () => {
        const r = classifyVoiceError(new Error('RATE_LIMIT'));
        expect(r.kind).toBe('rate');
        expect(r.fatal).toBe(false);
        expect(r.message).toBe("Solon's a bit busy — one sec.");
    });

    it('429 in message → rate, not fatal', () => {
        const r = classifyVoiceError(new Error('Request failed with status 429'));
        expect(r.kind).toBe('rate');
        expect(r.fatal).toBe(false);
    });

    it('SERVER_CONFIG → server, fatal', () => {
        const r = classifyVoiceError(new Error('SERVER_CONFIG'));
        expect(r.kind).toBe('server');
        expect(r.fatal).toBe(true);
        expect(r.message).toBe("Voice isn't configured on the server.");
    });

    it.each([
        'SERVICE_UNAVAILABLE',
        'Voice usage check unavailable',
        'quota_check_unavailable: Unable to verify free call eligibility',
        'rate_limit_unavailable',
        'Unable to verify subscription',
        'Request failed with status 503 Service Unavailable',
    ])('fail-closed infrastructure error %s → bounded server retry with friendly copy', (raw) => {
        const r = classifyVoiceError(new Error(raw));
        expect(r.kind).toBe('server');
        expect(r.fatal).toBe(false);
        expect(r.message).toBe(VOICE_SERVICE_UNAVAILABLE_MESSAGE);
        expect(r.message).not.toMatch(/SERVICE_UNAVAILABLE|quota_check|unable to verify|503/i);
    });

    it('mic permission denied → mic, fatal (iOS only prompts once; retrying cannot succeed)', () => {
        // startListening reports this verbatim when requestPermissionsAsync is refused.
        const r = classifyVoiceError(new Error('Microphone permission denied'));
        expect(r.kind).toBe('mic');
        expect(r.fatal).toBe(true);
        expect(r.message).toBe('Microphone access is off — enable it in Settings to call Solon.');
    });

    it('unknown error → transient, not fatal', () => {
        const r = classifyVoiceError(new Error('socket hang up'));
        expect(r.kind).toBe('transient');
        expect(r.fatal).toBe(false);
        expect(r.message).toBe('Connection hiccup — trying again.');
    });

    it('handles non-Error inputs (string / null)', () => {
        expect(classifyVoiceError('PRO_REQUIRED').kind).toBe('pro');
        expect(classifyVoiceError(null).kind).toBe('transient');
        expect(classifyVoiceError({ message: 'AUTH_ERROR' }).kind).toBe('auth');
    });
});


describe('looksLikeSilenceHallucination', () => {
    describe('Whisper confidence signals', () => {
        it('flags a transcript Whisper itself thinks is silence', () => {
            expect(looksLikeSilenceHallucination('How much can I spend today', { no_speech_prob: 0.6 }))
                .toBe(true);
            expect(looksLikeSilenceHallucination('How much can I spend today', { no_speech_prob: 0.95 }))
                .toBe(true);
        });

        it('does NOT flag a confident transcript', () => {
            expect(looksLikeSilenceHallucination('How much can I spend today', {
                no_speech_prob: 0.05,
                avg_logprob: -0.2,
            })).toBe(false);
        });

        it('flags a SHORT low-confidence transcript', () => {
            expect(looksLikeSilenceHallucination('mm hmm okay', { avg_logprob: -1.2 })).toBe(true);
            expect(looksLikeSilenceHallucination('mm hmm okay', { avg_logprob: -1.0 })).toBe(true);
        });

        it('does NOT flag a LONG low-confidence transcript (real speech in noise)', () => {
            expect(looksLikeSilenceHallucination(
                'can I afford a new laptop this month or should I wait',
                { avg_logprob: -1.5 },
            )).toBe(false);
        });

        it('does NOT flag a short transcript with acceptable confidence', () => {
            expect(looksLikeSilenceHallucination('yes please', { avg_logprob: -0.4 })).toBe(false);
        });

        it('treats null/absent meta as "no data", not as confident', () => {
            expect(looksLikeSilenceHallucination('how much can I spend')).toBe(false);
            expect(looksLikeSilenceHallucination('how much can I spend', null)).toBe(false);
            expect(looksLikeSilenceHallucination('how much can I spend', {
                no_speech_prob: null,
                avg_logprob: null,
            })).toBe(false);
        });
    });

    describe('stock silence phrases', () => {
        it('flags the English subtitle-credit phrases', () => {
            expect(looksLikeSilenceHallucination('Thank you for watching!')).toBe(true);
            expect(looksLikeSilenceHallucination('Thanks for watching.')).toBe(true);
            expect(looksLikeSilenceHallucination('Please subscribe')).toBe(true);
            expect(looksLikeSilenceHallucination('Subtitles by the Amara.org community')).toBe(true);
        });

        /**
         * INVERTED on purpose (was: these are always dropped). "bye", "thanks",
         * "thank you", "you" are the most common REAL one-word turns in a voice
         * call — a user ending the call or thanking Solon. Dropping them on the
         * text alone made Solon ignore people saying goodbye. They are only
         * treated as hallucinations when Whisper's own no_speech_prob agrees.
         */
        it('does NOT drop a bare one-word utterance on the text alone', () => {
            expect(looksLikeSilenceHallucination('You')).toBe(false);
            expect(looksLikeSilenceHallucination('Thank you.')).toBe(false);
            expect(looksLikeSilenceHallucination('Bye')).toBe(false);
            expect(looksLikeSilenceHallucination('Thanks')).toBe(false);
            expect(looksLikeSilenceHallucination('Gracias')).toBe(false);
            expect(looksLikeSilenceHallucination('Merci')).toBe(false);
            expect(looksLikeSilenceHallucination('Danke')).toBe(false);
        });

        it('does NOT drop one either when Whisper is confident it was speech', () => {
            expect(looksLikeSilenceHallucination('Bye', { no_speech_prob: 0.05 })).toBe(false);
            expect(looksLikeSilenceHallucination('Thanks', { no_speech_prob: 0.29 })).toBe(false);
        });

        it('DOES drop a short stock phrase once no_speech_prob ≥ 0.3 corroborates it', () => {
            expect(looksLikeSilenceHallucination('Bye', { no_speech_prob: 0.3 })).toBe(true);
            expect(looksLikeSilenceHallucination('Thank you.', { no_speech_prob: 0.45 })).toBe(true);
            expect(looksLikeSilenceHallucination('You', { no_speech_prob: 0.5 })).toBe(true);
            expect(looksLikeSilenceHallucination('Danke', { no_speech_prob: 0.4 })).toBe(true);
        });

        it('the 0.3 short-phrase bar does not leak onto arbitrary text', () => {
            // A real question at the same no_speech_prob still needs the full
            // 0.6 bar — only the exact stock strings qualify at 0.3.
            expect(looksLikeSilenceHallucination('how much can I spend', { no_speech_prob: 0.4 }))
                .toBe(false);
        });

        it('a ≥3-word subtitle-credit phrase still needs no meta at all', () => {
            expect(looksLikeSilenceHallucination('Thank you for watching')).toBe(true);
            expect(looksLikeSilenceHallucination('Thank you for watching', { no_speech_prob: 0.01 }))
                .toBe(true);
        });

        it('is case- and punctuation-insensitive', () => {
            expect(looksLikeSilenceHallucination('  THANK YOU FOR WATCHING!!!  ')).toBe(true);
            expect(looksLikeSilenceHallucination('thank you...', { no_speech_prob: 0.5 })).toBe(true);
        });

        it('flags common non-English equivalents (all ≥3 words)', () => {
            expect(looksLikeSilenceHallucination('Gracias por ver')).toBe(true);
            expect(looksLikeSilenceHallucination("Merci d'avoir regardé")).toBe(true);
            expect(looksLikeSilenceHallucination('Danke fürs Zuschauen')).toBe(true);
            expect(looksLikeSilenceHallucination('İzlediğiniz için teşekkürler')).toBe(true);
        });

        it('flags the Arabic stock phrase (asserted by code point)', () => {
            // شكرا لمشاهدتكم — compared as code points per the repo bidi gotcha.
            const arabic = String.fromCodePoint(
                0x634, 0x643, 0x631, 0x627, 0x20,
                0x644, 0x645, 0x634, 0x627, 0x647, 0x62f, 0x62a, 0x643, 0x645,
            );
            expect(looksLikeSilenceHallucination(arabic)).toBe(true);
        });

        it('does NOT flag a real sentence that merely CONTAINS a stock phrase', () => {
            expect(looksLikeSilenceHallucination('thank you for watching my spending for me'))
                .toBe(false);
            expect(looksLikeSilenceHallucination('can you tell me what you think')).toBe(false);
        });

        it('does NOT flag ordinary finance questions', () => {
            expect(looksLikeSilenceHallucination('how much can I spend')).toBe(false);
            expect(looksLikeSilenceHallucination('£50')).toBe(false);
            expect(looksLikeSilenceHallucination('yes')).toBe(false);
        });
    });

    it('returns false for blank input (isBlankTranscript owns that case)', () => {
        expect(looksLikeSilenceHallucination(null)).toBe(false);
        expect(looksLikeSilenceHallucination(undefined)).toBe(false);
        expect(looksLikeSilenceHallucination('')).toBe(false);
        expect(looksLikeSilenceHallucination('   ')).toBe(false);
        expect(looksLikeSilenceHallucination('...?!')).toBe(false);
    });
});

describe('classifyVoiceError — AtlasBrainError kinds', () => {
    // The seam: lib/gemini_v2.ts throws `class AtlasBrainError extends Error`
    // with a `kind` field for voiceCall turns. Duck-typed here (no import), so
    // these fakes match what classifyVoiceError actually inspects.
    const brainError = (kind: string) => Object.assign(new Error('brain failed'), { kind });

    it('maps pro_required to a fatal pro error', () => {
        expect(classifyVoiceError(brainError('pro_required')))
            .toEqual({ kind: 'pro', fatal: true, message: 'Solon voice calls are a Pro feature.' });
    });

    it('maps auth to a fatal auth error', () => {
        const r = classifyVoiceError(brainError('auth'));
        expect(r.kind).toBe('auth');
        expect(r.fatal).toBe(true);
    });

    it('maps server_config to a fatal server error', () => {
        const r = classifyVoiceError(brainError('server_config'));
        expect(r.kind).toBe('server');
        expect(r.fatal).toBe(true);
    });

    it('maps rate_limit to a retryable rate error', () => {
        const r = classifyVoiceError(brainError('rate_limit'));
        expect(r.kind).toBe('rate');
        expect(r.fatal).toBe(false);
    });

    it('maps service_unavailable to a retryable server error with the shared copy', () => {
        expect(classifyVoiceError(brainError('service_unavailable'))).toEqual({
            kind: 'server',
            fatal: false,
            message: VOICE_SERVICE_UNAVAILABLE_MESSAGE,
        });
    });

    it.each(['network', 'timeout', 'unknown'])('maps %s to a retryable transient error', (kind) => {
        const r = classifyVoiceError(brainError(kind));
        expect(r.kind).toBe('transient');
        expect(r.fatal).toBe(false);
    });

    it('takes precedence over the message string matcher', () => {
        // A brain error whose MESSAGE looks like a rate limit but whose kind says
        // pro_required must classify by kind.
        const err = Object.assign(new Error('RATE_LIMIT 429'), { kind: 'pro_required' });
        expect(classifyVoiceError(err).kind).toBe('pro');
    });

    it('falls back to string matching for an unrecognised kind', () => {
        const err = Object.assign(new Error('RATE_LIMIT'), { kind: 'something_else' });
        expect(classifyVoiceError(err).kind).toBe('rate');
    });

    it('still classifies plain Errors from whisper-stt / tts-stream', () => {
        expect(classifyVoiceError(new Error('Pro subscription required')).kind).toBe('pro');
        expect(classifyVoiceError(new Error('Microphone permission denied')).kind).toBe('mic');
    });
});
