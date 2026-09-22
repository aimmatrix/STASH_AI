import {
  appendRevealedChunk,
  buildGreeting,
  buildVoiceAccessibilityAnnouncement,
  isUpgradeVoiceErrorKind,
  speakingEnvelope,
  mapStateToHaptic,
  nextNoSpeechAction,
  normalizeVoiceErrorSubtitle,
  revealSpokenText,
  shouldEndpoint,
  shouldOfferVoiceValueMomentPaywall,
  shouldResumeListeningOnUnmute,
  detectSwallowedBrainError,
  createSpeechGate,
  voiceFatalRecoveryCopy,
  NO_SPEECH_PROMPT_AT,
  NO_SPEECH_END_AT,
  ENDPOINT_HOLD_SHORT_MS,
  ENDPOINT_HOLD_LONG_MS,
  ENDPOINT_MIN_MS,
  SPEECH_FLOOR_MARGIN_DB,
  SPEECH_LATCH_TICKS,
  VOICE_SERVICE_UNAVAILABLE_MESSAGE,
} from '../lib/voiceTurnLogic';

describe('detectSwallowedBrainError — exact match (no false hang-ups)', () => {
  // The exact gemini_v2 fallback sentences (lib/gemini_v2.ts:928-944) MUST map.
  it('maps each exact fallback sentence to its sentinel', () => {
    expect(detectSwallowedBrainError("I've hit a temporary limit. Give me a minute, then try again.")).toBe('RATE_LIMIT');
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

describe('createSpeechGate — non-finite ticks carry no information', () => {
  const g = () => createSpeechGate({ thresholdDb: -50 });
  const latch = (gate: ReturnType<typeof g>) => { gate.feed(-60); gate.feed(-20); return gate.feed(-20); };

  it('REGRESSION: after latching, -Infinity / NaN are never reported as speech', () => {
    const gate = g();
    expect(latch(gate).latched).toBe(true);
    for (const bad of [Number.NEGATIVE_INFINITY, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(gate.feed(bad).isSpeech).toBe(false);
    }
  });

  it('a non-finite tick neither resets the speech run nor moves the ambient floor', () => {
    const gate = g();
    gate.feed(-60);
    const floor = gate.noiseFloorDb();
    gate.feed(-20);                       // run = 1
    gate.feed(Number.NaN);                // skipped
    expect(gate.noiseFloorDb()).toBe(floor);
    expect(gate.feed(-20).onset).toBe(true); // run = 2 → latches: the NaN did not reset it
  });

  it('before any speech, non-finite ticks do not latch', () => {
    const gate = g();
    for (let i = 0; i < 10; i++) expect(gate.feed(Number.NEGATIVE_INFINITY).latched).toBe(false);
  });
});

describe('createSpeechGate — sustained latch + adaptive ambient floor', () => {
  const THRESHOLD = -50;
  const gate = () => createSpeechGate({ thresholdDb: THRESHOLD });

  it('a single loud spike (tap/thump) does NOT latch speech', () => {
    const g = gate();
    g.feed(-60);                       // quiet — floor settles at -60
    const spike = g.feed(-20);         // one loud tick
    expect(spike.isSpeech).toBe(true); // qualifies as a speech tick…
    expect(spike.onset).toBe(false);   // …but does not latch
    const after = g.feed(-60);
    expect(after.latched).toBe(false); // run broke — never latched
  });

  it(`latches after ${SPEECH_LATCH_TICKS} consecutive qualifying ticks, onset fires once`, () => {
    const g = gate();
    g.feed(-60);
    const t1 = g.feed(-30);
    expect(t1.onset).toBe(false);
    const t2 = g.feed(-30);
    expect(t2.onset).toBe(true);
    expect(t2.latched).toBe(true);
    const t3 = g.feed(-30);
    expect(t3.onset).toBe(false);      // onset fires exactly once
    expect(t3.latched).toBe(true);
  });

  it('ambient noise above the absolute threshold but near the floor is NOT speech', () => {
    const g = gate();
    // Room with steady -46 dB ambient: louder than the -50 absolute threshold
    // (the old detector false-triggered here), but the floor adapts up to it.
    for (let i = 0; i < 30; i++) g.feed(-46);
    // Floor has crept to ~-46; another -46 tick is nowhere near floor+margin.
    const t = g.feed(-46);
    expect(t.isSpeech).toBe(false);
    expect(t.latched).toBe(false);
    // Real speech still cuts through the same room.
    g.feed(-30);
    const speech = g.feed(-30);
    expect(speech.onset).toBe(true);
  });

  it('requires clearing the floor by the margin, not just the absolute threshold', () => {
    const g = gate();
    g.feed(-44);                                  // floor inits at min(-44, -50) = -50, then creeps
    for (let i = 0; i < 40; i++) g.feed(-44);     // floor converges to -44
    const f = g.noiseFloorDb();
    expect(f).toBeGreaterThan(-46);
    const notEnough = g.feed(f + SPEECH_FLOOR_MARGIN_DB - 1);
    expect(notEnough.isSpeech).toBe(false);
  });

  it('floor is FROZEN during a speech run — long utterances are not clipped', () => {
    const g = gate();
    g.feed(-60);
    // 12s of continuous speech at -35 dB (80 ticks of ~150ms).
    let lastTick = g.feed(-35);
    for (let i = 0; i < 80; i++) lastTick = g.feed(-35);
    expect(lastTick.isSpeech).toBe(true);          // still counting as speech at the end
    expect(g.noiseFloorDb()).toBe(-60);            // floor never chased the voice
  });

  it('ignores isolated background knocks after speech has started', () => {
    const g = gate();
    g.feed(-60); g.feed(-30); g.feed(-30);
    g.feed(-60);
    expect(g.feed(-20).isSpeech).toBe(false);
    g.feed(-60);
    expect(g.feed(-20).isSpeech).toBe(false);
  });

  it('keeps quieter syllables after onset without chasing the voice', () => {
    const g = gate();
    g.feed(-48); g.feed(-30); g.feed(-30);
    expect(g.feed(-42).isSpeech).toBe(true);
  });

  it('hot start (user already talking at tick 0) still detects speech', () => {
    const g = gate();
    const t1 = g.feed(-30);                        // floor inits at min(-30, -50) = -50
    expect(t1.isSpeech).toBe(true);
    const t2 = g.feed(-30);
    expect(t2.onset).toBe(true);
  });

  it('floor snaps DOWN instantly when the room goes quiet', () => {
    const g = gate();
    for (let i = 0; i < 20; i++) g.feed(-45);      // noisy room
    g.feed(-70);                                   // noise stops
    expect(g.noiseFloorDb()).toBe(-70);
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

describe('revealSpokenText — playback-synchronised captions', () => {
  const line = 'Right now you can spend ninety pounds.';

  it('shows nothing before playback and the full line at completion', () => {
    expect(revealSpokenText(line, 0)).toBe('');
    expect(revealSpokenText(line, 1)).toBe(line);
  });

  it('reveals whole words as playback advances', () => {
    expect(revealSpokenText(line, 0.5)).toBe('Right now you');
  });

  it('clamps progress and handles invalid values', () => {
    expect(revealSpokenText(line, 2)).toBe(line);
    expect(revealSpokenText(line, Number.NaN)).toBe('');
    expect(revealSpokenText('   ', 0.5)).toBe('');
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
  it('returns the localized English greeting by default', () => {
    expect(buildGreeting()).toBe('Solon here. What are you thinking of buying?');
  });
  it('returns German copy when requested', () => {
    expect(buildGreeting({ language: 'de' })).toBe('Solon hier. Was willst du kaufen?');
  });

  it('a character greets as ITSELF, never as Solon', () => {
    // The costume used to fall off in the first sentence of the call.
    expect(buildGreeting({ character: 'african_mum' })).toBe('Mommy is listening. What are you about to buy?');
    expect(buildGreeting({ character: 'wise_shifu' })).toContain('Shifu');
    expect(buildGreeting({ character: 'recap' })).toContain('Recap');
    for (const c of ['african_mum', 'desi_aunty', 'posh_banker', 'gen_z_bestie', 'wise_shifu', 'recap']) {
      expect(buildGreeting({ character: c })).not.toContain('Solon');
    }
  });

  it('plain Solon and unknown characters keep the original greeting', () => {
    expect(buildGreeting({ character: 'solon' })).toBe('Solon here. What are you thinking of buying?');
    expect(buildGreeting({ character: 'not_a_character' })).toBe('Solon here. What are you thinking of buying?');
  });

  it('falls back to the localized plain greeting off English', () => {
    // Better to speak their language than to speak English in character.
    expect(buildGreeting({ language: 'de', character: 'african_mum' })).toBe('Solon hier. Was willst du kaufen?');
  });
});

describe('nextNoSpeechAction — idle listen cap', () => {
  it(`re-listens for the first ${NO_SPEECH_PROMPT_AT - 1} cycles`, () => {
    expect(nextNoSpeechAction(1)).toBe('relisten');
    expect(nextNoSpeechAction(2)).toBe('relisten');
  });
  it(`prompts on the ${NO_SPEECH_PROMPT_AT}rd cycle`, () => {
    expect(nextNoSpeechAction(NO_SPEECH_PROMPT_AT)).toBe('prompt');
  });
  it(`ends on the ${NO_SPEECH_END_AT}th cycle`, () => {
    expect(nextNoSpeechAction(NO_SPEECH_END_AT)).toBe('end');
    expect(nextNoSpeechAction(99)).toBe('end');
  });
});

describe('normalizeVoiceErrorSubtitle', () => {
  it('passes through known classified copy', () => {
    expect(normalizeVoiceErrorSubtitle('Solon voice calls are a Pro feature.'))
      .toBe('Solon voice calls are a Pro feature.');
  });
  it('passes through daily budget messages', () => {
    const msg = 'Daily voice transcription limit reached.';
    expect(normalizeVoiceErrorSubtitle(msg)).toBe(msg);
  });
  it('passes through friendly fail-closed service copy', () => {
    expect(normalizeVoiceErrorSubtitle(VOICE_SERVICE_UNAVAILABLE_MESSAGE))
      .toBe(VOICE_SERVICE_UNAVAILABLE_MESSAGE);
  });
  it('maps opaque server text to the connection hiccup string', () => {
    expect(normalizeVoiceErrorSubtitle('upstream 502 bad gateway'))
      .toBe('Connection hiccup — trying again.');
  });
  it('falls back when empty', () => {
    expect(normalizeVoiceErrorSubtitle(null)).toBe('Retrying…');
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

  it('allows MORE thinking time once the utterance is long', () => {
    const base = { elapsedMs: 4000, hadSpeech: true, utteranceLenMs: 4000 };
    // Longer thoughts get a full thinking pause.
    expect(shouldEndpoint({ ...base, msSinceLastSpeech: ENDPOINT_HOLD_LONG_MS })).toBe(true);
    expect(shouldEndpoint({ ...base, msSinceLastSpeech: ENDPOINT_HOLD_LONG_MS - 50 })).toBe(false);
    // Long turns must not be rushed.
    expect(ENDPOINT_HOLD_LONG_MS).toBeGreaterThan(ENDPOINT_HOLD_SHORT_MS);
  });

  it('does not cut a normal one-second pause in a longer thought', () => {
    expect(shouldEndpoint({
      elapsedMs: 6000,
      msSinceLastSpeech: 1000,
      hadSpeech: true,
      utteranceLenMs: 5000,
    })).toBe(false);
  });

  it('gives a short answer more than a one-second thinking pause', () => {
    expect(shouldEndpoint({
      elapsedMs: 1400,
      msSinceLastSpeech: 1100,
      hadSpeech: true,
      utteranceLenMs: 700,
    })).toBe(false);
  });

  it('does not shorten pauses because of a loud peak', () => {
    const v = shouldEndpoint({
      elapsedMs: 1300,
      msSinceLastSpeech: ENDPOINT_HOLD_SHORT_MS - 1,
      hadSpeech: true,
      utteranceLenMs: 1200,
      recentPeakDb: -20,
    });
    expect(v).toBe(false);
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

describe('isUpgradeVoiceErrorKind', () => {
  it('flags pro and budget as upgrade paths', () => {
    expect(isUpgradeVoiceErrorKind('pro')).toBe(true);
    expect(isUpgradeVoiceErrorKind('budget')).toBe(true);
  });
  it('does not flag auth/mic/server as upgrade paths', () => {
    expect(isUpgradeVoiceErrorKind('auth')).toBe(false);
    expect(isUpgradeVoiceErrorKind('mic')).toBe(false);
    expect(isUpgradeVoiceErrorKind('server')).toBe(false);
  });
});

describe('shouldOfferVoiceValueMomentPaywall', () => {
  it('offers once after a completed free-call turn', () => {
    expect(shouldOfferVoiceValueMomentPaywall({
      isFreeCall: true,
      turnCount: 1,
      recoveryUpgradeOffered: false,
    })).toBe(true);
  });

  it('does not stack after recovery already offered upgrade', () => {
    expect(shouldOfferVoiceValueMomentPaywall({
      isFreeCall: true,
      turnCount: 2,
      recoveryUpgradeOffered: true,
    })).toBe(false);
  });
});

describe('voiceFatalRecoveryCopy', () => {
  it('returns pro-specific title', () => {
    expect(voiceFatalRecoveryCopy('pro', 'Solon voice calls are a Pro feature.').title)
      .toBe('Solon voice is a Pro feature');
  });
  it('returns budget-specific title', () => {
    expect(voiceFatalRecoveryCopy('budget', 'Daily voice limit reached.').title)
      .toBe('Daily voice limit reached');
  });
});

describe('buildVoiceAccessibilityAnnouncement', () => {
  it('announces listening on a genuine transition', () => {
    expect(buildVoiceAccessibilityAnnouncement({
      state: 'listening',
      muted: false,
      prevState: 'speaking',
    })).toBe('Listening. Go ahead.');
  });

  it('does not re-announce the same label', () => {
    expect(buildVoiceAccessibilityAnnouncement({
      state: 'listening',
      muted: false,
      prevState: 'speaking',
      prevAnnouncement: 'Listening. Go ahead.',
    })).toBeNull();
  });

  it('announces transient error once, not on error→error', () => {
    expect(buildVoiceAccessibilityAnnouncement({
      state: 'error',
      muted: false,
      prevState: 'processing',
      fatalEnded: false,
    })).toBe('Connection issue. Retrying.');
    expect(buildVoiceAccessibilityAnnouncement({
      state: 'error',
      muted: false,
      prevState: 'error',
      fatalEnded: false,
    })).toBeNull();
  });

  it('leaves fatal Pro recovery announcement to the panel live region', () => {
    expect(buildVoiceAccessibilityAnnouncement({
      state: 'error',
      muted: false,
      prevState: 'processing',
      fatalEnded: true,
    })).toBeNull();
  });

  it('leaves fatal budget recovery announcement to the panel live region', () => {
    expect(buildVoiceAccessibilityAnnouncement({
      state: 'error',
      muted: false,
      prevState: 'listening',
      fatalEnded: true,
    })).toBeNull();
  });
});
