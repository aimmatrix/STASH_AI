import {
  appendRevealedChunk,
  speakingEnvelope,
  buildGreeting,
  mapStateToHaptic,
  shouldEndpoint,
  shouldResumeListeningOnUnmute,
  detectSwallowedBrainError,
  ENDPOINT_HOLD_SHORT_MS,
  ENDPOINT_HOLD_LONG_MS,
  ENDPOINT_MIN_MS,
} from '../lib/voiceTurnLogic';

describe('detectSwallowedBrainError — exact match (no false hang-ups)', () => {
  // The exact gemini_v2 fallback sentences (lib/gemini_v2.ts:928-944) MUST map.
  it('maps each exact fallback sentence to its sentinel', () => {
    expect(detectSwallowedBrainError('My circuits are running hot — rate limit hit. Give me a moment.')).toBe('RATE_LIMIT');
    expect(detectSwallowedBrainError("You've used your 5 free Atlas messages. Your count resets 24 hours after your first message — or upgrade to Pro for unlimited chat.")).toBe('PRO_REQUIRED');
    expect(detectSwallowedBrainError('Your session has expired. Please sign out and sign back in.')).toBe('AUTH_ERROR');
    expect(detectSwallowedBrainError('AI service is not configured on the server. Please contact support.')).toBe('SERVER_CONFIG');
    expect(detectSwallowedBrainError("Can't reach Atlas right now — check your connection and try again.")).toBe('TRANSIENT');
    expect(detectSwallowedBrainError('Something went wrong on my end. Try asking again!')).toBe('TRANSIENT');
  });

  it('tolerates surrounding whitespace', () => {
    expect(detectSwallowedBrainError('  Your session has expired. Please sign out and sign back in.  ')).toBe('AUTH_ERROR');
  });

  it('does NOT fire on legitimate finance answers that merely contain old substrings', () => {
    // These would all have hung up the call under the old substring matcher.
    expect(detectSwallowedBrainError('You could upgrade to Pro to unlock unlimited pots whenever you want.')).toBeNull();
    expect(detectSwallowedBrainError('Something went wrong with that transfer last month — want me to dig in?')).toBeNull();
    expect(detectSwallowedBrainError('If your session has expired with the bank, just reconnect it in Settings.')).toBeNull();
    expect(detectSwallowedBrainError('Your card is running hot this week — you have spent £420 already.')).toBeNull();
    expect(detectSwallowedBrainError('You can reach Atlas any time from the Chat tab.')).toBeNull();
  });
});

describe('appendRevealedChunk', () => {
  it('starts from empty and appends with single spaces', () => {
    let t = '';
    t = appendRevealedChunk(t, 'Right now you can spend ninety pounds.');
    expect(t).toBe('Right now you can spend ninety pounds.');
    t = appendRevealedChunk(t, 'Rent is due Friday.');
    expect(t).toBe('Right now you can spend ninety pounds. Rent is due Friday.');
  });

  it('ignores empty / whitespace sentences', () => {
    expect(appendRevealedChunk('Hello.', '   ')).toBe('Hello.');
    expect(appendRevealedChunk('', '')).toBe('');
  });

  it('trims stray whitespace', () => {
    expect(appendRevealedChunk('  Hello. ', '  there')).toBe('Hello. there');
  });
});

describe('speakingEnvelope', () => {
  it('stays within 0..1 across the phase cycle', () => {
    for (let p = 0; p < Math.PI * 4; p += 0.2) {
      const v = speakingEnvelope(p, 0);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it('oscillates around a mid level (alive, not constant)', () => {
    const a = speakingEnvelope(Math.PI / 2, 0); // sin = 1 → peak of hum
    const b = speakingEnvelope((3 * Math.PI) / 2, 0); // sin = -1 → trough
    expect(a).toBeGreaterThan(b);
  });

  it('a chunk pulse kicks the energy up and clamps at 1', () => {
    const calm = speakingEnvelope(0, 0);
    const kicked = speakingEnvelope(0, 1);
    expect(kicked).toBeGreaterThan(calm);
    expect(speakingEnvelope(Math.PI / 2, 1)).toBeLessThanOrEqual(1);
  });
});

describe('buildGreeting', () => {
  it('personalises with a name', () => {
    expect(buildGreeting({ userName: 'Sam' })).toBe("Hey Sam, it's Solon. What's on your mind?");
  });
  it('falls back cleanly with no name', () => {
    expect(buildGreeting()).toBe("Hey, it's Solon. What's on your mind?");
    expect(buildGreeting({ userName: '   ' })).toBe("Hey, it's Solon. What's on your mind?");
    expect(buildGreeting({ userName: null })).toBe("Hey, it's Solon. What's on your mind?");
  });
});

describe('mapStateToHaptic', () => {
  it('buzzes "reply" entering speaking', () => {
    expect(mapStateToHaptic('processing', 'speaking')).toBe('reply');
    expect(mapStateToHaptic('listening', 'speaking')).toBe('reply');
  });
  it('buzzes "turn" entering listening (genuine boundary)', () => {
    expect(mapStateToHaptic('speaking', 'listening')).toBe('turn');
    expect(mapStateToHaptic('processing', 'listening')).toBe('turn');
    expect(mapStateToHaptic('connecting', 'listening')).toBe('turn');
  });
  it('does not buzz on silent re-listen loops or error-retries', () => {
    expect(mapStateToHaptic('listening', 'listening')).toBeNull();
    expect(mapStateToHaptic('error', 'listening')).toBeNull();
    expect(mapStateToHaptic('speaking', 'speaking')).toBeNull();
  });
  it('never buzzes into error/connecting/processing', () => {
    expect(mapStateToHaptic('listening', 'processing')).toBeNull();
    expect(mapStateToHaptic('speaking', 'error')).toBeNull();
    expect(mapStateToHaptic('idle', 'connecting')).toBeNull();
  });
});

describe('shouldEndpoint — adaptive endpointing', () => {
  it('never endpoints before there has been speech', () => {
    expect(shouldEndpoint({ elapsedMs: 5000, msSinceLastSpeech: 5000, hadSpeech: false, utteranceLenMs: 0 })).toBe(false);
  });

  it('never endpoints before the MIN floor', () => {
    expect(shouldEndpoint({ elapsedMs: ENDPOINT_MIN_MS - 1, msSinceLastSpeech: 2000, hadSpeech: true, utteranceLenMs: 200 })).toBe(false);
  });

  it('uses the FULL hold for a short utterance', () => {
    const base = { elapsedMs: 1000, hadSpeech: true, utteranceLenMs: 900 };
    expect(shouldEndpoint({ ...base, msSinceLastSpeech: ENDPOINT_HOLD_SHORT_MS - 50 })).toBe(false);
    expect(shouldEndpoint({ ...base, msSinceLastSpeech: ENDPOINT_HOLD_SHORT_MS })).toBe(true);
  });

  it('uses a SHORTER hold once the utterance is long', () => {
    const base = { elapsedMs: 4000, hadSpeech: true, utteranceLenMs: 4000 };
    // Would not yet endpoint on the short-hold rule, but the long-hold lets it.
    expect(shouldEndpoint({ ...base, msSinceLastSpeech: ENDPOINT_HOLD_LONG_MS })).toBe(true);
    expect(shouldEndpoint({ ...base, msSinceLastSpeech: ENDPOINT_HOLD_LONG_MS - 50 })).toBe(false);
    // And the long hold is strictly shorter than the short hold (real time saved).
    expect(ENDPOINT_HOLD_LONG_MS).toBeLessThan(ENDPOINT_HOLD_SHORT_MS);
  });

  it('endpoints sooner on a strong falling edge even mid-length', () => {
    const v = shouldEndpoint({
      elapsedMs: 1300,
      msSinceLastSpeech: ENDPOINT_HOLD_LONG_MS,
      hadSpeech: true,
      utteranceLenMs: 1200,
      recentPeakDb: -20,
    });
    expect(v).toBe(true);
  });
});

describe('shouldResumeListeningOnUnmute (mute = mic only, Solon keeps talking)', () => {
  it('does NOT grab the mic while Solon is still speaking', () => {
    expect(shouldResumeListeningOnUnmute('speaking', true)).toBe(false);
  });
  it('resumes listening once Solon has finished', () => {
    expect(shouldResumeListeningOnUnmute('speaking', false)).toBe(true);
    expect(shouldResumeListeningOnUnmute('listening', false)).toBe(true);
  });
  it('waits out a turn that is still being set up', () => {
    expect(shouldResumeListeningOnUnmute('processing', false)).toBe(false);
    expect(shouldResumeListeningOnUnmute('connecting', false)).toBe(false);
  });
  it('recovers from an error state on unmute', () => {
    expect(shouldResumeListeningOnUnmute('error', false)).toBe(true);
  });
});
