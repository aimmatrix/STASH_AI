// Hardening round 6 X item 7 (review UX-11): an iPhone sends a receipt photo as HEIC, which no model reads. It is turned into a PNG here,
// in memory, before the vision read; nothing is written anywhere. The decoder is libheif-js (libheif built to WebAssembly: no native
// build step), loaded the first time a HEIC arrives. The PNG is made with node:zlib, so no image encoder is added.
//
// FAIL-SAFE: anything odd (not HEIC, a broken file, a picture past MAX_PIXELS, a decode error) is null, and the caller refuses the photo
// with its usual "send a screenshot" line. The picture is scaled down to MAX_SIDE on its long side (a receipt needs no more), and again
// until the PNG fits under the byte cap.
import { createRequire } from 'node:module';
import { deflateSync } from 'node:zlib';

/** The longest side the PNG is sent at. */
export const HEIC_MAX_SIDE = 2000;
/** A HEIC wider x taller than this is not decoded (a small file can claim a huge picture). */
export const HEIC_MAX_PIXELS = 50_000_000;

/** The HEIF brands an iPhone (and other cameras) write: 'ftyp' at byte 4, the brand at byte 8. */
const HEIC_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs', 'mif1', 'msf1']);

/** Do the first bytes say HEIC / HEIF? (12 bytes are enough.) */
export function isHeic(b: Uint8Array): boolean {
  if (b.length < 12) return false;
  const ascii = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  return ascii(4, 8) === 'ftyp' && HEIC_BRANDS.has(ascii(8, 12));
}

interface HeifImage {
  get_width(): number;
  get_height(): number;
  display(target: { data: Uint8ClampedArray; width: number; height: number }, done: (out: { data: Uint8ClampedArray } | null) => void): void;
  free?: () => void;
}
interface LibHeif { HeifDecoder: new () => { decode(bytes: Uint8Array): HeifImage[] } }

let lib: LibHeif | null = null;
function libheif(): LibHeif {
  if (!lib) lib = createRequire(import.meta.url)('libheif-js/wasm-bundle') as LibHeif;
  return lib;
}

/** A HEIC picture as PNG bytes, or null (see FAIL-SAFE above). Only the first picture in the file is read. */
export async function heicToPng(bytes: Uint8Array, o: { maxBytes: number; maxSide?: number }): Promise<Uint8Array | null> {
  if (!isHeic(bytes)) return null;
  let images: HeifImage[] = [];
  try {
    images = new (libheif().HeifDecoder)().decode(bytes);
    const image = images[0];
    if (!image) return null;
    const width = image.get_width();
    const height = image.get_height();
    if (!(width > 0 && height > 0) || width * height > HEIC_MAX_PIXELS) return null;
    const rgba = await new Promise<Uint8ClampedArray | null>((resolve) => {
      image.display({ data: new Uint8ClampedArray(width * height * 4), width, height }, (out) => resolve(out?.data ?? null));
    });
    if (!rgba) return null;
    let side = Math.min(o.maxSide ?? HEIC_MAX_SIDE, Math.max(width, height));
    for (let tries = 0; tries < 6 && (tries === 0 || side >= 64); tries += 1) { // (shrinking stops at 64 pixels)
      const scale = side / Math.max(width, height);
      const w = Math.max(1, Math.round(width * scale));
      const h = Math.max(1, Math.round(height * scale));
      const png = encodePng(scaleDown(rgba, width, height, w, h), w, h);
      if (png.byteLength <= o.maxBytes) return png;
      side = Math.floor(side * 0.7);
    }
    return null;
  } catch {
    return null;
  } finally {
    for (const im of images) { try { im.free?.(); } catch { /* already gone */ } }
  }
}

/** RGBA to RGB at w x h (box average over each target pixel's source area; the same size just drops alpha). */
function scaleDown(src: Uint8ClampedArray, sw: number, sh: number, w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y += 1) {
    const y0 = Math.floor((y * sh) / h);
    const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * sh) / h));
    for (let x = 0; x < w; x += 1) {
      const x0 = Math.floor((x * sw) / w);
      const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * sw) / w));
      let r = 0; let g = 0; let b = 0; let n = 0;
      for (let yy = y0; yy < y1; yy += 1) {
        let i = (yy * sw + x0) * 4;
        for (let xx = x0; xx < x1; xx += 1, i += 4) { r += src[i]; g += src[i + 1]; b += src[i + 2]; n += 1; }
      }
      const o = (y * w + x) * 3;
      out[o] = Math.round(r / n); out[o + 1] = Math.round(g / n); out[o + 2] = Math.round(b / n);
    }
  }
  return out;
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(parts: Uint8Array[]): number {
  let c = 0xffffffff;
  for (const p of parts) for (let i = 0; i < p.length; i += 1) c = CRC_TABLE[(c ^ p[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const head = new Uint8Array(8);
  new DataView(head.buffer).setUint32(0, data.length);
  head.set(Buffer.from(type, 'ascii'), 4);
  const tail = new Uint8Array(4);
  new DataView(tail.buffer).setUint32(0, crc32([head.subarray(4), data]));
  return Buffer.concat([head, data, tail]);
}

/** An 8-bit RGB PNG (each row with the "Sub" filter, which suits photos). */
export function encodePng(rgb: Uint8Array, w: number, h: number): Uint8Array {
  const stride = w * 3;
  const raw = new Uint8Array((stride + 1) * h);
  for (let y = 0; y < h; y += 1) {
    const at = y * (stride + 1);
    raw[at] = 1; // Sub
    for (let i = 0; i < stride; i += 1) {
      const v = rgb[y * stride + i];
      raw[at + 1 + i] = (v - (i >= 3 ? rgb[y * stride + i - 3] : 0)) & 0xff;
    }
  }
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w); dv.setUint32(4, h);
  ihdr[8] = 8; ihdr[9] = 2; // 8 bits, RGB
  const sig = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return new Uint8Array(Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 6 })), chunk('IEND', new Uint8Array(0))]));
}
