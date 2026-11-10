/**
 * Native splash (2.3.6). It used to show the opaque square app icon edge to edge
 * on the navy background, so the icon's own dark-teal square read as a box with a
 * visible edge in release builds too (not a dev-build artefact). The splash image
 * is now the rounded icon tile on a transparent canvas, sized like the animated
 * splash's first frame.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { inflateSync } from 'zlib';

const root = join(__dirname, '..');
const appJson = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8')) as {
    expo: { splash: { image: string; backgroundColor: string; resizeMode: string } };
};

/** PNG IHDR: width/height at 16/20, colour type at 25 (6 = RGBA). */
function pngInfo(path: string) {
    const buf = readFileSync(path);
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), colourType: buf[25] };
}

/**
 * Alpha of the top-left pixel. Row 0's first pixel has no left or upper
 * neighbour, so every PNG filter stores it raw: byte 0 is the filter type, then
 * R, G, B(, A). An opaque RGB image reports 255.
 */
function topLeftAlpha(path: string): number {
    const buf = readFileSync(path);
    const idat: Buffer[] = [];
    for (let at = 8; at < buf.length;) {
        const len = buf.readUInt32BE(at);
        const type = buf.toString('ascii', at + 4, at + 8);
        if (type === 'IDAT') idat.push(buf.subarray(at + 8, at + 8 + len));
        at += 12 + len;
    }
    const raw = inflateSync(Buffer.concat(idat));
    return buf[25] === 6 ? raw[4] : 255;
}

describe('native splash', () => {
    const { splash } = appJson.expo;

    it('uses the transparent tile image on the app navy, not the opaque square icon', () => {
        expect(splash.image).toBe('./assets/images/splash-tile.png');
        expect(splash.image).not.toBe('./assets/images/icon.png');
        expect(splash.backgroundColor).toBe('#111827');
        expect(splash.resizeMode).toBe('contain');
    });

    it('is a square RGBA PNG, so everything outside the tile shows the navy', () => {
        const info = pngInfo(join(root, splash.image));
        expect(info.width).toBe(info.height);
        expect(info.colourType).toBe(6);
        expect(topLeftAlpha(join(root, splash.image))).toBe(0);
        // The old splash image: an opaque square, which is what drew the box.
        expect(topLeftAlpha(join(root, 'assets/images/icon.png'))).toBe(255);
    });
});
