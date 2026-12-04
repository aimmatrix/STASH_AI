// Entry point for `npm run dev` / `npm start` (scripts/run.sh sources .env first).
// Wires store, virtual clock, LLM, sender and the brain to the HTTP server.
import { fenaConfig } from '../bank/fena';
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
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
import { imessageAllowList, loopConfig, sendIMessage } from '../transport/loopmessage';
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
import { liveConfigProblem, liveConfigWarnings, plaidInUse, simulatorLiveProblem, simulatorPlainStoreProblem } from './liveGuard';
import { configuredModels } from '../brain/llm';
import { unpricedModels } from '../brain/modelPrices';
import { plaidConfig } from '../bank/plaid';
import { providerFor } from '../bank/countries';
import { TEMPLATE_LANGUAGES, TEMPLATE_NAMES, templateSid } from '../transport/templates';
import { BACKUP_STATUS_FILE, createBackupStatus } from '../store/backupStatus';
import { createOffsiteBackup, offsiteConfig, offsitePartlySet } from '../store/offsite';
import { ERASURES_FILE } from '../store/erasures';
import { DAILY_KEEP_DAYS_WITH_OFFSITE } from '../store/dailyBackup';
import { buildHealth, setOpsSource } from './health';
import { createOpsSource, createSendWindow } from './opsHealth';
import { alertTextTo, alertWebhookUrl, createAlerts, reportTextTo } from './alerts';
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

/** The git commit the host built from, else the package version: shown on /api/health. This is the package version. */
function packageVersionOf(): string {
  try { return String((JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { version?: unknown }).version ?? ''); } catch { return ''; }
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
// Production readiness (R6-17): SIMULATOR=1 beside a real message or model key keeps nothing unencrypted: STORE_KEY is required.
const plainStoreProblem = simulatorPlainStoreProblem(env);
if (plainStoreProblem) {
  say('error', 'startup', plainStoreProblem);
  process.exit(1);
}
// Production readiness (R6-8, R6-2, R3-5): a live server (SIMULATOR is not 1) refuses unsafe settings, naming them, never their values.
const liveConfig = liveConfigProblem(env);
if (liveConfig) {
  say('error', 'startup', liveConfig);
  process.exit(1);
}
for (const w of liveConfigWarnings(env)) say('warn', 'startup', w);

// The saved data lives in one SQLite file (DATA_DB, default data/stash.sqlite), encrypted with STORE_KEY (store/sqlite.ts).
// There is no silent fallback to another store: no key outside SIMULATOR=1, an unreadable database, or a Node without
// node:sqlite stops the server here with one line, and nothing is changed. The old data/state.json is moved in once, on the
// first start with an empty database (store/migrate.ts); the file is renamed state.json.migrated, never deleted.
let store: SqliteStore;
const dbFile = env[DATA_DB_ENV]?.trim() || join(ROOT, 'data', 'stash.sqlite');
// Production readiness (R6-5): data/erasures.log beside the database. Anyone on it that a restored backup brought back is removed again
// here, as the store opens: before the scheduler, the missed-reply check or any request can reach them (store/erasures.ts).
const erasureFile = join(dirname(dbFile), ERASURES_FILE);
try {
  store = createSqliteStore({ file: dbFile, env, onWarn: (m) => say('warn', 'store', m), erasureFile });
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
// Production readiness (R3-14): a model with no price row is charged toward the caps at the dearest price (modelPrices.ts FALLBACK_PRICE).
const unpriced = llm ? unpricedModels(configuredModels(env), new Date().toISOString().slice(0, 10)) : [];
if (unpriced.length > 0) say('warn', 'startup', `Model price unknown for ${safeEcho(unpriced.join(', '))}: its calls count toward the spend caps at the dearest price (src/brain/modelPrices.ts), so the caps trip early. Add a price row before using it.`);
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
// Production readiness (R8-8): which WhatsApp templates have an approved id. Outside the 24-hour window a kind with none sends nothing.
const templateIds = TEMPLATE_NAMES.flatMap((name) => TEMPLATE_LANGUAGES.map((lang) => ({ name, set: templateSid(env, name, lang) !== null })));
const templatesSet = templateIds.filter((t) => t.set).length;
const templatesMissing = [...new Set(templateIds.filter((t) => !t.set).map((t) => t.name))];
if (twilioConfig(env)) {
  say(templatesMissing.length > 0 ? 'warn' : 'info', 'startup', `whatsapp templates: ${templatesSet} of ${templateIds.length} set${templatesMissing.length > 0 ? `; missing: ${templatesMissing.join(', ')}` : ''}`);
}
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
// Production readiness (R6-7): ALERT_WEBHOOK_URL (optional) hears a change into or out of degraded, and the daily summary line.
const version = versionFrom(env, packageVersionOf());
const webhook = alertWebhookUrl(env);
if (env.ALERT_WEBHOOK_URL?.trim() && !webhook) say('warn', 'startup', 'ALERT_WEBHOOK_URL is not an https address, so no alert is sent.');
// Security review 4 Dec 2026: ALERT_TEXT_TO (optional) gets a change of health and each `security:` line as an iMessage (server/alerts.ts).
const alertPhone = alertTextTo(env);
const alertLoop = alertPhone ? loopConfig(env) : null;
if (env.ALERT_TEXT_TO?.trim() && !alertPhone) say('warn', 'startup', 'ALERT_TEXT_TO is not a number with its country code, so no alert is texted.');
else if (alertPhone && !alertLoop) say('warn', 'startup', 'ALERT_TEXT_TO is set but iMessage is not set up, so no alert is texted.');
const textAlert = alertPhone && alertLoop
  ? async (line: string): Promise<string | null> => { const r = await sendIMessage(alertLoop, alertPhone, line); return r.ok ? null : r.code ?? 'not sent'; }
  : null;
// Owner request, 4 Dec 2026: a report from the chat ("report a problem: ...") is texted to REPORT_TEXT_TO, else ALERT_TEXT_TO (brain/reportTurn.ts).
const reportPhone = reportTextTo(env);
const reportLoop = reportPhone ? loopConfig(env) : null;
if (env.REPORT_TEXT_TO?.trim() && !reportPhone) say('warn', 'startup', 'REPORT_TEXT_TO is not a number with its country code, so reports from the chat are not texted.');
if (reportPhone && reportLoop) {
  deps.ownerText = async (line: string): Promise<string | null> => { const r = await sendIMessage(reportLoop, reportPhone, line); return r.ok ? null : r.code ?? 'not sent'; };
}
say('info', 'startup', `Reports from the chat: ${deps.ownerText ? 'texted to the owner' : 'not texted (no REPORT_TEXT_TO or ALERT_TEXT_TO with iMessage set up): people are told to email support'}`);
const alerts = webhook || textAlert
  ? createAlerts({ url: webhook, ...(textAlert ? { text: textAlert } : {}), label: `Stash Assistant (${version})`, log: (m) => say('warn', 'alerts', m) })
  : null;
const dailySummary = createDailySummary((line) => { say('info', 'summary', line); alerts?.note(line); });
// Production readiness (R6-1, R6-4): the time of the last verified backup on and off the volume survives a restart (data/backup-status.json);
// each verified daily backup is copied off the volume when BACKUP_S3_* is set (store/offsite.ts), and then only 7 daily copies stay on it.
const dataDir = dirname(store.file ?? dbFile);
const backupsDir = join(dataDir, 'backups');
const backupStatus = createBackupStatus({ file: join(dataDir, BACKUP_STATUS_FILE), backupsDir });
const offsiteCfg = offsiteConfig(env);
const offsitePartly = offsitePartlySet(env);
if (offsitePartly) say('warn', 'startup', offsitePartly);
else if (!offsiteCfg && !simulatorOn(env)) say('warn', 'startup', 'Off-box backup is not set up (BACKUP_S3_*): every backup is on the same volume as the database.');
const offsite = offsiteCfg ? createOffsiteBackup({
  cfg: offsiteCfg, log, onVerified: (at, name) => backupStatus.record({ offsiteAt: at.toISOString(), offsiteFile: name }), alongside: () => [erasureFile],
}) : null;
const dailyBackup = createDailyBackup({
  source: store.file ?? null, dir: backupsDir, log, ...(offsite ? { dailyKeepDays: DAILY_KEEP_DAYS_WITH_OFFSITE } : {}),
  onMade: (r, at) => { backupStatus.record({ localAt: at.toISOString() }); if (offsite) void offsite.upload(r.file); },
});
const ticker = realClock ? createTicker({ deps, onError: (err) => log(`tick failed: ${safeError(err)}`), afterTick: (at) => { dailyBackup.run(at); dailySummary.run(at); } }) : null;
// A copy that never went off the volume (a restart in the middle, a failed day): the newest daily backup goes now, in the background.
if (offsite && realClock) {
  const st = backupStatus.read();
  const newest = st.localAt ? `daily-${st.localAt.slice(0, 10)}.sqlite` : null;
  if (newest && st.offsiteFile !== newest && existsSync(join(backupsDir, newest))) void offsite.upload(join(backupsDir, newest));
}

// Production readiness (R6-7, R6-4, R6-8, R8-8): the health view also degrades on stale backups, a full disk or failing sends, and the
// detailed view (HEALTH_SECRET) shows why, with Plaid, the model in use and the WhatsApp template count (server/health.ts, opsHealth.ts).
const sendWindow = createSendWindow();
sendWindow.sample(Date.now());
const plaidCfg = plaidConfig(env);
setOpsSource(createOpsSource({
  now: () => Date.now(), dbFile: store.file ?? null, dataDir, status: backupStatus, backupsOn: realClock, offsiteOn: offsite !== null, sends: sendWindow,
  extra: () => ({
    plaid: { configured: plaidCfg !== null, env: plaidCfg ? (plaidCfg.production ? 'production' : 'sandbox') : null, ukUsesPlaid: providerFor('GB', env) === 'plaid' },
    model: { providers: configuredProviders(env), unpriced: unpriced.length },
    whatsappTemplates: { set: templatesSet, total: templateIds.length },
    erasedOnOpen: store.erasedOnOpen,
  }),
}));
const app = await buildServer({
  store, clock, handlers, env, webDir: join(ROOT, 'web'), llm: llm !== null, log,
  health: { version, clock: clockMode.mode, ticker, bank: { truelayer: providers.truelayer.configured, mono: providers.mono.configured }, counters: () => opsCounts(), modelToday: () => modelGuard.usageToday() },
  // Task 11.4: the request page's first "I've paid" queues "Jay says they've paid the £20. Has it arrived?" (SPLIT_ENABLED=1 only).
  register: (a) => registerLinkRoutes(a, { deps, providers, env, baseUrl, log, onSplitClaimed: splitClaimedHook(deps), onBackground: (p) => { void inflight.track(p); } }),
  // Every signed subscription event: what each one means is decided in billing/stripeEvents.ts (checks the payment, never grants on a mismatch).
  onStripeEvent: (event) => handleStripeEvent(deps, env, event),
  // Security review 4 Dec 2026: a `security:` line (SECURITY_WATCH_ENABLED=1) also goes to the alerts, not only the log.
  onSecurityLine: (line) => alerts?.security(line),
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
// Production readiness (R6-7): once a minute the sends are sampled for the last-hour check, and a change into or out of degraded goes to
// ALERT_WEBHOOK_URL. The same answer the health route gives (the store, the scheduler and the ops checks), worked out here.
const startedAt = Date.now();
const healthTimer = setInterval(() => {
  const t = Date.now();
  sendWindow.sample(t);
  if (!alerts) return;
  let storeOk = false;
  try { storeOk = store.ping ? store.ping() === true : true; } catch { storeOk = false; }
  const h = buildHealth({ now: t, startedAt, version, storeOk, clock: clockMode.mode, ticker, whatsapp: false, imessage: false, llm: false, stripe: false, truelayer: false, mono: false });
  alerts.health(h.ok, h.problems ?? []);
}, 60_000);
healthTimer.unref();
app.addHook('onClose', async () => { clearInterval(healthTimer); });
const host = env.HOST || '127.0.0.1';
// Hardening D3 (OPS-2): someone whose text died with the old process (no reply after it, under 10 minutes ago) gets the fixed line once.
// Started before listen: who gets it is decided before any new text can arrive; the sends themselves run in the background.
void inflight.track(recoverMissedReplies(deps).catch((err) => { say('warn', 'startup', `missed-reply check failed: ${safeError(err)}`); return 0; }));
await app.listen({ port, host });
say('info', 'startup', `Stash Assistant on http://localhost:${port} (WhatsApp: ${twilioConfig(env) ? 'on' : 'off'}, iMessage: ${loopConfig(env) ? 'on' : 'off'}, LLM: ${llm ? `on (${configuredProviders(env).join(' -> ')})` : 'off'})`);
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
// Production readiness (R6-8): the UK line names the provider the UK actually uses, and Plaid (with its environment) is shown too.
const ukProvider = providerFor('GB', env);
const ukReady = ukProvider === 'plaid' ? plaidCfg !== null : ukProvider === 'truelayer' ? providers.truelayer.configured : ukProvider === 'mono' ? providers.mono.configured : ukProvider === 'lunchflow' ? providers.lunchflow.configured : ukProvider === 'fena' ? providers.fena.configured : simulatorOn(env);
const ukName = ukProvider === 'plaid' ? 'Plaid' : ukProvider === 'truelayer' ? 'TrueLayer' : ukProvider === 'mono' ? 'Mono' : ukProvider === 'lunchflow' ? 'Lunch Flow' : ukProvider === 'fena' ? 'Fena' : 'the demo bank';
say('info', 'startup', `Bank linking: UK ${ukReady ? `${ukName} ready` : `${ukName} not set up`}, Nigeria ${providers.mono.configured ? 'Mono ready' : 'not set up'}, Plaid ${plaidCfg ? (plaidCfg.production ? 'production' : 'sandbox') : plaidInUse(env) ? 'chosen but not set up' : 'not set up'}; category library: ${library.size()} entries`);
say('info', 'startup', `Fena (UK bank data): ${providers.fena.configured ? `ready; ${ukProvider === 'fena' ? 'every UK link uses it' : `test numbers only (${fenaConfig(env)?.phones.length ?? 0} on FENA_PHONES)`}` : 'not set up'}`);
say('info', 'startup', `Backups: daily on the volume${realClock ? '' : ' (real clock only: off here)'}, off-box ${offsite ? 'on' : 'not set up'}; alerts ${webhook && textAlert ? 'on (webhook and text)' : webhook ? 'on (webhook)' : textAlert ? 'on (text to the owner)' : 'off (no ALERT_WEBHOOK_URL or ALERT_TEXT_TO)'}`);
