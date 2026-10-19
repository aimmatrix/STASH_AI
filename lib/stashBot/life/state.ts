// How he is right now: a few transient dials that drift back to his baseline.
//
// Separate from his soul (who he is, stashBotMind.ts), from the battery (server) and from
// money (server). Nothing here changes points, growth or balances.
//
// Changes are gradual: dials decay toward a baseline over minutes, and his tone only
// switches when a dial has crossed its threshold and the current tone has lasted a
// minimum time (hysteresis), so three updates in one second cannot take him from
// thrilled to sleepy. Time away is applied in one step on resume (no background loop).

export interface LifeDials {
    /** 0–1: how much go he has. Falls slowly while awake and visible, recovers while away. */
    energy: number;
    /** 0–1: how much he wants to poke at things. Rises with quiet time, falls after a routine. */
    curiosity: number;
    /** 0–1: how much has happened lately. High stimulation makes rest likely. */
    stimulation: number;
}

export type LifeTone = 'calm' | 'bright' | 'attentive' | 'sleepy';

export interface LifeState {
    dials: LifeDials;
    tone: LifeTone;
    toneSince: number;
    updatedAt: number;
}

export const BASELINE: LifeDials = { energy: 0.7, curiosity: 0.5, stimulation: 0.2 };
/** Per-minute pull toward the baseline. */
const PULL: LifeDials = { energy: 0.03, curiosity: 0.08, stimulation: 0.25 };
const MIN_TONE_MS = 20_000;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function newLifeState(now: number): LifeState {
    return { dials: { ...BASELINE }, tone: 'calm', toneSince: 0, updatedAt: now }; // no tone history yet: free to change at once
}

/** Let `ms` pass: every dial eases toward its baseline (exact exponential, so one big step = many small ones). */
export function decay(s: LifeState, now: number): LifeState {
    const minutes = Math.max(0, (now - s.updatedAt) / 60000);
    if (minutes === 0) return s;
    const ease = (k: keyof LifeDials) => BASELINE[k] + (s.dials[k] - BASELINE[k]) * Math.exp(-PULL[k] * minutes);
    return { ...s, dials: { energy: ease('energy'), curiosity: ease('curiosity'), stimulation: ease('stimulation') }, updatedAt: now };
}

/** Nudge dials (deltas), after decaying to now. */
export function nudge(s: LifeState, d: Partial<LifeDials>, now: number): LifeState {
    const base = decay(s, now);
    return {
        ...base,
        dials: {
            energy: clamp01(base.dials.energy + (d.energy ?? 0)),
            curiosity: clamp01(base.dials.curiosity + (d.curiosity ?? 0)),
            stimulation: clamp01(base.dials.stimulation + (d.stimulation ?? 0)),
        },
    };
}

/**
 * The tone the dials point at. Thresholds differ for entering and leaving a tone
 * (hysteresis): sleepy starts below 0.25 energy but only ends above 0.4.
 */
export function wantedTone(s: LifeState, ctx: { night: boolean; attentive: boolean }): LifeTone {
    const { energy, stimulation } = s.dials;
    if (ctx.attentive) return 'attentive';
    const sleepyIn = ctx.night ? 0.4 : 0.25, sleepyOut = sleepyIn + 0.15;
    if (s.tone === 'sleepy' ? energy < sleepyOut : energy < sleepyIn) return 'sleepy';
    const brightIn = 0.65, brightOut = 0.5;
    if (s.tone === 'bright' ? stimulation > brightOut : stimulation > brightIn) return 'bright';
    return 'calm';
}

/** Move to the wanted tone, but never sooner than MIN_TONE_MS after the last change (attentive is immediate). */
export function settleTone(s: LifeState, ctx: { night: boolean; attentive: boolean }, now: number): LifeState {
    const want = wantedTone(s, ctx);
    if (want === s.tone) return s;
    if (want !== 'attentive' && s.tone !== 'attentive' && now - s.toneSince < MIN_TONE_MS) return s;
    return { ...s, tone: want, toneSince: now };
}

export function parseLifeState(raw: unknown, now: number): LifeState {
    if (!raw || typeof raw !== 'object') return newLifeState(now);
    const r = raw as Record<string, unknown>;
    const d = (r.dials && typeof r.dials === 'object' ? r.dials : {}) as Record<string, unknown>;
    const n = (v: unknown, dflt: number) => (typeof v === 'number' && Number.isFinite(v) ? clamp01(v) : dflt);
    const at = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v <= now ? v : now);
    const tone = (['calm', 'bright', 'attentive', 'sleepy'] as const).includes(r.tone as LifeTone) ? (r.tone as LifeTone) : 'calm';
    return {
        dials: { energy: n(d.energy, BASELINE.energy), curiosity: n(d.curiosity, BASELINE.curiosity), stimulation: n(d.stimulation, BASELINE.stimulation) },
        // attentive is about the moment, not a mood to carry into the next visit
        tone: tone === 'attentive' ? 'calm' : tone,
        toneSince: at(r.toneSince),
        updatedAt: at(r.updatedAt),
    };
}
