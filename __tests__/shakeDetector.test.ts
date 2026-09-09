/**
 * Shake recognizer — synthetic motion traces.
 *
 * Samples are in G at 20 Hz (50 ms apart). Gravity is +1G on z (phone flat,
 * screen up) unless a trace says otherwise.
 */
import {
    createShakeRecognizer,
    COOLDOWN_MS,
    GESTURE_WINDOW_MS,
    RESUME_GUARD_MS,
    SAMPLE_INTERVAL_MS,
    type Vec3,
} from '../lib/shakeDetector';

// jest.mock calls are hoisted above the import by babel-jest.
jest.mock('react-native', () => ({
    Platform: { OS: 'ios' },
    AppState: { currentState: 'active', addEventListener: jest.fn(() => ({ remove: jest.fn() })) },
}));
jest.mock('expo-sensors', () => ({
    Accelerometer: { setUpdateInterval: jest.fn(), addListener: jest.fn(() => ({ remove: jest.fn() })) },
}));
jest.mock('expo-haptics', () => ({
    impactAsync: jest.fn(() => Promise.resolve()),
    ImpactFeedbackStyle: { Medium: 'medium' },
}));


const REST: Vec3 = { x: 0, y: 0, z: 1 };

/** Feed a trace at 20 Hz starting at t0; returns the count of gestures fired. */
function run(recognizer: ReturnType<typeof createShakeRecognizer>, trace: Vec3[], t0 = 0): number {
    let fired = 0;
    trace.forEach((s, i) => {
        if (recognizer.feed(s, t0 + i * SAMPLE_INTERVAL_MS)) fired += 1;
    });
    return fired;
}

const settle = (n = 20): Vec3[] => Array.from({ length: n }, () => REST);

/** Back-and-forth along one axis: ±amp peaks separated by a rest sample. */
function shake(axis: 'x' | 'y' | 'z', amp: number, peaks: number): Vec3[] {
    const out: Vec3[] = [];
    for (let i = 0; i < peaks; i++) {
        const dir = i % 2 === 0 ? 1 : -1;
        out.push({ ...REST, [axis]: REST[axis] + dir * amp });
        out.push(REST);
    }
    return out;
}

/** One impact: a big same-direction spike ringing across several samples. */
function bump(amp: number, samples = 4): Vec3[] {
    return Array.from({ length: samples }, (_, i) => ({ ...REST, z: 1 + amp * (1 - i * 0.15) }));
}

describe('shake recognizer', () => {
    it('fires once for three alternating sideways peaks', () => {
        const r = createShakeRecognizer();
        expect(run(r, [...settle(), ...shake('x', 1.5, 3)])).toBe(1);
    });

    it('is direction-independent: a vertical shake needs the same effort as a sideways one', () => {
        const amp = 1.3;
        const rx = createShakeRecognizer();
        const rz = createShakeRecognizer();
        expect(run(rx, [...settle(), ...shake('x', amp, 3)])).toBe(1);
        expect(run(rz, [...settle(), ...shake('z', amp, 3)])).toBe(1);
    });

    it('ignores a single hard bump even when it rings across several samples', () => {
        const r = createShakeRecognizer();
        expect(run(r, [...settle(), ...bump(2.5, 5), ...settle()])).toBe(0);
    });

    it('ignores gentle movement below the peak threshold', () => {
        const r = createShakeRecognizer();
        expect(run(r, [...settle(), ...shake('x', 0.6, 8)])).toBe(0);
    });

    it('needs the peaks inside the gesture window', () => {
        const r = createShakeRecognizer();
        run(r, settle());
        const gap = Math.ceil(GESTURE_WINDOW_MS / SAMPLE_INTERVAL_MS) + 1;
        let fired = 0;
        let t = 1000;
        for (let i = 0; i < 3; i++) {
            const dir = i % 2 === 0 ? 1 : -1;
            if (r.feed({ ...REST, x: dir * 1.5 }, t)) fired += 1;
            for (let j = 1; j < gap; j++) if (r.feed(REST, t + j * SAMPLE_INTERVAL_MS)) fired += 1;
            t += gap * SAMPLE_INTERVAL_MS;
        }
        expect(fired).toBe(0);
    });

    it('respects the cooldown between gestures', () => {
        const r = createShakeRecognizer();
        const first = [...settle(), ...shake('x', 1.5, 3)];
        expect(run(r, first)).toBe(1);
        // Immediately shake again: inside the cooldown → suppressed.
        const t1 = first.length * SAMPLE_INTERVAL_MS;
        expect(run(r, [...settle(4), ...shake('x', 1.5, 3)], t1)).toBe(0);
        // After the cooldown → fires again.
        expect(run(r, [...settle(4), ...shake('x', 1.5, 3)], t1 + COOLDOWN_MS + 1000)).toBe(1);
    });

    it('ignores motion during the resume guard, then re-arms', () => {
        const r = createShakeRecognizer();
        r.reset(RESUME_GUARD_MS, 0);
        // Vigorous "picking the phone up" inside the guard window.
        expect(run(r, [REST, ...shake('y', 2, 5)], 0)).toBe(0);
        // Same motion after the guard has elapsed.
        expect(run(r, [...settle(), ...shake('y', 2, 3)], RESUME_GUARD_MS + 2000)).toBe(1);
    });

    it('does not treat the first sample after a reset as a peak', () => {
        const r = createShakeRecognizer();
        // Phone held upright: gravity on y. With no gravity estimate a naive
        // detector would see a 1G "linear" spike on the first reading.
        expect(run(r, Array.from({ length: 10 }, () => ({ x: 0, y: 1, z: 0 })))).toBe(0);
    });
});
