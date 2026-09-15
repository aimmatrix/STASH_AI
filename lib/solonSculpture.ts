/** Shared geometry for the native voice sculpture and its browser study. */
export type SolonVisualState = 'connecting' | 'listening' | 'processing' | 'speaking' | 'idle' | 'error';

export type SculpturePose = {
    openness: number;
    fold: number;
    tilt: number;
    speed: number;
    brightness: number;
    warmth: number;
    response: number;
}

export const SCULPTURE_POSES: Record<SolonVisualState, SculpturePose> = {
    connecting: { openness: 0.84, fold: 0.34, tilt: 0.55, speed: 0.28, brightness: 0.78, warmth: 0, response: 0.1 },
    // Listening answers the user's own voice: a visible nod, never a shout.
    listening: { openness: 1.08, fold: 0.22, tilt: 0.22, speed: 0.09, brightness: 1, warmth: 0, response: 0.34 },
    processing: { openness: 0.86, fold: 0.48, tilt: 0.68, speed: 0.42, brightness: 0.88, warmth: 0, response: 0.08 },
    speaking: { openness: 0.98, fold: 0.3, tilt: 0.32, speed: 0.13, brightness: 1.08, warmth: 0, response: 0.62 },
    idle: { openness: 0.94, fold: 0.18, tilt: 0.16, speed: 0, brightness: 0.58, warmth: 0, response: 0 },
    error: { openness: 0.88, fold: 0.12, tilt: -0.16, speed: 0, brightness: 0.76, warmth: 1, response: 0 },
};

const SEGMENTS = 128;
const STRIPS = 8;
const TAU = Math.PI * 2;
type Point3 = { x: number; y: number; z: number };

function surfacePoint(t: number, v: number, pose: SculpturePose, time: number, energy: number): Point3 {
    'worklet';
    // One continuous, three-lobed band. The centre remains empty in every pose.
    // Ignore the quiet floor of the synthetic speech envelope, then give the
    // remaining range enough travel to be legible on a phone-sized canvas.
    // A slight curve lifts quiet syllables into view without exaggerating loud ones.
    const voice = Math.pow(Math.max(0, (energy - 0.28) / 0.72), 0.8) * pose.response;
    const lobe = Math.cos(3 * t + time * 0.65);
    // Speaking expands the whole silhouette on a phrase, while this travelling
    // wave makes individual folds answer at slightly different moments. A slow
    // breath underneath keeps the band alive even at a steady voice level.
    const breath = 1 + 0.012 * Math.sin(time * 1.1);
    const phraseExpansion = breath + voice * 0.11;
    const speechWave = voice * (0.018 + 0.026 * Math.cos(3 * t - time * 2.8));
    const radius = (0.59 + 0.1 * lobe) * pose.openness * phraseExpansion + speechWave;
    const twist = 3 * t + 0.5 + pose.fold * 1.7;
    const width = 0.145 + pose.fold * 0.08 + voice * (0.018 + 0.04 * Math.sin(3 * t - time * 2.8));
    // A shallow convex cross-section catches a narrow satin highlight at the lip.
    const bevel = 0.038 * (1 - v * v);
    const radial = radius + v * width * Math.cos(twist) + bevel * Math.sin(twist);
    return {
        x: radial * Math.cos(t),
        y: radial * Math.sin(t),
        z: pose.fold * Math.sin(3 * t) + voice * 0.045 * Math.sin(3 * t - time * 2.8) + v * width * Math.sin(twist) - bevel * Math.cos(twist),
    };
}

function rotate(p: Point3, tilt: number, turn: number): Point3 {
    'worklet';
    const y = p.y * Math.cos(tilt) - p.z * Math.sin(tilt);
    const z = p.y * Math.sin(tilt) + p.z * Math.cos(tilt);
    return { x: p.x * Math.cos(turn) - y * Math.sin(turn), y: p.x * Math.sin(turn) + y * Math.cos(turn), z };
}

export function buildSculptureMesh(size: number, time: number, turn: number, pose: SculpturePose, energy: number) {
    'worklet';
    const level = Number.isFinite(energy) ? Math.max(0, Math.min(1, energy)) : 0;
    const vertices: { x: number; y: number }[] = [];
    const colors: string[] = [];
    const depths: number[] = [];
    const faces: { depth: number; a: number; b: number; c: number; d: number }[] = [];
    const tilt = pose.tilt + Math.sin(time * 0.45) * 0.045;
    const voice = Math.pow(Math.max(0, (level - 0.28) / 0.72), 0.8) * pose.response;

    for (let i = 0; i <= SEGMENTS; i++) {
        // Reuse t=0 at the seam to avoid a hairline from floating point drift.
        const t = (i % SEGMENTS) / SEGMENTS * TAU;
        for (let j = 0; j <= STRIPS; j++) {
            const v = j / STRIPS * 2 - 1;
            const p = rotate(surfacePoint(t, v, pose, time, level), tilt, turn);
            const along = rotate(surfacePoint(t + 0.001, v, pose, time, level), tilt, turn);
            const across = rotate(surfacePoint(t, v + 0.001, pose, time, level), tilt, turn);
            const ax = along.x - p.x, ay = along.y - p.y, az = along.z - p.z;
            const bx = across.x - p.x, by = across.y - p.y, bz = across.z - p.z;
            let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
            const length = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
            const side = nz < 0 ? -1 : 1;
            nx = nx / length * side; ny = ny / length * side; nz = nz / length * side;
            const diffuse = Math.max(0, -nx * 0.36 - ny * 0.58 + nz * 0.73);
            // Key light top-left, a cool fill from the lower right so the far
            // folds keep their form, and a fresnel rim that lifts the edges.
            const fill = Math.max(0, nx * 0.42 + ny * 0.3 + nz * 0.5) * 0.14;
            const specular = Math.pow(Math.max(0, -nx * 0.22 - ny * 0.36 + nz * 0.907), 18);
            const rim = Math.pow(1 - nz, 3) * 0.18;
            // The surface glows a touch brighter and glossier as the voice rises.
            const light = (0.2 + diffuse * 0.7 + fill + rim + voice * 0.08) * pose.brightness;
            const shine = specular * (0.56 + voice * 0.3) * pose.brightness;
            const warm = pose.warmth;
            const r = Math.round(Math.min(255, (12 + warm * 153) * light + 174 * shine));
            const g = Math.round(Math.min(255, (192 - warm * 62) * light + 232 * shine));
            const b = Math.round(Math.min(255, (142 - warm * 70) * light + 218 * shine));
            const perspective = 3.8 / (3.8 - p.z);
            // Leave a slim safety margin for the full speaking expansion at
            // every rotation angle; highlights should never clip at the canvas.
            vertices.push({ x: size * (0.5 + p.x * perspective * 0.44), y: size * (0.49 + p.y * perspective * 0.44) });
            colors.push(`rgb(${r},${g},${b})`);
            depths.push(p.z);
        }
    }
    for (let i = 0; i < SEGMENTS; i++) {
        for (let j = 0; j < STRIPS; j++) {
            const a = i * (STRIPS + 1) + j, b = a + STRIPS + 1, c = b + 1, d = a + 1;
            faces.push({ depth: (depths[a] + depths[b] + depths[c] + depths[d]) / 4, a, b, c, d });
        }
    }
    // Painter's order gives the folded band real front/back occlusion in one draw.
    faces.sort((a, b) => a.depth - b.depth);
    const indices: number[] = [];
    for (const face of faces) indices.push(face.a, face.b, face.c, face.a, face.c, face.d);
    return { vertices, colors, indices };
}
