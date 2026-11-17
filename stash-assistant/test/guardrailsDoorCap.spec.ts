// Guardrails, review round: the length cap at each way in, tested where it sits. test/guardrailsIntegration.spec.ts covers the cap
// in brain/router.ts handleInbound, which would hide a missing cap at the webhooks and in server/inbound.ts; here the brain is a fake
// that only records the text it is handed, so each cap is seen on its own.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';

const handed: string[] = [];
vi.mock('../src/brain/router', async (original) => ({
    ...(await original<typeof import('../src/brain/router')>()),
    handleInbound: async (_deps: unknown, i: { text: string }) => { handed.push(i.text); return []; },
}));

import { createClock } from '../src/clock';
import { buildServer, type AppHandlers } from '../src/server/routes';
import { receiveInbound } from '../src/server/inbound';
import { createStore, newUserState } from '../src/store/store';
import { createRecordingSender } from '../src/transport/outbox';
import { computeSignature } from '../src/transport/twilio';
import { createCategoryLibrary } from '../src/engine/categoryLibrary';
import { MAX_INBOUND_CHARS } from '../src/brain/promptGuard';
import { MODEL_PAYLOAD_MAX_CHARS, ModelSizeError, assertModelSafe } from '../src/brain/modelSafe';
import { ADMIN_ENV, asAdmin } from './support/admin';
import type { Deps, UserView } from '../src/types';

const ALLOWED = '+447700900123';
const BASE = 'https://stash.example.test';
const TWILIO_TOKEN = 'twilio-test-token';
const LOOP_SECRET = 'loop-webhook-secret';
const ENV = {
    ...ADMIN_ENV,
    TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: TWILIO_TOKEN, TWILIO_WHATSAPP_FROM: 'whatsapp:+14155238886',
    ALLOWED_WHATSAPP_NUMBERS: ALLOWED, PUBLIC_BASE_URL: BASE,
    LOOPMESSAGE_API_KEY: 'loop-key', LOOPMESSAGE_WEBHOOK_SECRET: LOOP_SECRET, LOOPMESSAGE_HANDLE: '+44 7700 900500', ALLOWED_IMESSAGE_NUMBERS: ALLOWED,
};
/** Well over the cap, well under the webhooks' 256 KB body limit. */
const LONG = `how much today ${'x'.repeat(60_000)}`;

const webDir = mkdtempSync(join(tmpdir(), 'stash-web-door-'));
writeFileSync(join(webDir, 'onboard.html'), '<h1>onboard</h1>');
afterAll(() => rmSync(webDir, { recursive: true, force: true }));

function person() {
    return newUserState({
        userId: 'u1', name: 'Sam', phone: ALLOWED, personaId: 'sam', tz: 'Europe/London',
        dailyReminders: false, paused: false, consentAt: '2026-11-09T09:00:00.000Z', joinedAt: '2026-11-09T09:00:00.000Z',
    }, []);
}

async function server() {
    const store = createStore();
    store.put(person());
    const inbound: { text: string }[] = [];
    const noop = async () => {};
    const handlers: AppHandlers = {
        onboard: async () => ({ userId: 'u1' }),
        inbound: async (i) => { inbound.push(i as { text: string }); },
        view: () => ({}) as UserView,
        scenario: noop, setClock: noop, advanceClock: noop, reset: noop,
        setWhatsApp: () => {}, setIMessage: () => {},
    };
    const app = asAdmin(await buildServer({ store, clock: createClock('2026-11-09T10:00:00.000Z'), handlers, env: ENV, webDir }));
    return { app, inbound };
}

/** The webhook answers before the brain is done: wait for the text to be handed over. */
async function handedOver(inbound: { text: string }[]): Promise<string> {
    for (let i = 0; i < 100 && inbound.length === 0; i++) await new Promise((r) => setTimeout(r, 10));
    expect(inbound).toHaveLength(1);
    return inbound[0].text;
}

describe('the iMessage webhook hands the brain at most MAX_INBOUND_CHARS (server/routes.ts)', () => {
    it('a 60,000-character text arrives cut, its start kept', async () => {
        const s = await server();
        const res = await s.app.inject({
            method: 'POST', url: '/webhooks/loopmessage', headers: { authorization: LOOP_SECRET },
            payload: { event: 'message_inbound', contact: ALLOWED, text: LONG, webhook_id: 'w-long', message_id: 'm-long' },
        });
        expect(res.statusCode).toBe(200);
        const text = await handedOver(s.inbound);
        expect(text).toHaveLength(MAX_INBOUND_CHARS);
        expect(text.startsWith('how much today ')).toBe(true);
    });

    it('an ordinary text arrives whole', async () => {
        const s = await server();
        await s.app.inject({
            method: 'POST', url: '/webhooks/loopmessage', headers: { authorization: LOOP_SECRET },
            payload: { event: 'message_inbound', contact: ALLOWED, text: 'how much today?', webhook_id: 'w-short', message_id: 'm-short' },
        });
        expect(await handedOver(s.inbound)).toBe('how much today?');
    });
});

describe('the WhatsApp webhook hands the brain at most MAX_INBOUND_CHARS (server/routes.ts)', () => {
    it('a 60,000-character text arrives cut, its start kept', async () => {
        const s = await server();
        const params = { From: `whatsapp:${ALLOWED}`, To: 'whatsapp:+14155238886', Body: LONG, MessageSid: 'SM-long', NumMedia: '0' };
        const res = await s.app.inject({
            method: 'POST', url: '/webhooks/twilio',
            headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-twilio-signature': computeSignature(TWILIO_TOKEN, `${BASE}/webhooks/twilio`, params) },
            payload: new URLSearchParams(params).toString(),
        });
        expect(res.statusCode).toBe(200);
        const text = await handedOver(s.inbound);
        expect(text).toHaveLength(MAX_INBOUND_CHARS);
        expect(text.startsWith('how much today ')).toBe(true);
    });
});

describe('server/inbound.ts receiveInbound cuts the text before the brain is called', () => {
    it('a 60,000-character text reaches handleInbound cut', async () => {
        handed.length = 0;
        const store = createStore();
        store.put(person());
        const clock = createClock('2026-11-10T10:00:00Z');
        const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), library: createCategoryLibrary() };
        await receiveInbound(deps, { flushHeld: async () => 0 }, { userId: 'u1', text: LONG, channel: 'simulator' });
        expect(handed).toHaveLength(1);
        expect(handed[0]).toHaveLength(MAX_INBOUND_CHARS);
    });
});

describe('brain/modelSafe.ts: the size is checked again after masking', () => {
    it('a payload under the cap as written, but over it once its numbers are masked, is not sent', () => {
        // Each 'a@b.co' (6 characters) is masked to a longer stand-in, so the text grows past the cap only after masking.
        const cap = MODEL_PAYLOAD_MAX_CHARS.categorise;
        const user = 'a@b.co '.repeat(Math.floor((cap - 100) / 7));
        expect(user.length).toBeLessThan(cap);
        expect(() => assertModelSafe({ kind: 'categorise', system: 'x', user })).toThrow(ModelSizeError);
    });
});
