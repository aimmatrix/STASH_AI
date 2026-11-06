// act.once and act.beat are helpers on the shared action state. A sequence that reuses either name
// for its own data replaces the helper, and the next action to call it kills the render loop.
import { readFileSync } from 'fs';
import { join } from 'path';

const scene = readFileSync(join(__dirname, '..', 'stash-pet/scene.js'), 'utf8');

describe('Stash scene action helpers', () => {
    it.each(['once', 'beat'])('nothing reassigns act.%s', (name) => {
        const writes = scene.match(new RegExp(`\\bact\\.${name}\\s*(\\+|-)?=(?!=)`, 'g')) ?? [];
        expect(writes).toHaveLength(1); // the definition itself
    });
});
