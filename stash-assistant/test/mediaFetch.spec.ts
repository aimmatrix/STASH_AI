// Task 9.4: fetching pictures safely (media/fetch.ts). Every fetch is a fake; nothing reaches the network.
import { describe, expect, it } from 'vitest';
import {
  MAX_IMAGES, MAX_IMAGE_BYTES, decodeSimImage, declaredUnsupported, fetchMedia, hostAllowed, sniffImageType,
} from '../src/media/fetch';
import { twilioMedia, twilioMediaAuth } from '../src/transport/twilio';
import { loopAttachments, parseLoopWebhook } from '../src/transport/loopmessage';

export const JPEG = (extra = 'STASH-PIXELS-7f3a9c') => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...Buffer.from(extra), 0xff, 0xd9]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
const WEBP = new Uint8Array([...Buffer.from('RIFF'), 1, 0, 0, 0, ...Buffer.from('WEBPVP8 ')]);
const HEIC = new Uint8Array([0, 0, 0, 0x18, ...Buffer.from('ftypheic'), 0, 0, 0, 0]);

const TWILIO_URL = 'https://api.twilio.com/2010-04-01/Accounts/ACtest/Messages/MM1/Media/ME1';
const AUTH = twilioMediaAuth({ accountSid: 'ACtest', authToken: 'tok', from: '+14155238886' });

interface Call { url: string; init: RequestInit }
function fakeFetch(respond: (url: string, init: RequestInit, n: number) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const fn = (async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input);
    calls.push({ url, init });
    return respond(url, init, calls.length);
  }) as typeof fetch;
  return { fn, calls };
}
const image = (bytes: Uint8Array, type = 'image/jpeg') => new Response(bytes as unknown as BodyInit, { status: 200, headers: { 'content-type': type } });
const redirect = (to: string, status = 302) => new Response(null, { status, headers: { location: to } });
const headerOf = (c: Call, name: string) => new Headers(c.init.headers).get(name);

describe('sniffImageType: the bytes decide, not the header', () => {
  it('knows JPEG, PNG and WebP and nothing else', () => {
    expect(sniffImageType(JPEG())).toBe('image/jpeg');
    expect(sniffImageType(PNG)).toBe('image/png');
    expect(sniffImageType(WEBP)).toBe('image/webp');
    expect(sniffImageType(HEIC)).toBeNull();
    expect(sniffImageType(new Uint8Array(Buffer.from('%PDF-1.7 hello')))).toBeNull();
    expect(sniffImageType(new Uint8Array([0xff, 0xd8]))).toBeNull();
  });
  it('a declared type that is plainly something else is refused before any download; unknown ones are left to the bytes', () => {
    for (const t of ['video/mp4', 'audio/ogg', 'application/pdf', 'image/gif', 'text/vcard']) expect(declaredUnsupported(t)).toBe(true);
    // Round 6 X item 7: a HEIC is now fetched and converted (media/heic.ts), so 'image/heic' and 'image/heif' are left to the bytes.
    for (const t of ['', 'unknown', 'application/octet-stream', 'image/jpeg', 'image/png; charset=x', 'IMAGE/WEBP', 'image/heic', 'image/heif', undefined]) expect(declaredUnsupported(t)).toBe(false);
  });
});

describe('hostAllowed', () => {
  it('https only, on the provider list only', () => {
    expect(hostAllowed('twilio', TWILIO_URL).ok).toBe(true);
    expect(hostAllowed('twilio', 'https://media.twiliocdn.com/x').ok).toBe(true);
    expect(hostAllowed('twilio', 'http://api.twilio.com/x')).toEqual({ ok: false, why: 'not_https' });
    expect(hostAllowed('twilio', 'https://api.twilio.com.evil.test/x')).toEqual({ ok: false, why: 'host' });
    expect(hostAllowed('twilio', 'https://evil.test/api.twilio.com')).toEqual({ ok: false, why: 'host' });
    expect(hostAllowed('twilio', 'https://user:pw@api.twilio.com/x')).toEqual({ ok: false, why: 'host' });
    expect(hostAllowed('twilio', 'https://api.twilio.com:8443/x')).toEqual({ ok: false, why: 'host' });
    expect(hostAllowed('twilio', 'data:image/jpeg;base64,/9j/')).toEqual({ ok: false, why: 'not_https' });
    expect(hostAllowed('loopmessage', 'https://cdn.loopmessage.com/a.jpg').ok).toBe(true);
    expect(hostAllowed('loopmessage', 'https://loopmessage.com.evil.test/a.jpg')).toEqual({ ok: false, why: 'host' });
    expect(hostAllowed('loopmessage', TWILIO_URL)).toEqual({ ok: false, why: 'host' }); // per provider
    // 16 Nov 2026: LoopMessage's attachments are on Firebase Storage (exact host only; Twilio may not use it)
    expect(hostAllowed('loopmessage', 'https://firebasestorage.googleapis.com/v0/b/x/o/a.jpg?alt=media').ok).toBe(true);
    expect(hostAllowed('loopmessage', 'https://firebasestorage.googleapis.com.evil.test/a.jpg')).toEqual({ ok: false, why: 'host' });
    expect(hostAllowed('twilio', 'https://firebasestorage.googleapis.com/v0/b/x/o/a.jpg')).toEqual({ ok: false, why: 'host' });
  });
});

describe('fetchMedia', () => {
  it('reads a Twilio picture into memory, with basic auth to api.twilio.com only, following a redirect on the list', async () => {
    const f = fakeFetch((url) => (url.startsWith('https://api.twilio.com/') ? redirect('https://media.twiliocdn.com/abc?sig=1', 307) : image(JPEG(), 'application/octet-stream')));
    const r = await fetchMedia([{ url: TWILIO_URL, contentType: 'image/jpeg' }], { provider: 'twilio', fetchImpl: f.fn, auth: AUTH });
    expect(r.refused).toEqual([]);
    expect(r.images).toHaveLength(1);
    expect(r.images[0].contentType).toBe('image/jpeg');
    expect(Array.from(r.images[0].bytes)).toEqual(Array.from(JPEG()));
    expect(f.calls.map((c) => c.url)).toEqual([TWILIO_URL, 'https://media.twiliocdn.com/abc?sig=1']);
    expect(headerOf(f.calls[0], 'authorization')).toBe(AUTH);
    expect(headerOf(f.calls[1], 'authorization')).toBeNull(); // the credentials never leave Twilio's own API host
    expect(f.calls.every((c) => c.init.redirect === 'manual')).toBe(true);
  });

  it('refuses a URL on another host without fetching it', async () => {
    const f = fakeFetch(() => image(JPEG()));
    const r = await fetchMedia([{ url: 'https://evil.example.test/me.jpg', contentType: 'image/jpeg' }], { provider: 'twilio', fetchImpl: f.fn, auth: AUTH });
    expect(r).toEqual({ images: [], refused: [{ index: 0, why: 'host' }] });
    expect(f.calls).toHaveLength(0);
  });

  it('refuses plain http without fetching it', async () => {
    const f = fakeFetch(() => image(JPEG()));
    const r = await fetchMedia([{ url: 'http://api.twilio.com/x', contentType: 'image/jpeg' }], { provider: 'twilio', fetchImpl: f.fn });
    expect(r.refused).toEqual([{ index: 0, why: 'not_https' }]);
    expect(f.calls).toHaveLength(0);
  });

  it('refuses a redirect to another host, and never fetches that host', async () => {
    for (const to of ['https://evil.example.test/steal', 'http://media.twiliocdn.com/x', '//evil.example.test/x']) {
      const f = fakeFetch((url) => (url === TWILIO_URL ? redirect(to) : image(JPEG())));
      const r = await fetchMedia([{ url: TWILIO_URL, contentType: 'image/jpeg' }], { provider: 'twilio', fetchImpl: f.fn, auth: AUTH });
      expect(r).toEqual({ images: [], refused: [{ index: 0, why: 'redirect' }] });
      expect(f.calls).toHaveLength(1);
    }
  });

  it('refuses a redirect with no Location, and a redirect loop past the limit', async () => {
    const none = fakeFetch(() => new Response(null, { status: 302 }));
    expect((await fetchMedia([{ url: TWILIO_URL, contentType: '' }], { provider: 'twilio', fetchImpl: none.fn })).refused).toEqual([{ index: 0, why: 'redirect' }]);
    const loop = fakeFetch(() => redirect(TWILIO_URL));
    expect((await fetchMedia([{ url: TWILIO_URL, contentType: '' }], { provider: 'twilio', fetchImpl: loop.fn })).refused).toEqual([{ index: 0, why: 'redirect' }]);
    expect(loop.calls.length).toBeLessThanOrEqual(4);
  });

  it('refuses an oversized file by Content-Length before reading it', async () => {
    let pulled = 0;
    const body = new ReadableStream<Uint8Array>({ pull(c) { pulled += 1; c.enqueue(JPEG()); } });
    const f = fakeFetch(() => new Response(body, { status: 200, headers: { 'content-length': String(MAX_IMAGE_BYTES + 1), 'content-type': 'image/jpeg' } }));
    const r = await fetchMedia([{ url: TWILIO_URL, contentType: 'image/jpeg' }], { provider: 'twilio', fetchImpl: f.fn });
    expect(r).toEqual({ images: [], refused: [{ index: 0, why: 'too_big' }] });
    expect(pulled).toBeLessThanOrEqual(1); // a stream may pre-pull one chunk; nothing is read on
  });

  it('refuses an oversized file WHILE streaming (no Content-Length), and stops reading at the cap', async () => {
    let pulled = 0;
    const chunk = new Uint8Array(1024);
    chunk.set(JPEG().subarray(0, 4));
    const body = new ReadableStream<Uint8Array>({
      pull(c) { pulled += 1; if (pulled > 1000) { c.close(); return; } c.enqueue(pulled === 1 ? chunk : new Uint8Array(1024)); },
    });
    const f = fakeFetch(() => new Response(body, { status: 200 }));
    const r = await fetchMedia([{ url: TWILIO_URL, contentType: 'image/jpeg' }], { provider: 'twilio', fetchImpl: f.fn, maxBytes: 4096 });
    expect(r).toEqual({ images: [], refused: [{ index: 0, why: 'too_big' }] });
    expect(pulled).toBeLessThan(10);
  });

  it('JPEG, PNG and WebP only, by their bytes: a HEIC labelled image/jpeg is refused, a declared video is never fetched', async () => {
    const heic = fakeFetch(() => image(HEIC, 'image/jpeg'));
    expect((await fetchMedia([{ url: TWILIO_URL, contentType: 'image/jpeg' }], { provider: 'twilio', fetchImpl: heic.fn })).refused).toEqual([{ index: 0, why: 'type' }]);
    const video = fakeFetch(() => image(JPEG()));
    expect((await fetchMedia([{ url: TWILIO_URL, contentType: 'video/mp4' }], { provider: 'twilio', fetchImpl: video.fn })).refused).toEqual([{ index: 0, why: 'type' }]);
    expect(video.calls).toHaveLength(0);
    const pdfHeader = fakeFetch(() => image(JPEG(), 'application/pdf'));
    expect((await fetchMedia([{ url: TWILIO_URL, contentType: '' }], { provider: 'twilio', fetchImpl: pdfHeader.fn })).refused).toEqual([{ index: 0, why: 'type' }]);
    const ok = fakeFetch((url) => image(url.endsWith('png') ? PNG : WEBP, 'application/octet-stream'));
    const r = await fetchMedia(
      [{ url: `${TWILIO_URL}/png`, contentType: '' }, { url: `${TWILIO_URL}/webp`, contentType: '' }],
      { provider: 'twilio', fetchImpl: ok.fn },
    );
    expect(r.images.map((i) => i.contentType)).toEqual(['image/png', 'image/webp']);
  });

  it(`takes at most ${MAX_IMAGES} pictures; the rest are refused unfetched`, async () => {
    const f = fakeFetch(() => image(JPEG()));
    const media = Array.from({ length: 5 }, (_v, k) => ({ url: `${TWILIO_URL}${k}`, contentType: 'image/jpeg' }));
    const r = await fetchMedia(media, { provider: 'twilio', fetchImpl: f.fn });
    expect(r.images).toHaveLength(MAX_IMAGES);
    expect(r.refused).toEqual([{ index: 3, why: 'too_many' }, { index: 4, why: 'too_many' }]);
    expect(f.calls).toHaveLength(MAX_IMAGES);
  });

  it('gives up at the time limit, even when the fetch ignores the abort', async () => {
    const f = fakeFetch(() => new Promise<Response>(() => {}));
    const t0 = Date.now();
    const r = await fetchMedia([{ url: TWILIO_URL, contentType: 'image/jpeg' }], { provider: 'twilio', fetchImpl: f.fn, timeoutMs: 30 });
    expect(r.refused).toEqual([{ index: 0, why: 'timeout' }]);
    expect(Date.now() - t0).toBeLessThan(1000);
  });

  it('a provider error, an empty body or a network error is refused as failed; never throws', async () => {
    const no = fakeFetch(() => new Response('nope', { status: 404 }));
    expect((await fetchMedia([{ url: TWILIO_URL, contentType: '' }], { provider: 'twilio', fetchImpl: no.fn })).refused).toEqual([{ index: 0, why: 'failed' }]);
    const empty = fakeFetch(() => new Response(new Uint8Array(0), { status: 200 }));
    expect((await fetchMedia([{ url: TWILIO_URL, contentType: '' }], { provider: 'twilio', fetchImpl: empty.fn })).refused).toEqual([{ index: 0, why: 'failed' }]);
    const down = fakeFetch(() => { throw new Error('ECONNRESET'); });
    expect((await fetchMedia([{ url: TWILIO_URL, contentType: '' }], { provider: 'twilio', fetchImpl: down.fn })).refused).toEqual([{ index: 0, why: 'failed' }]);
  });
});

describe('decodeSimImage (the simulator\'s base64 picture)', () => {
  it('decodes in memory with the same size and type rules', () => {
    const ok = decodeSimImage(Buffer.from(JPEG()).toString('base64'));
    expect(ok.ok && ok.image.contentType).toBe('image/jpeg');
    const prefixed = decodeSimImage(`data:image/png;base64,${Buffer.from(PNG).toString('base64')}`);
    expect(prefixed.ok && prefixed.image.contentType).toBe('image/png');
    expect(decodeSimImage(Buffer.from(HEIC).toString('base64'))).toEqual({ ok: false, why: 'type' });
    expect(decodeSimImage(Buffer.from(new Uint8Array(64)).toString('base64'), 32)).toEqual({ ok: false, why: 'too_big' });
    expect(decodeSimImage('not base64 !!')).toEqual({ ok: false, why: 'failed' });
  });
});

describe('reading media off the webhooks', () => {
  it('Twilio: NumMedia, MediaUrl<n>, MediaContentType<n>; an odd NumMedia means none', () => {
    expect(twilioMedia({ NumMedia: '2', MediaUrl0: TWILIO_URL, MediaContentType0: 'image/jpeg', MediaUrl1: `${TWILIO_URL}2`, MediaContentType1: 'video/mp4' }))
      .toEqual([{ url: TWILIO_URL, contentType: 'image/jpeg' }, { url: `${TWILIO_URL}2`, contentType: 'video/mp4' }]);
    expect(twilioMedia({ NumMedia: '0' })).toEqual([]);
    expect(twilioMedia({ NumMedia: 'x', MediaUrl0: TWILIO_URL })).toEqual([]);
    expect(twilioMedia({})).toEqual([]);
    expect(AUTH).toBe(`Basic ${Buffer.from('ACtest:tok').toString('base64')}`);
  });

  it('LoopMessage: attachments only with media on; without it the result is exactly as before', () => {
    const body = { event: 'message_inbound', contact: '+447700900123', text: '', attachments: ['https://cdn.loopmessage.com/a.jpg'], webhook_id: 'w1' };
    expect(parseLoopWebhook(body).type).toBe('ignore');
    expect(parseLoopWebhook(body, { media: true })).toEqual({
      type: 'inbound', webhookId: 'w1', phone: '+447700900123', text: '', media: [{ url: 'https://cdn.loopmessage.com/a.jpg', contentType: '' }],
    });
    const withText = { ...body, text: 'my lunch' };
    expect(parseLoopWebhook(withText)).toEqual({ type: 'inbound', webhookId: 'w1', phone: '+447700900123', text: 'my lunch' });
    expect(loopAttachments({ attachments: [{ url: 'https://x.loopmessage.com/b', mime_type: 'IMAGE/PNG' }, 5, null, ''] }))
      .toEqual([{ url: 'https://x.loopmessage.com/b', contentType: 'image/png' }]);
  });
});
