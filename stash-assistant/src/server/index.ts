// Entry point for `npm run dev` / `npm start` (scripts/run.sh sources .env first).
// Wires store, virtual clock, LLM, sender and the brain to the HTTP server.
import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildView } from '../brain/context';
import { configuredProviders, createLlm } from '../brain/llm';
import { onboardUser } from '../brain/onboard';
import { createClock } from '../clock';
import { runScenario } from '../scheduler/scenarios';
import { advance, setTime } from '../scheduler/scheduler';
import { createStore, normalisePhone } from '../store/store';
import { channelOf, createSender, imessageStatus, whatsappStatus } from '../transport';
import { imessageAllowList, loopConfig } from '../transport/loopmessage';
import { allowList, twilioConfig } from '../transport/twilio';
import type { Deps } from '../types';
import { receiveInbound } from './inbound';
import { buildServer, type AppHandlers } from './routes';
import { createProviders } from '../bank';
import { findByPayToken } from '../brain/linking';
import { markPaid } from '../brain/trial';
import { createCategoryLibrary } from '../engine/categoryLibrary';
import { registerLinkRoutes } from './linkRoutes';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const env = process.env as Record<string, string | undefined>;

const store = createStore({
  file: join(ROOT, 'data', 'state.json'),
  onWarn: (m) => console.warn(m),
});
const clock = createClock(store.getMeta().clockIso || env.START_AT || undefined);
const llm = createLlm(env);
console.log(`LLM: ${configuredProviders(env).join(' -> ') || 'none (rules and templates only)'}`);

const logFile = join(ROOT, 'out', 'guard.log');
const log = (line: string) => {
  try {
    mkdirSync(dirname(logFile), { recursive: true });
    appendFileSync(logFile, `${clock.now().toISOString()} ${line}\n`);
  } catch { /* logging must never break a request */ }
};

const send = createSender({ store, clock, env, log });
const port = Number(env.PORT) || 4400;
const baseUrl = (env.PUBLIC_BASE_URL?.trim() || `http://localhost:${port}`).replace(/\/+$/, '');
const library = createCategoryLibrary({ file: join(ROOT, 'data', 'category-library.json') });
const deps: Deps = { store, clock, llm, send, log, library, baseUrl };
// Bank data is fetched in real time (the providers don't know about the virtual clock).
const providers = createProviders(env);

const handlers: AppHandlers = {
  onboard: (i) => onboardUser(deps, {
    ...i,
    sendToWhatsApp: i.channel === 'whatsapp' && i.consent
      && allowList(env).includes(normalisePhone(i.phone)) && twilioConfig(env) !== null,
    sendToIMessage: i.channel === 'imessage' && i.consent
      && imessageAllowList(env).includes(normalisePhone(i.phone)) && loopConfig(env) !== null,
  }),
  inbound: (i) => receiveInbound(deps, send, i),
  view: (userId) => {
    const state = store.require(userId);
    const now = clock.now();
    return {
      ...buildView(state, now),
      whatsapp: whatsappStatus(state, env, now),
      imessage: imessageStatus(state, env),
      channel: channelOf(state),
    };
  },
  scenario: (userId, id) => runScenario(deps, userId, id),
  // The scheduler fires whatever is due in the window, saves the virtual time and tells the chat page.
  setClock: async (iso) => { await setTime(deps, iso); },
  advanceClock: async (minutes) => { await advance(deps, minutes); },
  reset: async (userId) => { if (userId) store.remove(userId); else store.clear(); },
  setWhatsApp: (userId, on) => {
    const state = store.require(userId);
    state.flags.sendToWhatsApp = on;
    store.put(state);
  },
  setIMessage: (userId, on) => {
    const state = store.require(userId);
    state.flags.sendToIMessage = on;
    store.put(state);
  },
};

const app = await buildServer({
  store, clock, handlers, env, webDir: join(ROOT, 'web'), llm: llm !== null, log,
  register: (a) => registerLinkRoutes(a, { deps, providers, env, baseUrl, log }),
  onSubscriptionPaid: async (token) => {
    const state = findByPayToken(deps, token);
    if (state) await markPaid(deps, state);
  },
});
const host = env.HOST || '127.0.0.1';
await app.listen({ port, host });
console.log(`Stash Assistant on http://localhost:${port} (WhatsApp: ${twilioConfig(env) ? 'on' : 'off'}, iMessage: ${loopConfig(env) ? 'on' : 'off'}, LLM: ${llm ? 'on' : 'off'})`);
console.log(`Bank linking: UK ${providers.truelayer.configured ? 'TrueLayer ready' : 'not set up'}, Nigeria ${providers.mono.configured ? 'Mono ready' : 'not set up'}; category library: ${library.size()} entries`);
