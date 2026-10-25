/**
 * react-native-svg recycles its native Path views. A Path that carried a
 * `transform` hands it to the next Path that reuses the view, so Shifu's
 * wrinkle lines (no transform of their own) were drawn through two of Solon's
 * rotated laurel leaves: stray tan dashes floating by his hat, only on a
 * freshly launched app and only after switching characters. Rotations in the
 * character art are baked into the path data instead; wrap shapes in a <G>
 * if one ever needs a real transform.
 */
import fs from 'fs';
import path from 'path';

const ROOT = path.join(__dirname, '..');
const ART_DIR = path.join(ROOT, 'components', 'solonAvatar');
const FILES = [
    'components/SolonCharacterAvatar.tsx',
    ...fs.readdirSync(ART_DIR).filter(f => f.endsWith('.tsx') || f.endsWith('.ts')).map(f => `components/solonAvatar/${f}`),
];

// An opening <Path ...> tag whose props include transform=.
const PATH_WITH_TRANSFORM = /<Path\b[^>]*?\btransform=/;

describe('Solon character art', () => {
    it('detects the pattern it forbids', () => {
        expect(PATH_WITH_TRANSFORM.test('<Path d={leaf} transform="rotate(-62 80 80)" />')).toBe(true);
        expect(PATH_WITH_TRANSFORM.test('<Path\n  d="M0 0"\n  transform="translate(1 2)"\n/>')).toBe(true);
        expect(PATH_WITH_TRANSFORM.test('<G transform="translate(1 2)"><Path d="M0 0" /></G>')).toBe(false);
    });

    it.each(FILES)('%s has no <Path> carrying a transform', (file) => {
        const source = fs.readFileSync(path.join(ROOT, file), 'utf8');
        expect(PATH_WITH_TRANSFORM.test(source)).toBe(false);
    });
});
