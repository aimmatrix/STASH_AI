// Hardening round 6 X item 7 (review UX-11): a receipt photo from an iPhone arrives as HEIC; it was refused. It is now turned into a PNG
// in memory (media/heic.ts, libheif-js) before the vision read. A HEIC that will not convert is still refused with the usual line.
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { fetchMedia, sniffImageType } from '../src/media/fetch';
import { heicToPng, isHeic, encodePng } from '../src/media/heic';

/** 64 x 40, left half red, right half blue (made with macOS sips from a bitmap). */
const HEIC = new Uint8Array(readFileSync(new URL('./fixtures/media/two-colour.heic', import.meta.url)));
const LOOP_URL = 'https://firebasestorage.googleapis.com/v0/b/loop/o/receipt.heic';

/** Width, height and the RGB of pixel (x, y) of an 8-bit RGB PNG with Sub-filtered rows (what encodePng writes). */
function readPng(png: Uint8Array): { w: number; h: number; at: (x: number, y: number) => number[] } {
  const dv = new DataView(png.buffer, png.byteOffset);
  const w = dv.getUint32(16);
  const h = dv.getUint32(20);
  const idatLen = dv.getUint32(33);
  const raw = inflateSync(png.subarray(41, 41 + idatLen));
  const stride = w * 3;
  const rows: Uint8Array[] = [];
  for (let y = 0; y < h; y += 1) {
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const out = new Uint8Array(stride);
    for (let i = 0; i < stride; i += 1) out[i] = (line[i] + (i >= 3 ? out[i - 3] : 0)) & 0xff;
    rows.push(out);
  }
  return { w, h, at: (x, y) => [...rows[y].subarray(x * 3, x * 3 + 3)] };
}

const fetchOf = (bytes: Uint8Array, type: string) => (async () => new Response(bytes as unknown as BodyInit, { status: 200, headers: { 'content-type': type } })) as unknown as typeof fetch;

describe('round 6 X item 7: HEIC photos', () => {
  it('a HEIC is told by its bytes', () => {
    expect(isHeic(HEIC)).toBe(true);
    expect(sniffImageType(HEIC)).toBeNull(); // still never sent to a model as it is
  });

  it('is turned into a PNG with the same picture', async () => {
    const png = await heicToPng(HEIC, { maxBytes: 5 * 1024 * 1024 });
    expect(png).not.toBeNull();
    expect(sniffImageType(png!)).toBe('image/png');
    const p = readPng(png!);
    expect([p.w, p.h]).toEqual([64, 40]);
    const [r1, , b1] = p.at(4, 20);
    const [r2, , b2] = p.at(60, 20);
    expect(r1).toBeGreaterThan(200); expect(b1).toBeLessThan(60); // red on the left
    expect(b2).toBeGreaterThan(200); expect(r2).toBeLessThan(60); // blue on the right
  });

  it('is scaled down to the longest side asked for', async () => {
    const p = readPng((await heicToPng(HEIC, { maxBytes: 5 * 1024 * 1024, maxSide: 32 }))!);
    expect([p.w, p.h]).toEqual([32, 20]);
  });

  it('a LoopMessage HEIC attachment is fetched and handed on as a PNG', async () => {
    const out = await fetchMedia([{ url: LOOP_URL, contentType: 'image/heic' }], { provider: 'loopmessage', fetchImpl: fetchOf(HEIC, 'image/heic') });
    expect(out.refused).toEqual([]);
    expect(out.images).toHaveLength(1);
    expect(out.images[0].contentType).toBe('image/png');
    expect(sniffImageType(out.images[0].bytes)).toBe('image/png');
  });

  it('a HEIC that will not decode, or that is too big as a PNG, is refused as before', async () => {
    const broken = new Uint8Array([0, 0, 0, 0x18, ...Buffer.from('ftypheic'), 0, 0, 0, 0, 1, 2, 3, 4]);
    expect(await heicToPng(broken, { maxBytes: 5_000_000 })).toBeNull();
    expect((await fetchMedia([{ url: LOOP_URL, contentType: 'image/heic' }], { provider: 'loopmessage', fetchImpl: fetchOf(broken, 'image/heic') })).refused).toEqual([{ index: 0, why: 'type' }]);
    expect(await heicToPng(HEIC, { maxBytes: 10 })).toBeNull();
    expect(await heicToPng(new Uint8Array([0xff, 0xd8, 0xff, 0, 0, 0, 0, 0, 0, 0, 0, 0]), { maxBytes: 5_000_000 })).toBeNull();
  });

  it('the PNG writer makes a file the PNG reader reads back', () => {
    const p = readPng(encodePng(Uint8Array.from([10, 20, 30, 40, 50, 60]), 2, 1));
    expect([p.at(0, 0), p.at(1, 0)]).toEqual([[10, 20, 30], [40, 50, 60]]);
  });
});
