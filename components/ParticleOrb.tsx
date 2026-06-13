// components/ParticleOrb.tsx
// Jarvis-style reactive particle core (Skia GPU port).
//
// Faithful port of the "Solon Particle Core" design (a Canvas-2D prototype)
// onto @shopify/react-native-skia: a Fibonacci-lattice sphere of ~800
// additively-blended glow particles, three orbiting arc-reactor rings, ambient
// background motes, a processing scan-line, and a warm per-pulse "kick".
//
// Everything runs on the UI thread inside a single Reanimated worklet (driven
// by Skia's useClock) that records one SkPicture per frame — one drawAtlas call
// for the 800 particles, with pooled SkRSXform / SkColor buffers mutated in
// place (no per-frame allocation).
//
// Honest energy bindings (driven by the caller, see app/solon-call.tsx):
//   listening → live mic dB level   |   speaking → speakingEnergy envelope.
//
// Five states drive the look via an eased target table (TG):
//   connecting · listening · processing · speaking · idle   (error ≈ idle).
//
// Public API is a superset of the old View-based orb so callers keep working:
//   energy, size, reduceMotion, the new `state`, plus legacy color/spinDuration
//   (accepted but unused — the palette is design-fixed).

import { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import {
    BlendMode,
    Canvas,
    PaintStyle,
    Picture,
    Skia,
    TileMode,
    createPicture,
    useClock,
    type SkColor,
    type SkImage,
    type SkPaint,
    type SkRSXform,
    type SkRect,
} from '@shopify/react-native-skia';
import { useDerivedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated';

// ── Tunables ────────────────────────────────────────────────────────────────
const COUNT = 800;   // particles on the sphere
const AMB = 80;      // ambient background motes
const SP = 64;       // sprite cell size in the ramp atlas (px)
const K = 28;        // colour-ramp cells

// Design palette (cyan core → mint → warm gold → white).
const CORE = [34, 227, 216] as const;    // #22e3d8
const MID = [84, 240, 173] as const;     // #54f0ad
const ACCENT = [255, 206, 106] as const; // #ffce6a
const WHITE = [255, 244, 216] as const;

// State → eased target look. Index order matches STATE_INDEX.
// [spin, radius, bright, heat, warmth, ripple, shimmer, ring, scan]
const TG = [
    /* connecting */ [0.10, 1.00, 0.55, 0.16, 0.0, 0.0, 0.05, 0.35, 0],
    /* listening  */ [0.16, 1.02, 0.95, 0.30, 0.0, 1.0, 0.10, 0.60, 0],
    /* processing */ [0.95, 0.79, 0.92, 0.42, 0.18, 0.12, 0.60, 0.85, 1],
    /* speaking   */ [0.34, 1.16, 1.05, 0.50, 0.85, 0.50, 0.22, 0.92, 0],
    /* idle       */ [0.05, 1.05, 0.40, 0.18, 0.05, 0.05, 0.04, 0.20, 0],
] as const;

export type OrbState =
    | 'connecting'
    | 'listening'
    | 'processing'
    | 'speaking'
    | 'idle'
    | 'error';

const STATE_INDEX: Record<OrbState, number> = {
    connecting: 0,
    listening: 1,
    processing: 2,
    speaking: 3,
    idle: 4,
    error: 4,
};

interface ParticleOrbProps {
    /** Drives radius/brightness/ripple amplitude (0..1). Pass voice level or the speaking envelope. */
    energy?: number;
    /** Call state — selects the eased target look. */
    state?: OrbState;
    /** Canvas size (square); default 240 matches the call screen's orb slot. */
    size?: number;
    /** Reduce Motion: drop spin/ripple/shimmer/scan for a calm breathing glow. */
    reduceMotion?: boolean;
    /** Legacy props (accepted for backwards-compat, unused). */
    color?: string;
    spinDuration?: number;
}

// Piecewise colour ramp: dim → core → mid → accent → white.
function rampColor(t: number): [number, number, number] {
    const dim: readonly number[] = [CORE[0] * 0.45, CORE[1] * 0.45, CORE[2] * 0.45];
    const stops: (readonly [number, readonly number[]])[] = [
        [0, dim],
        [0.3, CORE],
        [0.58, MID],
        [0.82, ACCENT],
        [1, WHITE],
    ];
    const tt = Math.max(0, Math.min(1, t));
    for (let i = 1; i < stops.length; i++) {
        if (tt <= stops[i][0]) {
            const [p0, c0] = stops[i - 1];
            const [p1, c1] = stops[i];
            const k = (tt - p0) / (p1 - p0 || 1);
            return [
                c0[0] + (c1[0] - c0[0]) * k,
                c0[1] + (c1[1] - c0[1]) * k,
                c0[2] + (c1[2] - c0[2]) * k,
            ];
        }
    }
    return [WHITE[0], WHITE[1], WHITE[2]];
}

/** Bake the 28-cell horizontal sprite atlas (one coloured radial glow per cell). */
function buildAtlas(): SkImage | null {
    // CPU raster surface — a GPU MakeOffscreen surface snapshots blank/unusable
    // when the image is later drawn from the render thread.
    const surface = Skia.Surface.Make(SP * K, SP) ?? Skia.Surface.MakeOffscreen(SP * K, SP);
    if (!surface) return null;
    const canvas = surface.getCanvas();
    for (let k = 0; k < K; k++) {
        const [r, g, b] = rampColor(k / (K - 1));
        const cx = k * SP + SP / 2;
        const cy = SP / 2;
        const col = (a: number) => Skia.Color(`rgba(${r | 0},${g | 0},${b | 0},${a})`);
        const shader = Skia.Shader.MakeRadialGradient(
            { x: cx, y: cy },
            SP / 2,
            [col(1), col(0.78), col(0.22), col(0)],
            [0, 0.25, 0.55, 1],
            TileMode.Clamp,
        );
        const paint = Skia.Paint();
        paint.setAntiAlias(true);
        paint.setShader(shader);
        canvas.drawRect(Skia.XYWHRect(k * SP, 0, SP, SP), paint);
    }
    surface.flush();
    // makeNonTextureImage: if the surface ended up GPU-backed, the snapshot is
    // texture-backed (tied to the JS-thread GPU context) and silently no-ops
    // when drawn from the render thread. Rasterize.
    return surface.makeImageSnapshot().makeNonTextureImage();
}

export function ParticleOrb({
    energy = 0,
    state = 'listening',
    size = 240,
    reduceMotion = false,
}: ParticleOrbProps) {
    const W = size;
    const H = size;
    const clock = useClock();

    // ── Inputs mirrored into shared values (read every frame on the UI thread).
    const energyV = useSharedValue(0);
    const stateV = useSharedValue(STATE_INDEX[state] ?? 1);
    const reduceV = useSharedValue(reduceMotion ? 1 : 0);
    useEffect(() => { energyV.value = Math.max(0, Math.min(1, energy)); }, [energy, energyV]);
    useEffect(() => { stateV.value = STATE_INDEX[state] ?? 1; }, [state, stateV]);
    useEffect(() => { reduceV.value = reduceMotion ? 1 : 0; }, [reduceMotion, reduceV]);

    // ── Baked-once GPU + geometry resources (JS thread).
    const atlas = useMemo(() => buildAtlas(), []);

    // Fibonacci-lattice unit sphere + per-particle randomness, packed into
    // typed arrays (cheap & stable to share into the worklet).
    const geom = useMemo(() => {
        const GA = Math.PI * (3 - Math.sqrt(5));
        const px = new Float32Array(COUNT);
        const py = new Float32Array(COUNT);
        const pz = new Float32Array(COUNT);
        const phase = new Float32Array(COUNT);
        const warm = new Float32Array(COUNT);
        const seed = new Float32Array(COUNT);
        const rOff = new Float32Array(COUNT);
        let s = 1234.5678; // deterministic pseudo-random (replayable)
        const rnd = () => { s = Math.sin(s) * 43758.5453; return s - Math.floor(s); };
        for (let i = 0; i < COUNT; i++) {
            const y = 1 - (i / (COUNT - 1)) * 2;
            const r = Math.sqrt(Math.max(0, 1 - y * y));
            const th = i * GA;
            px[i] = Math.cos(th) * r;
            py[i] = y;
            pz[i] = Math.sin(th) * r;
            phase[i] = rnd();
            warm[i] = rnd();
            seed[i] = rnd();
            rOff[i] = rnd() * 2 - 1;
        }
        return { px, py, pz, phase, warm, seed, rOff };
    }, []);

    // Ambient motes (ay drifts upward; mutated in place each frame on UI thread).
    const amb = useMemo(() => {
        let s = 9876.5432;
        const rnd = () => { s = Math.sin(s) * 12345.6789; return s - Math.floor(s); };
        const ax = new Float32Array(AMB);
        const ay = new Float32Array(AMB);
        const asz = new Float32Array(AMB);
        const atw = new Float32Array(AMB);
        const asp = new Float32Array(AMB);
        const adep = new Float32Array(AMB);
        for (let i = 0; i < AMB; i++) {
            ax[i] = rnd();
            ay[i] = rnd();
            asz[i] = rnd() * 0.7 + 0.3;
            atw[i] = rnd() * 6.28;
            asp[i] = rnd() * 0.02 + 0.006;
            adep[i] = rnd();
        }
        return { ax, ay, asz, atw, asp, adep };
    }, []);

    // Pooled drawAtlas buffers (mutated in place each frame — zero per-frame alloc).
    const dsts = useMemo<SkRSXform[]>(
        () => Array.from({ length: COUNT }, () => Skia.RSXform(1, 0, 0, 0)),
        [],
    );
    const cols = useMemo<SkColor[]>(
        () => Array.from({ length: COUNT }, () => Skia.Color('white')),
        [],
    );
    const rampRects = useMemo<SkRect[]>(
        () => Array.from({ length: K }, (_, k) => Skia.XYWHRect(k * SP, 0, SP, SP)),
        [],
    );
    // COUNT-length source-rect array; per particle we point each slot at a cell.
    const srcsBuf = useMemo<SkRect[]>(() => new Array(COUNT).fill(rampRects[0]), [rampRects]);

    // Paints (additive bloom). Built once.
    const particlePaint = useMemo<SkPaint>(() => {
        const p = Skia.Paint();
        p.setAntiAlias(true);
        p.setBlendMode(BlendMode.Plus);
        return p;
    }, []);
    const ringPaint = useMemo<SkPaint>(() => {
        const p = Skia.Paint();
        p.setAntiAlias(true);
        p.setStyle(PaintStyle.Stroke);
        p.setBlendMode(BlendMode.Plus);
        return p;
    }, []);
    const ambPaint = useMemo<SkPaint>(() => {
        const p = Skia.Paint();
        p.setAntiAlias(true);
        p.setBlendMode(BlendMode.Plus);
        return p;
    }, []);

    // Persistent per-frame motion state (lives on the UI thread; reassigned, not
    // deep-mutated, to stay clear of shared-value object semantics).
    // assemble starts at 0 so the sphere always BUILDS ITSELF in (~1s) when the
    // call screen mounts — regardless of which state it mounts into (the call
    // now opens straight into listening, skipping the connecting phase).
    const motion = useSharedValue({
        t: 0, time: 0, yaw: 0, kick: 0, prevE: 0, energy: 0,
        assemble: 0, disperse: 0, prevState: -1, st: 1,
        spin: 0.12, radius: 1, bright: 0.55, heat: 0.18, warmth: 0,
        ripple: 0, shimmer: 0.05, ring: 0.4, scan: 0,
    });

    // ── Integration pass: advance the eased motion state once per frame. Kept
    // separate from the picture so we never read+write `motion` in one derived
    // value (a Reanimated re-trigger footgun).
    useFrameCallback((info) => {
        'worklet';
        const prev = motion.value;
        let dt = (info.timeSincePreviousFrame ?? 16) / 1000;
        if (!(dt > 0)) dt = 0;
        if (dt > 0.05) dt = 0.05;
        const time = prev.time + dt;

        const rm = reduceV.value > 0.5;
        let st = stateV.value | 0;
        if (st < 0 || st > 4) st = 1;

        // State-entry transitions.
        let assemble = prev.assemble;
        let disperse = prev.disperse;
        if (st !== prev.prevState) {
            if (st === 0) assemble = 0;   // connecting → re-assemble
            if (st !== 4) disperse = 0;   // anything but idle → re-gather
        }

        // Ease energy toward the caller's value; derive a warm "kick" from rises.
        const ein = energyV.value;
        const energyEased = prev.energy + (ein - prev.energy) * (1 - Math.exp(-dt * 12));
        const rise = Math.max(0, energyEased - prev.prevE);
        const kick = Math.max(prev.kick * Math.exp(-dt * 2.6), Math.min(1, rise * 5));

        // Ease the look toward the state target.
        const T = TG[st];
        const k = 4.5;
        const e = (cur: number, target: number) => cur + (target - cur) * (1 - Math.exp(-dt * k));
        const spin = e(prev.spin, rm ? Math.min(T[0], 0.05) : T[0]);
        const radius = e(prev.radius, T[1]);
        const bright = e(prev.bright, T[2]);
        const heat = e(prev.heat, T[3]);
        const warmth = e(prev.warmth, T[4]);
        const ripple = e(prev.ripple, rm ? 0 : T[5]);
        const shimmer = e(prev.shimmer, rm ? 0 : T[6]);
        const ring = e(prev.ring, T[7]);
        const scan = e(prev.scan, rm ? 0 : T[8]);
        // Reduce Motion: snap assembly near-instantly instead of the particle
        // fly-in (the fly-in is exactly the kind of large motion to suppress).
        assemble += (1 - assemble) * (1 - Math.exp(-dt * (rm ? 14 : 2.2)));
        disperse += ((st === 4 ? 1 : 0) - disperse) * (1 - Math.exp(-dt * 1.6));

        const yaw = prev.yaw + (rm ? 0.04 : spin) * dt;

        motion.value = {
            t: 0, time, yaw, kick, prevE: energyEased, energy: energyEased,
            assemble, disperse, prevState: st, st,
            spin, radius, bright, heat, warmth, ripple, shimmer, ring, scan,
        };

        // Drift the ambient motes upward (wrap at the top).
        const ay = amb.ay, asp = amb.asp;
        for (let i = 0; i < AMB; i++) {
            let y = ay[i] - asp[i] * dt * 0.4;
            if (y < 0) y += 1;
            ay[i] = y;
        }
    });

    const picture = useDerivedValue(() => {
        // Reading the clock re-runs this every frame; all state comes from `motion`.
        // eslint-disable-next-line no-unused-expressions
        clock.value;
        const m = motion.value;
        const time = m.time;
        const yaw = m.yaw;
        const kick = m.kick;
        const radius = m.radius, bright = m.bright, heat = m.heat, warmth = m.warmth;
        const ripple = m.ripple, shimmer = m.shimmer, ring = m.ring, scan = m.scan;
        const assemble = m.assemble, disperse = m.disperse;
        const st = m.st | 0;

        const pitch = 0.18 * Math.sin(time * 0.25);
        const sweep = Math.sin(time * 1.5);
        const isVoice = st === 1 || st === 3;
        const eEff = m.energy * (isVoice ? 1 : 0.4);

        const cx = W * 0.5;
        const cy = H * 0.46;
        const baseR = Math.min(W, H) * 0.255;

        const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
        const cosP = Math.cos(pitch), sinP = Math.sin(pitch);
        const focal = 2.7;

        const { px, py, pz, phase, warm, seed, rOff } = geom;
        const { ax, ay, asz, atw, adep } = amb;

        return createPicture((canvas) => {
            // ── Orbiting arc-reactor rings (additive stroke arcs).
            const ringDefs = [[1.30, 0.9, 1], [1.52, 0.7, -1], [1.74, 0.5, 1]];
            const DEG = 180 / Math.PI;
            const segs = 5;
            const gap = 0.30;
            for (let r = 0; r < ringDefs.length; r++) {
                const mul = ringDefs[r][0], a = ringDefs[r][1], dir = ringDefs[r][2];
                const rad = baseR * mul;
                const rot = time * 0.16 * dir + r * 1.3;
                const oval = Skia.XYWHRect(cx - rad, cy - rad, rad * 2, rad * 2);
                for (let pass = 0; pass < 2; pass++) {
                    const lw = pass === 0 ? 7 : 1.7;
                    let al = (pass === 0 ? 0.045 : 0.22) * ring * a * (1 + kick * 0.6);
                    if (al < 0) al = 0; else if (al > 1) al = 1;
                    ringPaint.setStrokeWidth(lw);
                    ringPaint.setColor(Skia.Color(`rgba(72,232,222,${al})`));
                    for (let s = 0; s < segs; s++) {
                        const a0 = rot + s * ((Math.PI * 2) / segs);
                        const sweepRad = ((Math.PI * 2) / segs) * (1 - gap);
                        canvas.drawArc(oval, a0 * DEG, sweepRad * DEG, false, ringPaint);
                    }
                }
            }

            // ── Ambient motes (positions are drifted in the frame callback).
            for (let i = 0; i < AMB; i++) {
                const y = ay[i];
                const tw = 0.4 + 0.6 * Math.abs(Math.sin(time * 0.6 + atw[i]));
                const ss = asz[i] * (1.6 + adep[i] * 2.2);
                const al = 0.10 * tw * (0.4 + adep[i] * 0.6);
                ambPaint.setColor(Skia.Color(`rgba(190,222,222,${al})`));
                canvas.drawCircle(ax[i] * W, y * H, ss, ambPaint);
            }

            // ── Particle sphere (one additive drawAtlas call).
            for (let i = 0; i < COUNT; i++) {
                const x = px[i] * cosY + pz[i] * sinY;
                const z0 = -px[i] * sinY + pz[i] * cosY;
                const y0 = py[i];
                const y = y0 * cosP - z0 * sinP;
                const z = y0 * sinP + z0 * cosP;

                let R = baseR * radius;
                R += Math.sin(time * 3.0 + phase[i] * 6.28) * ripple * eEff * baseR * 0.16;
                R += (warmth * eEff * 0.10 + kick * 0.18) * baseR;
                const asm = 1 - assemble;
                if (asm > 0.001) R += asm * (0.8 + seed[i] * 1.4) * baseR;
                if (disperse > 0.001) R += disperse * (0.4 + seed[i] * 0.9) * baseR * (0.5 + 0.5 * rOff[i]);

                const persp = focal / (focal - z);
                const sx = cx + x * R * persp;
                const sy = cy + y * R * persp;
                const depth = (z + 1) * 0.5;
                let psize = baseR * 0.052 * persp * (0.55 + 0.7 * depth);
                let op = (0.18 + 0.55 * depth) * bright;
                op *= Math.min(1, Math.max(0, assemble * 1.15 - seed[i] * 0.15));
                if (shimmer > 0) op *= 1 + Math.sin(time * 16 + phase[i] * 30) * shimmer * 0.5;
                if (scan > 0.02) {
                    const b = Math.max(0, 1 - Math.abs(x - sweep) / 0.16);
                    op *= 1 + b * scan * 1.4;
                    psize *= 1 + b * scan * 0.5;
                }
                op *= 1 + kick * 0.5 * warmth;
                if (op < 0) op = 0; else if (op > 1) op = 1;

                let rt = heat + warm[i] * warmth + eEff * 0.14 + kick * 0.15 * warmth;
                let idx = (rt * (K - 1)) | 0;
                if (idx < 0) idx = 0; else if (idx > K - 1) idx = K - 1;

                const scale = (2 * psize) / SP;
                dsts[i].set(scale, 0, sx - scale * (SP / 2), sy - scale * (SP / 2));
                srcsBuf[i] = rampRects[idx];
                const c = cols[i];
                c[0] = 1; c[1] = 1; c[2] = 1; c[3] = op;
            }

            if (atlas) {
                canvas.drawAtlas(atlas, srcsBuf, dsts, particlePaint, BlendMode.Modulate, cols);
            }

            // ── Processing scan-line.
            if (scan > 0.04) {
                const lx = cx + sweep * baseR;
                ringPaint.setStrokeWidth(2);
                ringPaint.setColor(Skia.Color(`rgba(120,255,235,${scan * 0.5})`));
                canvas.drawLine(lx, cy - baseR * 0.95, lx, cy + baseR * 0.95, ringPaint);
            }
        }, { width: W, height: H });
    }, [W, H]);

    return (
        <View style={[styles.wrap, { width: W, height: H }]} pointerEvents="none">
            <Canvas style={StyleSheet.absoluteFill}>
                <Picture picture={picture} />
            </Canvas>
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: { alignItems: 'center', justifyContent: 'center' },
});
