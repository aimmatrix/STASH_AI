// Entry point for `npm run dev` / `npm start` (scripts/run.sh sources .env first).
// Wires store, virtual clock, LLM, sender and the brain to the HTTP server.
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildView } from '../brain/context';
import { configuredProviders, createLlm } from '../brain/llm';
import { countedLlm } from '../brain/llmUsage';
import { createModelGuard } from '../brain/modelQuota';
import { createDailySummary, opsCounts } from '../opsCounters';
import { onboardUser } from '../brain/onboard';
import { clockModeFrom, createClock, createRealClock, liveClockWarning } from '../clock';
import { runScenario } from '../scheduler/scenarios';
import { advance, setTime } from '../scheduler/scheduler';
import { createTicker } from '../scheduler/ticker';
import { startSendLaterTimer, stopSendLaterTimer } from '../brain/sendLater';
import { migrateJsonToSqlite } from '../store/migrate';
import { createSqliteStore, DATA_DB_ENV, StoreError, type SqliteStore } from '../store/sqlite';
import { normalisePhone } from '../store/store';
import { SEND_ORDER_GAP_MS, channelOf, createSender, imessageStatus, whatsappStatus } from '../transport';
import { imessageAllowList, loopConfig } from '../transport/loopmessage';
import { allowList, twilioConfig } from '../transport/twilio';
import type { Deps } from '../types';
import { flushHeldPhotos, receiveHoldingDelete, receiveInbound, receiveSlowDown } from './inbound';
import { buildServer, type AppHandlers } from './routes';
import { versionFrom } from './health';
import { createProviders } from '../bank';
import { createVault, KEY_ENV } from '../bank/vault';
import { removeAllUsers, removeUser } from '../brain/identity';
import { handleStripeEvent } from '../billing/stripeEvents';
import { createBilling } from '../billing/portal';
import { createCategoryLibrary } from '../engine/categoryLibrary';
import { registerLinkRoutes } from './linkRoutes';
import { splitClaimedHook } from '../brain/splitPaid';
import { buyersFile, FOUNDERS_REFRESH_MS, startFoundersRefresh } from './foundersRefresh';
import { sealSideFiles } from '../store/sealedFile';
import { adminSecretProblem, simulatorOn } from './adminAuth';
import { simulatorLiveProblem } from './liveGuard';
import { createLogSinks, safeEcho, safeError, structuredLine, type LogLevel } from '../log';
import { createDailyBackup } from '../store/dailyBackup';
import { bounded, createInflight, installCrashHandlers, recoverMissedReplies, shutDownGracefully, sweepQueuedSends } from './lifecycle';
import { sendMoneyLimitNote } from '../features';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const env = process.env as Record<string, string | undefined>;

/** Every line this process writes is one JSON object (src/log.ts): the start-up and shutdown lines go through here, the rest through the sinks below. */
function say(level: LogLevel, area: string, msg: string): void {
  const line = structuredLine(msg, new Date().toISOString(), { level, area });
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

// SIMULATOR=1 turns on the control panel and the admin routes, which need ADMIN_SECRET. Refuse to start half-set.
const adminProblem = simulatorOn(env) ? adminSecretProblem(env) : null;
if (adminProblem) {
  say('error', 'startup', adminProblem);
  process.exit(1);
}
// Security run S1.3: the control panel never sits beside a live bank, Stripe or real bank data (server/liveGuard.ts). One line, no values.
const liveProblem = simulatorLiveProblem(env);
if (liveProblem) {
  say('error', 'startup', liveProblem);
  process.exit(1);
}

// The saved data lives in one SQLite file (DATA_DB, default data/stash.sqlite), encrypted with STORE_KEY (store/sqlite.ts).
// There is no silent fallback to another store: no key outside SIMULATOR=1, an unreadable database, or a Node without
// node:sqlite stops the server here with one line, and nothing is changed. The old data/state.json is moved in once, on the
// first start with an empty database (store/migrate.ts); the file is renamed state.json.migrated, never deleted.
let store: SqliteStore;
try {
  store = createSqliteStore({ file: env[DATA_DB_ENV]?.trim() || join(ROOT, 'data', 'stash.sqlite'), env, onWarn: (m) => say('warn', 'store', m) });
  const legacy = join(ROOT, 'data', 'state.json');
  const moved = migrateJsonToSqlite(legacy, store);
  if (moved.status === 'migrated') say('info', 'store', `Moved ${moved.users} user(s) from data/state.json into the database${moved.renamedTo ? ' (the JSON file is now state.json.migrated)' : ''}.`);
} catch (err) {
  // A StoreError is already a plain sentence with no secret in it; anything else is named, never printed in full.
  say('error', 'startup', err instanceof StoreError ? err.message : 'The database could not be started, so Stash did not start.');
  process.exit(1);
}
// Security run S3.4 (SEAL_SIDE_FILES=1 only; unset, nothing happens): the side files holding numbers, emails or names are sealed with STORE_KEY.
sealSideFiles([join(ROOT, 'data', 'waitlist.json'), buyersFile(env), join(ROOT, 'data', 'waitlist-unreached.csv')], env, (m) => say('info', 'store', m));
// Anything changed in memory that no put has saved yet is saved about once a minute, and at shutdown.
const flushTimer = setInterval(() => { try { store.flush(); } catch (err) { say('warn', 'store', `The periodic save failed: ${safeError(err)}`); } }, 60_000);
flushTimer.unref();
// CLOCK_MODE=real: wall time, and a ticker runs the scheduler about once a minute. Anything else is the
// virtual (simulator) clock, which only moves from the control panel.
const clockMode = clockModeFrom(env);
if (clockMode.unknown) say('warn', 'startup', `CLOCK_MODE "${safeEcho(clockMode.unknown)}" is not "real" or "virtual", so the virtual clock is used.`);
const realClock = clockMode.mode === 'real';
const clockWarning = liveClockWarning(clockMode.mode, simulatorOn(env));
if (clockWarning) say('warn', 'startup', clockWarning);
const clock = realClock ? createRealClock() : createClock(store.getMeta().clockIso || env.START_AT || undefined);
// Guardrails B5 (brain/modelQuota.ts): every provider request passes the service ceiling and the provider pause (the gate), and every
// call made for a person passes their daily and per-minute limits (wrap). Lines carry names, statuses and counts only.
const modelGuard = createModelGuard({ store, env, now: () => Date.now(), log: (line) => say('warn', 'llm', line) });
const guardedLlm = modelGuard.wrap(createLlm(env, undefined, undefined, modelGuard.gate));
// Hardening D7 (OPS-9): every model call is counted (calls, no answers), for the detailed health view and the daily summary line.
const llm = guardedLlm ? countedLlm(guardedLlm) : null;
say('info', 'startup', `LLM: ${configuredProviders(env).join(' -> ') || 'none (rules and templates only)'}`);
if (llm) say('info', 'startup', modelGuard.startupLine());
const sendLimits = sendMoneyLimitNote(env); // hardening B4 (DAT-4): names and values of any send-money limit not at its default
if (sendLimits) say('warn', 'startup', sendLimits);

// Every log line goes to stdout, redacted (src/log.ts). With SIMULATOR=1 (the demo and the control panel) the lines, and the full text of
// any model reply the guard rejected, are also appended to out/guard.log. A live server (no SIMULATOR) never writes message text to disk.
const logFile = join(ROOT, 'out', 'guard.log');
const { log, guardLog } = createLogSinks({
  simulator: simulatorOn(env),
  now: () => clock.now(),
  out: (line) => console.log(line),
  appendFile: (line) => {
    mkdirSync(dirname(logFile), { recursive: true });
    appendFileSync(logFile, line);
  },
});

const send = createSender({ store, clock, env, log, orderGapMs: SEND_ORDER_GAP_MS }); // transport (E): two sends to one person start 600 ms apart at least
// Hardening D3 (OPS-6): iMessages the old process left 'queued' (its pacer is gone) are marked not sent, before anything new can queue.
sweepQueuedSends(store, log);
// Hardening D3 (OPS-2): every turn and background job a request starts is tracked, so shutdown can wait for it before closing the store.
const inflight = createInflight();
const port = Number(env.PORT) || 4400;
const baseUrl = (env.PUBLIC_BASE_URL?.trim() || `http://localhost:${port}`).replace(/\/+$/, '');
const library = createCategoryLibrary({ file: join(ROOT, 'data', 'category-library.json') });
// Bank data is fetched in real time (the providers don't know about the virtual clock). Their credentials are
// kept encrypted with BANK_TOKEN_KEY (bank/vault.ts); without it nothing is stored and the bank is read only once, at link time.
const providers = createProviders(env);
const vault = createVault(env);
if (!vault.keyed && !vault.canStore) {
  say('warn', 'startup', `${KEY_ENV} is not set: a linked bank is read once, at link time, and live bank sync is off. Set it to 32 random bytes (openssl rand -hex 32).`);
}
const deps: Deps = { store, clock, llm, send, log, guardLog, library, baseUrl, bank: { providers, vault }, billing: createBilling({ env, baseUrl }) };

const handlers: AppHandlers = {
  onboard: (i) => onboardUser(deps, {
    ...i,
    sendToWhatsApp: i.channel === 'whatsapp' && i.consent
      && allowList(env).includes(normalisePhone(i.phone)) && twilioConfig(env) !== null,
    sendToIMessage: i.channel === 'imessage' && i.consent
      && imessageAllowList(env).includes(normalisePhone(i.phone)) && loopConfig(env) !== null,
  }),
  inbound: (i) => inflight.track(receiveInbound(deps, send, i)),
  slowDown: (i) => inflight.track(receiveSlowDown(deps, i)), // hardening A2
  // Waitlist holding mode: a "delete my data" from a number with an account still runs the normal delete flow (and only that).
  holdingDelete: (i) => inflight.track(receiveHoldingDelete(deps, { env }, i)),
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
  reset: async (userId) => { if (userId) removeUser(deps, userId); else removeAllUsers(deps); },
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

// Real clock: tick the scheduler for everyone. Closing the server stops the timer and waits for a tick in flight.
// Hardening D5 (OPS-4): one checked backup a day beside the database (data/backups), old ones deleted, run after a tick (store/dailyBackup.ts).
// Hardening D7 (OPS-9): one summary line of the counters a day (08:00 UTC), counts only.
const dailySummary = createDailySummary((line) => say('info', 'summary', line));
const dailyBackup = createDailyBackup({ source: store.file ?? null, dir: join(dirname(store.file ?? join(ROOT, 'data', 'stash.sqlite')), 'backups'), log });
const ticker = realClock ? createTicker({ deps, onError: (err) => log(`tick failed: ${safeError(err)}`), afterTick: (at) => { dailyBackup.run(at); dailySummary.run(at); } }) : null;
/** The git commit the host built from, else the package version: shown on /api/health. */
const packageVersion = (() => { try { return String((JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { version?: unknown }).version ?? ''); } catch { return ''; } })();

const app = await buildServer({
  store, clock, handlers, env, webDir: join(ROOT, 'web'), llm: llm !== null, log,
  health: { version: versionFrom(env, packageVersion), clock: clockMode.mode, ticker, bank: { truelayer: providers.truelayer.configured, mono: providers.mono.configured }, counters: () => opsCounts(), modelToday: () => modelGuard.usageToday() },
  // Task 11.4: the request page's first "I've paid" queues "Jay says they've paid the £20. Has it arrived?" (SPLIT_ENABLED=1 only).
  register: (a) => registerLinkRoutes(a, { deps, providers, env, baseUrl, log, onSplitClaimed: splitClaimedHook(deps), onBackground: (p) => { void inflight.track(p); } }),
  // Every signed subscription event: what each one means is decided in billing/stripeEvents.ts (checks the payment, never grants on a mismatch).
  onStripeEvent: (event) => handleStripeEvent(deps, env, event),
});
// OPS-17: a tick can run for minutes (slow banks); shutdown waits for it at most TICKER_STOP_MS, inside the shutdown budget.
const TICKER_STOP_MS = 15_000;
// SEND_LATER_ENABLED=1: booked payments fire on a timer of their own, to the second (the tick catches up after a restart). Real clock only.
if (realClock) { startSendLaterTimer(deps); app.addHook('onClose', async () => { stopSendLaterTimer(); }); }
if (ticker) app.addHook('onClose', async () => { if (!(await bounded(() => ticker.stop(), TICKER_STOP_MS))) say('warn', 'shutdown', 'a scheduler tick was still running'); });
// Run 10 task 26.3 (PHOTO_WAIT_ENABLED=1): a photo held for its words is handled at once on shutdown, before the store closes.
app.addHook('onClose', async () => { await flushHeldPhotos(store); });
// The founders list (the early-access buyers CSV) refreshes itself from Stripe: once now, then about every ten minutes (foundersRefresh.ts).
// Started, never awaited: it cannot hold start-up or a request. No STRIPE_SECRET_KEY: nothing runs, the file is the by-hand script's.
const foundersRefresh = startFoundersRefresh({ env, log });
if (foundersRefresh) app.addHook('onClose', async () => { await foundersRefresh.stop(); });
let closing = false;
// Hardening D3 (OPS-2): stop taking requests, wait for the turns still running (SHUTDOWN_BUDGET_MS in all), then close the store.
const shutDown = (code?: number) => {
  if (closing) return;
  closing = true;
  void shutDownGracefully({ closeHttp: () => app.close(), inflight, closeStore: () => store.close(), log: (m) => say('warn', 'shutdown', m) })
    .then((r) => process.exit(code ?? (r.ok ? 0 : 1)), () => process.exit(1));
};
process.on('SIGINT', () => shutDown());
process.on('SIGTERM', () => shutDown());
// Hardening D6 (OPS-8): a stray rejection is logged and the process carries on; an uncaught throw is logged, then the same shutdown, exit 1.
installCrashHandlers(process, { log: (m) => say('error', 'process', m), onFatal: () => shutDown(1) });
const host = env.HOST || '127.0.0.1';
// Hardening D3 (OPS-2): someone whose text died with the old process (no reply after it, under 10 minutes ago) gets the fixed line once.
// Started before listen: who gets it is decided before any new text can arrive; the sends themselves run in the background.
void inflight.track(recoverMissedReplies(deps).catch((err) => { say('warn', 'startup', `missed-reply check failed: ${safeError(err)}`); return 0; }));
await app.listen({ port, host });
say('info', 'startup', `Stash Assistant on http://localhost:${port} (WhatsApp: ${twilioConfig(env) ? 'on' : 'off'}, iMessage: ${loopConfig(env) ? 'on' : 'off'}, LLM: ${llm ? 'on' : 'off'})`);
if (ticker) {
  ticker.start();
  say('info', 'startup', 'Clock: real time (the scheduler ticks about once a minute)');
} else {
  say('info', 'startup', 'Clock: virtual (moves only from the control panel)');
}
say('info', 'startup', simulatorOn(env)
  ? 'Simulator and control panel: ON, behind ADMIN_SECRET (open / and enter the secret)'
  : 'Simulator and control panel: off (SIMULATOR is not 1); webhooks, /waitlist and the link pages only');
say('info', 'startup', foundersRefresh
  ? `Founders list: refreshed from Stripe now and every ${Math.round(FOUNDERS_REFRESH_MS / 60_000)} minutes`
  : 'Founders list: not refreshed (no STRIPE_SECRET_KEY); it is the file scripts/early-access-buyers.ts last wrote');
say('info', 'startup', `Bank linking: UK ${providers.truelayer.configured ? 'TrueLayer ready' : 'not set up'}, Nigeria ${providers.mono.configured ? 'Mono ready' : 'not set up'}; category library: ${library.size()} entries`);
