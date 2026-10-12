/*
 * GENERATED FILE. DO NOT EDIT.
 * Regenerate with: node scripts/site/build-site-bundles.js
 *
 * The Stash app's Solon orb geometry for the website: window.StashSolonOrb.
 * Same lib file the call screen draws from, transpiled unchanged, so the
 * site's orb is the app's orb. Edit the lib file, then regenerate.
 *
 * Sources:
 *   lib/solonSculpture.ts
 */
(function (root) {
"use strict";
var defs = {
"lib/solonSculpture": function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SCULPTURE_POSES = void 0;
exports.buildSculptureMesh = buildSculptureMesh;
exports.SCULPTURE_POSES = {
    connecting: { openness: 0.84, fold: 0.34, tilt: 0.55, speed: 0.28, brightness: 0.78, warmth: 0, response: 0.1 },
    listening: { openness: 1.08, fold: 0.22, tilt: 0.22, speed: 0.09, brightness: 1, warmth: 0, response: 0.34 },
    processing: { openness: 0.86, fold: 0.48, tilt: 0.68, speed: 0.42, brightness: 0.88, warmth: 0, response: 0.08 },
    speaking: { openness: 0.98, fold: 0.3, tilt: 0.32, speed: 0.13, brightness: 1.08, warmth: 0, response: 0.62 },
    idle: { openness: 0.94, fold: 0.18, tilt: 0.16, speed: 0, brightness: 0.58, warmth: 0, response: 0 },
    error: { openness: 0.88, fold: 0.12, tilt: -0.16, speed: 0, brightness: 0.76, warmth: 1, response: 0 },
};
const SEGMENTS = 128;
const STRIPS = 8;
const TAU = Math.PI * 2;
function surfacePoint(t, v, pose, time, energy) {
    'worklet';
    const voice = Math.pow(Math.max(0, (energy - 0.28) / 0.72), 0.8) * pose.response;
    const lobe = Math.cos(3 * t + time * 0.65);
    const breath = 1 + 0.012 * Math.sin(time * 1.1);
    const phraseExpansion = breath + voice * 0.11;
    const speechWave = voice * (0.018 + 0.026 * Math.cos(3 * t - time * 2.8));
    const radius = (0.59 + 0.1 * lobe) * pose.openness * phraseExpansion + speechWave;
    const twist = 3 * t + 0.5 + pose.fold * 1.7;
    const width = 0.145 + pose.fold * 0.08 + voice * (0.018 + 0.04 * Math.sin(3 * t - time * 2.8));
    const bevel = 0.038 * (1 - v * v);
    const radial = radius + v * width * Math.cos(twist) + bevel * Math.sin(twist);
    return {
        x: radial * Math.cos(t),
        y: radial * Math.sin(t),
        z: pose.fold * Math.sin(3 * t) + voice * 0.045 * Math.sin(3 * t - time * 2.8) + v * width * Math.sin(twist) - bevel * Math.cos(twist),
    };
}
function rotate(p, tilt, turn) {
    'worklet';
    const y = p.y * Math.cos(tilt) - p.z * Math.sin(tilt);
    const z = p.y * Math.sin(tilt) + p.z * Math.cos(tilt);
    return { x: p.x * Math.cos(turn) - y * Math.sin(turn), y: p.x * Math.sin(turn) + y * Math.cos(turn), z };
}
function buildSculptureMesh(size, time, turn, pose, energy) {
    'worklet';
    const level = Number.isFinite(energy) ? Math.max(0, Math.min(1, energy)) : 0;
    const vertices = [];
    const colors = [];
    const depths = [];
    const faces = [];
    const tilt = pose.tilt + Math.sin(time * 0.45) * 0.045;
    const voice = Math.pow(Math.max(0, (level - 0.28) / 0.72), 0.8) * pose.response;
    for (let i = 0; i <= SEGMENTS; i++) {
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
            nx = nx / length * side;
            ny = ny / length * side;
            nz = nz / length * side;
            const diffuse = Math.max(0, -nx * 0.36 - ny * 0.58 + nz * 0.73);
            const fill = Math.max(0, nx * 0.42 + ny * 0.3 + nz * 0.5) * 0.14;
            const specular = Math.pow(Math.max(0, -nx * 0.22 - ny * 0.36 + nz * 0.907), 18);
            const rim = Math.pow(1 - nz, 3) * 0.18;
            const light = (0.2 + diffuse * 0.7 + fill + rim + voice * 0.08) * pose.brightness;
            const shine = specular * (0.56 + voice * 0.3) * pose.brightness;
            const warm = pose.warmth;
            const r = Math.round(Math.min(255, (12 + warm * 153) * light + 174 * shine));
            const g = Math.round(Math.min(255, (192 - warm * 62) * light + 232 * shine));
            const b = Math.round(Math.min(255, (142 - warm * 70) * light + 218 * shine));
            const perspective = 3.8 / (3.8 - p.z);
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
    faces.sort((a, b) => a.depth - b.depth);
    const indices = [];
    for (const face of faces)
        indices.push(face.a, face.b, face.c, face.a, face.c, face.d);
    return { vertices, colors, indices };
}
}
};
var cache = {};
function resolve(fromId, spec) {
    if (spec.charAt(0) !== ".") throw new Error("Only relative requires are bundled: " + spec);
    var parts = fromId.split("/");
    parts.pop();
    spec.split("/").forEach(function (seg) {
        if (seg === "" || seg === ".") return;
        if (seg === "..") parts.pop(); else parts.push(seg);
    });
    return parts.join("/");
}
function load(id) {
    var hit = cache[id];
    if (hit) return hit.exports;
    var def = defs[id];
    if (!def) throw new Error("Module not bundled: " + id);
    var mod = { exports: {} };
    cache[id] = mod;
    def.call(mod.exports, mod, mod.exports, function (spec) { return load(resolve(id, spec)); });
    return mod.exports;
}
var sculpture = load("lib/solonSculpture");

root.StashSolonOrb = {
    // buildSculptureMesh(size, time, turn, pose, energy) -> { vertices, colors, indices }
    buildSculptureMesh: sculpture.buildSculptureMesh,
    // Per-state pose targets (connecting, listening, processing, speaking, idle, error).
    POSES: sculpture.SCULPTURE_POSES
};
})(typeof window !== "undefined" ? window : globalThis);
