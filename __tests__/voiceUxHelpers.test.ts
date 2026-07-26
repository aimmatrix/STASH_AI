import {
  appendRevealedChunk,
  buildGreeting,
  buildVoiceAccessibilityAnnouncement,
  isUpgradeVoiceErrorKind,
  speakingEnvelope,
  mapStateToHaptic,
  nextNoSpeechAction,
  normalizeVoiceErrorSubtitle,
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
  SPEECH_SOFT_LATCH_TICKS,
  SPEECH_SOFT_MARGIN_DB,
  VOICE_SERVICE_UNAVAILABLE_MESSAGE,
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
    // First SPEECH_LATCH_TICKS - 1 qualifying ticks must not yet latch.
    let last = g.feed(-30);
    for (let i = 1; i < SPEECH_LATCH_TICKS - 1; i++) {
      last = g.feed(-30);
      expect(last.onset).toBe(false);
    }
    expect(last.onset).toBe(false);
    // The SPEECH_LATCH_TICKS'th consecutive tick latches.
    const latchTick = g.feed(-30);
    expect(latchTick.onset).toBe(true);
    expect(latchTick.latched).toBe(true);
    const after = g.feed(-30);
    expect(after.onset).toBe(false);   // onset fires exactly once
    expect(after.latched).toBe(true);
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
    let speech = g.feed(-30);
    for (let i = 1; i < SPEECH_LATCH_TICKS; i++) speech = g.feed(-30);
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

  it('hot start (user already talking at tick 0) still detects speech', () => {
    const g = gate();
    const t1 = g.feed(-30);                        // floor inits at min(-30, -50) = -50
    expect(t1.isSpeech).toBe(true);
    let last = t1;
    for (let i = 1; i < SPEECH_LATCH_TICKS; i++) last = g.feed(-30);
    expect(last.onset).toBe(true);
  });

  it('floor snaps DOWN instantly when the room goes quiet', () => {
    const g = gate();
    for (let i = 0; i < 20; i++) g.feed(-45);      // noisy room
    g.feed(-70);                                   // noise stops
    expect(g.noiseFloorDb()).toBe(-70);
  });
});

describe('createSpeechGate — soft latch (quiet talker fallback)', () => {
  const THRESHOLD = -50;
  const gate = () => createSpeechGate({ thresholdDb: THRESHOLD });

  it(`latches after ${SPEECH_SOFT_LATCH_TICKS} ticks of near-floor energy that never clears the strict margin, onset fires exactly once`, () => {
    const g = gate();
    g.feed(-53); // settle the floor below the absolute threshold (always non-speech)
    expect(g.noiseFloorDb()).toBe(-53);
    let onsetCount = 0;
    let last = g.feed(-45); // clears threshold + soft margin, never the strict margin (10dB)
    if (last.onset) onsetCount += 1;
    for (let i = 1; i < SPEECH_SOFT_LATCH_TICKS; i++) {
      last = g.feed(-45);
      if (last.onset) onsetCount += 1;
    }
    expect(last.onset).toBe(true);
    expect(last.latched).toBe(true);
    expect(onsetCount).toBe(1);
    const extra = g.feed(-45);
    expect(extra.onset).toBe(false); // onset never fires twice
  });

  it('after soft latch, near-miss ticks report isSpeech true (keeps the silence clock refreshed)', () => {
    const g = gate();
    g.feed(-53);
    for (let i = 0; i < SPEECH_SOFT_LATCH_TICKS - 1; i++) g.feed(-45);
    const latchTick = g.feed(-45);
    expect(latchTick.onset).toBe(true);
    const next = g.feed(-45);
    expect(next.isSpeech).toBe(true);
    expect(next.latched).toBe(true);
  });

  it('truly quiet ticks below the threshold never latch and sawEnergy stays false', () => {
    const g = gate();
    for (let i = 0; i < 50; i++) {
      const t = g.feed(-55); // below the absolute threshold throughout
      expect(t.isSpeech).toBe(false);
      expect(t.latched).toBe(false);
    }
    expect(g.sawEnergy()).toBe(false);
  });

  it('strict latch still wins when speech clearly clears floor+margin for SPEECH_LATCH_TICKS ticks', () => {
    const g = gate();
    g.feed(-60);
    let last = g.feed(-20); // gap ~40dB, way above the strict margin
    for (let i = 1; i < SPEECH_LATCH_TICKS; i++) last = g.feed(-20);
    expect(last.onset).toBe(true);
    expect(last.latched).toBe(true);
    expect(SPEECH_LATCH_TICKS).toBeLessThan(SPEECH_SOFT_LATCH_TICKS);
  });

  it('freezes the floor once soft-latched, same as a strict speech run', () => {
    const g = gate();
    g.feed(-53);
    for (let i = 0; i < SPEECH_SOFT_LATCH_TICKS - 1; i++) g.feed(-45);
    const latchTick = g.feed(-45);
    expect(latchTick.onset).toBe(true);
    const floorAtLatch = g.noiseFloorDb();
    for (let i = 0; i < 10; i++) g.feed(-45);
    expect(g.noiseFloorDb()).toBe(floorAtLatch);
  });

  it('soft energy DECAYS in the dips — fluctuating ambient (sparse peaks between quiet dips) never soft-latches', () => {
    // Room with occasional -45 peaks over a -53 floor: 1 soft-qualifying peak
    // followed by 2+ dips sheds all accumulated energy, so scattered ambient
    // spikes across the whole listen window can never add up to a soft latch
    // (the false-pickup bug the strict gate was built to prevent).
    const g = gate();
    g.feed(-53); // settle the floor
    for (let cycle = 0; cycle < 30; cycle++) {
      const peak = g.feed(-45); // +1 energy
      expect(peak.latched).toBe(false);
      g.feed(-53); // -1 energy
      g.feed(-53); // clamped at 0
    }
    expect(g.sawEnergy()).toBe(false); // fully decayed back to zero
  });

  it('bursty quiet speech still soft-latches through short word gaps (net energy accumulates)', () => {
    // 4 voiced ticks then 1 gap tick per cycle (~80% duty, realistic speech at
    // 100ms granularity): +4 / -1 per cycle → latches on the 2nd burst.
    const g = gate();
    g.feed(-53);
    let latched = false;
    for (let cycle = 0; cycle < 3 && !latched; cycle++) {
      for (let i = 0; i < 4; i++) {
        if (g.feed(-45).latched) latched = true;
      }
      if (!latched) g.feed(-53);
    }
    expect(latched).toBe(true);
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
  it('returns the localized English greeting by default', () => {
    expect(buildGreeting()).toBe('Solon here. What are you thinking of buying?');
  });
  it('returns German copy when requested', () => {
    expect(buildGreeting({ language: 'de' })).toBe('Solon hier. Was willst du kaufen?');
  });
});

describe('nextNoSpeechAction — idle listen cap', () => {
  // Derived from the constants, not hardcoded: the cadence was retuned from
  // 3/4 (~26s of "Listening" at a silent user) to 2/3 (~15s), and a test that
  // hardcodes cycle numbers silently mis-asserts the next time it moves.
  it(`re-listens for the first ${NO_SPEECH_PROMPT_AT - 1} cycles`, () => {
    for (let cycle = 1; cycle < NO_SPEECH_PROMPT_AT; cycle += 1) {
      expect(nextNoSpeechAction(cycle)).toBe('relisten');
    }
  });
  it(`prompts on cycle ${NO_SPEECH_PROMPT_AT}`, () => {
    expect(nextNoSpeechAction(NO_SPEECH_PROMPT_AT)).toBe('prompt');
  });
  it(`ends on cycle ${NO_SPEECH_END_AT}`, () => {
    expect(nextNoSpeechAction(NO_SPEECH_END_AT)).toBe('end');
    expect(nextNoSpeechAction(99)).toBe('end');
  });
  it('prompts strictly before it ends', () => {
    expect(NO_SPEECH_PROMPT_AT).toBeLessThan(NO_SPEECH_END_AT);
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
