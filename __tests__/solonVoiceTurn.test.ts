import {
    appendTurn,
    classifyVoiceError,
    isBlankTranscript,
    MAX_HISTORY_TURNS,
    VOICE_SERVICE_UNAVAILABLE_MESSAGE,
    type ChatTurn,
} from '../lib/voiceTurnLogic';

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
