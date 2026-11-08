// Entry point for `npm run dev` / `npm start` (scripts/run.sh sources .env first).
// Wires store, virtual clock, LLM, sender and the brain to the HTTP server.
import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildView } from '../brain/context';
import { createLlm } from '../brain/llm';
import { onboardUser } from '../brain/onboard';
import { handleInbound } from '../brain/router';
import { createClock } from '../clock';
import { createStore, normalisePhone } from '../store/store';
import { createSender, whatsappStatus } from '../transport';
import { allowList, twilioConfig } from '../transport/twilio';
import type { Deps } from '../types';
import { buildServer, type AppHandlers } from './routes';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const env = process.env as Record<string, string | undefined>;

const store = createStore({
  file: join(ROOT, 'data', 'state.json'),
  onWarn: (m) => console.warn(m),
});
const clock = createClock(store.getMeta().clockIso || env.START_AT || undefined);
const llm = createLlm(env);

const logFile = join(ROOT, 'out', 'guard.log');
const log = (line: string) => {
  try {
    mkdirSync(dirname(logFile), { recursive: true });
    appendFileSync(logFile, `${clock.now().toISOString()} ${line}\n`);
  } catch { /* logging must never break a request */ }
};

const send = createSender({ store, clock, env, log });
const deps: Deps = { store, clock, llm, send, log };

/** Persist the virtual time and tell the chat page. */
function clockMoved() {
  const at = clock.now().toISOString();
  store.setMeta({ clockIso: at });
  store.emit({ type: 'clock', at });
}

const handlers: AppHandlers = {
  onboard: (i) => onboardUser(deps, {
    ...i,
    sendToWhatsApp: i.consent && allowList(env).includes(normalisePhone(i.phone)) && twilioConfig(env) !== null,
  }),
  inbound: async (i) => { await handleInbound(deps, i); },
  view: (userId) => {
    const state = store.require(userId);
    const now = clock.now();
    return { ...buildView(state, now), whatsapp: whatsappStatus(state, env, now) };
  },
  // TODO(WP9): replace with the scheduler-backed scenarios.
  scenario: async () => { throw new Error('Scenarios arrive in the next build step.'); },
  // TODO(WP9): moving the clock must also fire whatever is due in the window.
  setClock: async (iso) => { clock.set(iso); clockMoved(); },
  // TODO(WP9): as above.
  advanceClock: async (minutes) => { clock.advanceMinutes(minutes); clockMoved(); },
  reset: async (userId) => { if (userId) store.remove(userId); else store.clear(); },
  setWhatsApp: (userId, on) => {
    const state = store.require(userId);
    state.flags.sendToWhatsApp = on;
    store.put(state);
  },
};

const app = await buildServer({ store, clock, handlers, env, webDir: join(ROOT, 'web'), llm: llm !== null, log });
const port = Number(env.PORT) || 4400;
const host = env.HOST || '127.0.0.1';
await app.listen({ port, host });
console.log(`Stash Assistant on http://localhost:${port} (WhatsApp: ${twilioConfig(env) ? 'on' : 'off'}, LLM: ${llm ? 'on' : 'off'})`);
