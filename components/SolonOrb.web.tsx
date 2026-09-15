import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { buildSculptureMesh, SCULPTURE_POSES, type SculpturePose, type SolonVisualState } from '../lib/solonSculpture';
import { createSculptureRenderer } from '../lib/solonSculptureCanvas';
import type { SolonOrbProps } from './SolonOrb';

export type { SolonOrbProps } from './SolonOrb';
export type OrbState = SolonVisualState;

/** WebGL keeps the web call independent of a separately hosted CanvasKit WASM. */
function SolonOrbWeb({ state = 'listening', energy = 0, size = 240, reduceMotion = false }: SolonOrbProps) {
    const canvas = useRef<HTMLCanvasElement>(null);
    const [ready, setReady] = useState(false);
    const input = useRef({ state, energy, reduceMotion });
    useEffect(() => { input.current = { state, energy, reduceMotion }; }, [state, energy, reduceMotion]);

    useEffect(() => {
        if (!canvas.current) return;
        const renderer = createSculptureRenderer(canvas.current);
        // A static SVG retains the state silhouette when WebGL is unavailable.
        if (!renderer) return;
        setReady(true);
        const media = window.matchMedia('(prefers-reduced-motion: reduce)');
        const pose = { ...SCULPTURE_POSES[input.current.state] };
        let from = { ...pose };
        let currentState = input.current.state, progress = 1, last = 0, time = 0, turn = -0.35, level = 0, frame = 0;
        function draw(now: number) {
            frame = requestAnimationFrame(draw);
            if (document.hidden) { last = now; return; }
            if (now - last < 1000 / 60) return;
            const dt = Math.min((now - last) / 1000, 0.064);
            last = now;
            const next = input.current;
            const still = next.reduceMotion || media.matches;
            if (next.state !== currentState) { from = { ...pose }; currentState = next.state; progress = 0; }
            progress = Math.min(1, progress + dt / 0.56);
            const t = still ? 1 : progress < 0.5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2;
            const target = SCULPTURE_POSES[currentState];
            for (const key of Object.keys(target) as (keyof SculpturePose)[]) pose[key] = from[key] + (target[key] - from[key]) * t;
            if (!still && currentState !== 'idle' && currentState !== 'error') { time += dt; turn += dt * pose.speed; }
            const safeEnergy = Number.isFinite(next.energy) ? Math.max(0, Math.min(1, next.energy)) : 0;
            // Fast attack, slow release: matches the native orb's voice meter.
            level = still ? 0 : level + (safeEnergy - level) * Math.min(1, dt / (safeEnergy > level ? 0.07 : 0.26));
            renderer!.draw(buildSculptureMesh(1, time, turn, pose, level));
        }
        frame = requestAnimationFrame(draw);
        return () => { cancelAnimationFrame(frame); renderer.dispose(); };
    }, []);

    const fallback = useMemo(() => buildSculptureMesh(1, 0, -0.35, SCULPTURE_POSES[state], 0), [state]);
    return (
        <div aria-hidden="true" style={{ width: size, height: size, position: 'relative', pointerEvents: 'none', background: 'radial-gradient(circle, #10b98120, #10b98100 70%)' }}>
            <canvas ref={canvas} style={{ position: 'absolute', width: '100%', height: '100%' }} />
            {!ready && (
                <svg viewBox="0 0 1 1" width={size} height={size}>
                    {Array.from({ length: fallback.indices.length / 3 }, (_, i) => {
                        const ids = fallback.indices.slice(i * 3, i * 3 + 3);
                        return <polygon key={i} points={ids.map(index => `${fallback.vertices[index].x},${fallback.vertices[index].y}`).join(' ')} fill={fallback.colors[ids[0]]} />;
                    })}
                </svg>
            )}
        </div>
    );
}

export const SolonOrb = memo(SolonOrbWeb);
SolonOrb.displayName = 'SolonOrb';
export default SolonOrb;
