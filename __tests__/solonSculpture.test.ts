import { buildSculptureMesh, SCULPTURE_POSES, type SolonVisualState } from '../lib/solonSculpture';

const states = Object.keys(SCULPTURE_POSES) as SolonVisualState[];

describe('Solon ribbon geometry', () => {
    test.each(states)('%s stays inside its canvas throughout a rotation at full voice', state => {
        for (let step = 0; step < 12; step++) {
            const mesh = buildSculptureMesh(240, step * 2, step * Math.PI / 6, SCULPTURE_POSES[state], 1);
            expect(mesh.colors).toHaveLength(mesh.vertices.length);
            expect(mesh.indices.length % 3).toBe(0);
            expect(mesh.indices.every(i => Number.isInteger(i) && i >= 0 && i < mesh.vertices.length)).toBe(true);
            expect(mesh.vertices.every(p => Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 0 && p.x <= 240 && p.y >= 0 && p.y <= 240)).toBe(true);
            expect(mesh.colors.every(color => /^rgb\(\d+,\d+,\d+\)$/.test(color))).toBe(true);
        }
    });

    it('closes the ribbon seam with identical positions and lighting', () => {
        for (const state of states) {
            const mesh = buildSculptureMesh(240, 4, 0.8, SCULPTURE_POSES[state], 0.5);
            expect(mesh.vertices.slice(-9)).toEqual(mesh.vertices.slice(0, 9));
            expect(mesh.colors.slice(-9)).toEqual(mesh.colors.slice(0, 9));
        }
    });

    it('contains invalid and out-of-range voice meter samples', () => {
        const mesh = (energy: number) => buildSculptureMesh(240, 0, 0, SCULPTURE_POSES.speaking, energy);
        expect(mesh(NaN)).toEqual(mesh(0));
        expect(mesh(Infinity)).toEqual(mesh(0));
        expect(mesh(-2)).toEqual(mesh(0));
        expect(mesh(8)).toEqual(mesh(1));
    });
});
