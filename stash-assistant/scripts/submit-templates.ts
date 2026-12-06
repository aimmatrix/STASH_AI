// npm run templates:submit               a DRY RUN: prints every template it would create and submit for WhatsApp approval; writes nothing
// npm run templates:submit -- --submit   creates each missing Content Template on Twilio and requests its WhatsApp approval (task 24.2)
// npm run templates:submit -- --only stash_money_in,stash_weekly_recap   (with or without --submit) only those templates, by their name
//                                         in code; everything else is left alone (e.g. drafts that are not ready to be submitted)
//
// What it submits: every template in src/transport/templates.ts (TEMPLATES, plus WAITLIST_WELCOME_TEMPLATE), once per language in
// TEMPLATE_LANGUAGES (en_GB and en), body word for word, category from categoryOf (MARKETING when the button opens the pay page, UTILITY
// otherwise). A template with a URL button goes as twilio/call-to-action, its address PUBLIC_BASE_URL/<pay|billing|link>/{{n}}. A
// template with a quick-reply button goes as twilio/quick-reply (one action: the button's words, and the template's name as its id).
//
// Order, and when it stops:
//   1. Credentials from env only: TWILIO_ACCOUNT_SID, plus TWILIO_API_KEY + TWILIO_API_SECRET or TWILIO_AUTH_TOKEN (the transport's name).
//      Never printed: the account SID shows its last 4 only, and every log line is scrubbed of each credential value.
//   2. Lists the account's WhatsApp senders. No sender ONLINE (only the sandbox, or none): says so and exits 3, writing nothing.
//   3. Lists the account's content. A (friendly_name, language) that exists is skipped, so a second run creates nothing twice; one that
//      exists but was never submitted for WhatsApp approval gets the approval request only.
//   4. Creates the rest and requests approval for each.
// Dry run with no credentials: skips 2 and 3 (says so) and still prints the plan.
//
// Approval name: the template's own name (e.g. stash_weekly_recap) for BOTH languages. Meta keys a template by (name, language) and groups
// the languages under one name, which is what we want; the Content friendly_name is the same name, so the pair is unique per language.
//
// A body that changed after approval (TemplateDef.revision in src/transport/templates.ts) goes under <name>_v<revision>: Twilio content
// cannot be edited, and Meta already holds the old words under the old name. The env var keeps the template's own name.
//
// Exit codes: 0 ok, 2 usage, credentials or a plan problem, 3 no registered WhatsApp sender, 1 any Twilio API failure.
import { pathToFileURL } from 'node:url';
import type { TemplateLang } from '../src/types';
import { categoryOf, QUICK_REPLY_MAX_CHARS, submitName, TEMPLATE_LANGUAGES, TEMPLATE_NAMES, TEMPLATES, WAITLIST_WELCOME_TEMPLATE, type TemplateCategory, type TemplateDef } from '../src/transport/templates';

type Env = Record<string, string | undefined>;
type Log = (line: string) => void;
type FetchLike = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) => Promise<{
  ok: boolean; status: number; json(): Promise<unknown>; text(): Promise<string>;
}>;

export const SENDERS_URL = 'https://messaging.twilio.com/v2/Channels/Senders?Channel=whatsapp&PageSize=50';
export const CONTENT_LIST_URL = 'https://content.twilio.com/v1/ContentAndApprovals?PageSize=500';
export const CONTENT_CREATE_URL = 'https://content.twilio.com/v1/Content';
export const approvalUrl = (sid: string): string => `https://content.twilio.com/v1/Content/${sid}/ApprovalRequests/whatsapp`;
/** Pages followed at most per listing (a guard against a next_page_url loop). */
const MAX_PAGES = 50;

// ---------------------------------------------------------------------------
// Sample values (Meta needs an example for every variable). Self-evident examples, in order, beside each name.
// ---------------------------------------------------------------------------

/** The example value of a URL button's variable (the person's token, which ends the address). */
export const BUTTON_TOKEN_SAMPLE = 'a1b2c3d4e5';

export const SAMPLES: Record<string, readonly string[]> = {
  stash_weekly_recap: ['£182', '£200', '£210', '£30'],
  stash_weekly_recap_late: ['£182', '£200', '£210', '£30'],
  stash_daily_morning: ['Sam', '£24', '£96'],
  stash_daily_morning_why: ['Sam', 'Your rent of £650 goes out tomorrow.', '£24', '£96'],
  stash_over_today: ['£41', '£11', '£30', '£89'],
  stash_over_week: ['£18', '£200'],
  stash_over_on_day: ['Saturday', '£52', '£22', '£30'],
  stash_over_yesterday: ['Sam', '£44', '£14', '£30'],
  stash_evening_new_daily: ['£12', '£31', 'for the next 3 days'],
  stash_evening_week_left: ['£12', '£40'],
  stash_evening_week_over: ['£12', '£15'],
  stash_bill_heads_up: ['Octopus Energy', '£64.20', 'tomorrow'],
  stash_pay_landed: ['Acme Ltd pay', '£1,850', '£240'],
  stash_subscription_reminder: ['tomorrow', 'Netflix £10.99, Spotify £11.99'],
  stash_plan_tomorrow: ['£28', '£60'],
  stash_plan_today: ['£28', '£60'],
  stash_trial_ends_tomorrow: ['£4.99 a month'],
  stash_trial_ends_tomorrow_link_sent: ['£4.99 a month'],
  stash_trial_pay_link: ['tomorrow', '£4.99 a month'],
  stash_trial_ended_link: ['£4.99 a month'],
  stash_founder_ends_tomorrow: ['Sat 14 Nov', '£4.99 a month'],
  stash_founder_pay_link: ['Sat 14 Nov', '£4.99 a month'],
  stash_founder_ended_link: ['£4.99 a month'],
  stash_payment_check: [],
  stash_trial_price_pending: [],
  stash_paid_thanks: ['£4.99 a month'],
  stash_payment_failed: [],
  stash_subscription_ended: ['£4.99 a month'],
  stash_refund_ended: [],
  stash_refund_ended_no_restart: [],
  stash_bank_link_ended: [],
  stash_bank_link_upgrade: [],
  stash_bank_relinked: [],
  stash_split_paid: ['Jay', '£15'],
  stash_split_check: ['£15', 'J SMITH', 'Jay'],
  stash_owe_reminder: ['Jay', '£20'],
  stash_large_payment: ['£240', 'Currys', 'today', '£31'],
  // Owner, 3 Dec 2026 (WhatsApp after 24 hours).
  stash_money_in: ['£50 from Junaid Dikko'],
  stash_booked_payment_due: ['£20', 'Jay'],
  stash_question_waiting: [],
  stash_habits_update: [],
  // Security S4.4 (private mode): the hidden form, no variables.
  stash_hidden_morning: [],
  stash_hidden_evening: [],
  stash_hidden_weekly: [],
  stash_hidden_update: [],
  [WAITLIST_WELCOME_TEMPLATE.name]: [],
};

// ---------------------------------------------------------------------------
// The plan (pure)
// ---------------------------------------------------------------------------

export interface SourceTemplate {
  name: string;
  /** The name on Twilio and Meta when it differs from `name`: `<name>_v<revision>` for a body that changed after approval. */
  submitName?: string;
  body: string;
  /** How many body variables ({{1}}..{{n}}). */
  bodyVars: number;
  category: TemplateCategory;
  button?: TemplateDef['button'];
  quick?: TemplateDef['quick'];
}

export interface PlanItem {
  /** The name it is created and submitted under (friendly_name and the approval name): `<name>_v2` for a changed body. */
  name: string;
  /** The template's name in code when it differs from `name`: its env var is still WA_TEMPLATE_<this name>_<LANG>. */
  codeName?: string;
  language: TemplateLang;
  category: TemplateCategory;
  body: string;
  variables: Record<string, string>;
  button?: { text: string; url: string };
  /** A quick-reply button: its words, and the id Twilio hands back with a tap (the template's name in code). */
  quick?: { text: string; id: string };
}

/** Every template the code can send, plus the waitlist welcome. */
export function sourceTemplates(): SourceTemplate[] {
  const out: SourceTemplate[] = TEMPLATE_NAMES.map((name) => {
    const def: TemplateDef = TEMPLATES[name];
    const as = submitName(name, def);
    return { name, ...(as !== name ? { submitName: as } : {}), body: def.body, bodyVars: def.vars.length, category: categoryOf(name), ...(def.button ? { button: def.button } : {}), ...(def.quick ? { quick: def.quick } : {}) };
  });
  out.push({ name: WAITLIST_WELCOME_TEMPLATE.name, body: WAITLIST_WELCOME_TEMPLATE.body, bodyVars: WAITLIST_WELCOME_TEMPLATE.vars.length, category: WAITLIST_WELCOME_TEMPLATE.category });
  return out;
}

/** PUBLIC_BASE_URL as a button base (https, no trailing slash), or null. */
export function buttonBase(env: Env): string | null {
  const v = env.PUBLIC_BASE_URL?.trim().replace(/\/+$/, '');
  return v && /^https:\/\/[^\s/]+/.test(v) ? v : null;
}

const PLACEHOLDER_BASE = 'https://<PUBLIC_BASE_URL>';

/**
 * One item per template per language. `problems` lists anything that must be fixed before a submit: a name Meta would refuse, a
 * template with no (or the wrong number of) sample values, a button template with no PUBLIC_BASE_URL.
 */
export function buildPlan(templates: readonly SourceTemplate[], base: string | null, samples: Record<string, readonly string[]> = SAMPLES): { items: PlanItem[]; problems: string[] } {
  const items: PlanItem[] = [];
  const problems: string[] = [];
  let missingBase = false;
  for (const t of templates) {
    const as = t.submitName ?? t.name;
    if (!/^[a-z0-9_]+$/.test(as)) problems.push(`${as}: the name must be lowercase letters, digits and underscores only.`);
    const s = samples[t.name];
    if (!s || s.length !== t.bodyVars) {
      problems.push(`${t.name}: needs ${t.bodyVars} sample value(s) in SAMPLES (scripts/submit-templates.ts), has ${s ? s.length : 'none'}.`);
    }
    const values = (s ?? []).slice(0, t.bodyVars);
    const variables: Record<string, string> = Object.fromEntries(values.map((v, i) => [String(i + 1), v]));
    let button: PlanItem['button'];
    if (t.button) {
      const n = t.bodyVars + 1;
      variables[String(n)] = BUTTON_TOKEN_SAMPLE;
      if (!base) missingBase = true;
      button = { text: t.button.text, url: `${base ?? PLACEHOLDER_BASE}/${t.button.path}/{{${n}}}` };
    }
    if (t.quick && t.button) problems.push(`${t.name}: a template takes a URL button or a quick reply, not both.`);
    if (t.quick && (t.quick.text.length === 0 || t.quick.text.length > QUICK_REPLY_MAX_CHARS)) problems.push(`${t.name}: the quick-reply button's words must be 1 to ${QUICK_REPLY_MAX_CHARS} characters.`);
    const quick = t.quick ? { text: t.quick.text, id: t.name } : undefined;
    for (const language of TEMPLATE_LANGUAGES) {
      items.push({ name: as, ...(as !== t.name ? { codeName: t.name } : {}), language, category: t.category, body: t.body, variables: { ...variables }, ...(button ? { button } : {}), ...(quick ? { quick } : {}) });
    }
  }
  if (missingBase) problems.push('PUBLIC_BASE_URL (https) is not set: the URL buttons have no address.');
  return { items, problems };
}

/** The JSON body of POST /v1/Content for a plan item. */
export function contentBody(item: PlanItem): Record<string, unknown> {
  const types = item.button
    ? { 'twilio/call-to-action': { body: item.body, actions: [{ type: 'URL', title: item.button.text, url: item.button.url }] } }
    : item.quick
      ? { 'twilio/quick-reply': { body: item.body, actions: [{ title: item.quick.text, id: item.quick.id }] } }
      : { 'twilio/text': { body: item.body } };
  return { friendly_name: item.name, language: item.language, variables: item.variables, types };
}

// ---------------------------------------------------------------------------
// Senders and existing content (pure)
// ---------------------------------------------------------------------------

export interface Sender { sid?: string; status?: string; sender_id?: string }
export interface ExistingContent {
  friendly_name?: string;
  language?: string;
  sid?: string;
  approval_requests?: { status?: string | null; name?: string | null } | null;
}

/** Registered WhatsApp senders that can send: status ONLINE. The sandbox is not listed here, so no ONLINE sender means sandbox only. */
export function onlineSenders(senders: readonly Sender[]): Sender[] {
  return senders.filter((s) => (s.status ?? '').toUpperCase() === 'ONLINE' && (s.sender_id ?? '').startsWith('whatsapp:'));
}

/** A phone number with every digit but the last 4 hidden. */
export function maskPhone(id: string): string {
  const digits = id.replace(/\D/g, '').length;
  let seen = 0;
  return id.replace(/\d/g, (d) => (++seen > digits - 4 ? d : '*'));
}

/** The last 4 characters only. */
export function maskTail(v: string): string {
  return v.length <= 4 ? '****' : `${'*'.repeat(Math.min(8, v.length - 4))}${v.slice(-4)}`;
}

/** Was this content never submitted for WhatsApp approval? (No approval record, no status, or Twilio's "unsubmitted".) */
export function needsApproval(c: ExistingContent): boolean {
  const status = (c.approval_requests?.status ?? '').trim().toLowerCase();
  return !c.approval_requests || status === '' || status === 'unsubmitted';
}

export type Decision =
  | { action: 'create' }
  | { action: 'approve_only'; sid: string }
  | { action: 'skip'; sid: string; status: string };

/** What to do for one plan item given what the account already holds (matched on friendly_name and language). */
export function decide(item: PlanItem, existing: readonly ExistingContent[]): Decision {
  const found = existing.find((c) => c.friendly_name === item.name && c.language === item.language && c.sid);
  if (!found || !found.sid) return { action: 'create' };
  if (needsApproval(found)) return { action: 'approve_only', sid: found.sid };
  return { action: 'skip', sid: found.sid, status: String(found.approval_requests?.status) };
}

// ---------------------------------------------------------------------------
// Credentials
// ---------------------------------------------------------------------------

export interface Creds { accountSid: string; user: string; pass: string }

/** TWILIO_ACCOUNT_SID plus TWILIO_API_KEY + TWILIO_API_SECRET (preferred) or TWILIO_AUTH_TOKEN; null when incomplete. */
export function credentials(env: Env): Creds | null {
  const accountSid = env.TWILIO_ACCOUNT_SID?.trim();
  if (!accountSid) return null;
  const key = env.TWILIO_API_KEY?.trim();
  const secret = env.TWILIO_API_SECRET?.trim();
  if (key && secret) return { accountSid, user: key, pass: secret };
  const token = env.TWILIO_AUTH_TOKEN?.trim();
  if (token) return { accountSid, user: accountSid, pass: token };
  return null;
}

/** A log that never lets a credential through, whatever the line holds (a Twilio error message included). */
export function scrubbedLog(log: Log, secrets: readonly string[]): Log {
  const list = secrets.filter((s) => s.length >= 4).sort((a, b) => b.length - a.length);
  return (line) => log(list.reduce((l, s) => l.split(s).join('***'), line));
}

// ---------------------------------------------------------------------------
// Twilio calls
// ---------------------------------------------------------------------------

class ApiError extends Error {}

async function call(fetchImpl: FetchLike, auth: string, url: string, body?: Record<string, unknown>): Promise<unknown> {
  const init: { method: string; headers: Record<string, string>; body?: string } = body
    ? { method: 'POST', headers: { Authorization: auth, 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) }
    : { method: 'GET', headers: { Authorization: auth, Accept: 'application/json' } };
  let res: Awaited<ReturnType<FetchLike>>;
  try {
    res = await fetchImpl(url, init);
  } catch (e) {
    throw new ApiError(`${init.method} ${pathOf(url)} failed: ${e instanceof Error ? e.message : 'no response'}`);
  }
  if (!res.ok) {
    let detail = '';
    try {
      const j = (await res.json()) as { message?: string; code?: number };
      detail = [j.message, j.code ? `(code ${j.code})` : ''].filter(Boolean).join(' ');
    } catch { /* no JSON body */ }
    throw new ApiError(`${init.method} ${pathOf(url)} -> HTTP ${res.status}${detail ? `: ${detail}` : ''}`);
  }
  return res.json();
}

const pathOf = (url: string): string => { try { return new URL(url).pathname; } catch { return url; } };

async function listAll<T>(fetchImpl: FetchLike, auth: string, first: string, key: string): Promise<T[]> {
  const out: T[] = [];
  let url: string | null = first;
  for (let page = 0; url && page < MAX_PAGES; page++) {
    const j = (await call(fetchImpl, auth, url)) as Record<string, unknown> & { meta?: { next_page_url?: string | null } };
    const rows = j[key];
    if (Array.isArray(rows)) out.push(...(rows as T[]));
    url = j.meta?.next_page_url || null;
  }
  return out;
}

// ---------------------------------------------------------------------------
// The run
// ---------------------------------------------------------------------------

const USAGE = 'Usage: npm run templates:submit [-- --submit] [--only name,name]   (dry run by default)';

function printItem(log: Log, verb: string, item: PlanItem): void {
  log(`${verb} ${item.name} [${item.language}] ${item.category}${item.codeName ? ` (new wording of ${item.codeName}: its SID goes in the same WA_TEMPLATE_ setting)` : ''}`);
  log(`    body: ${item.body}`);
  if (Object.keys(item.variables).length > 0) log(`    samples: ${JSON.stringify(item.variables)}`);
  if (item.button) log(`    button: "${item.button.text}" -> ${item.button.url}`);
  if (item.quick) log(`    quick reply: "${item.quick.text}"`);
}

export async function run(argv: readonly string[], env: Env, fetchImpl: FetchLike, rawLog: Log): Promise<number> {
  // --only a,b (or --only=a,b): the templates to plan, by their name in code. A name that is not a template is a usage error.
  let only: string[] | null = null;
  const rest: string[] = [];
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    const list = a === '--only' ? argv[i += 1] : a.startsWith('--only=') ? a.slice('--only='.length) : undefined;
    if (a === '--only' || a.startsWith('--only=')) {
      only = (list ?? '').split(',').map((n) => n.trim()).filter(Boolean);
      if (only.length === 0) { rawLog(USAGE); return 2; }
    } else rest.push(a);
  }
  const unknown = rest.filter((a) => a !== '--submit');
  if (unknown.length > 0) { rawLog(USAGE); return 2; }
  const all = sourceTemplates();
  const stray = (only ?? []).filter((n) => !all.some((t) => t.name === n));
  if (stray.length > 0) { rawLog(`Not a template: ${stray.join(', ')}`); rawLog(USAGE); return 2; }
  const chosen = only ? all.filter((t) => only!.includes(t.name)) : all;
  const submit = argv.includes('--submit');
  const creds = credentials(env);
  const auth = creds ? `Basic ${Buffer.from(`${creds.user}:${creds.pass}`).toString('base64')}` : '';
  const log = creds ? scrubbedLog(rawLog, [creds.accountSid, creds.user, creds.pass, auth, auth.replace(/^Basic /, '')]) : rawLog;

  log(submit ? 'SUBMIT: creating missing templates and requesting WhatsApp approval.' : 'DRY RUN: nothing will be created or submitted (add --submit to do it).');
  if (only) log(`ONLY: ${chosen.map((t) => t.name).join(', ')}. Every other template is left alone.`);
  const { items, problems } = buildPlan(chosen, buttonBase(env));

  if (!creds) {
    if (submit) {
      log('Twilio credentials missing: set TWILIO_ACCOUNT_SID and TWILIO_API_KEY + TWILIO_API_SECRET (or TWILIO_AUTH_TOKEN).');
      return 2;
    }
    log('No Twilio credentials in env: skipping the WhatsApp sender and existing-content listing. The plan below assumes nothing exists yet.');
  }
  if (submit && problems.length > 0) {
    for (const p of problems) log(`PROBLEM: ${p}`);
    log('Not submitting until these are fixed.');
    return 2;
  }

  let existing: ExistingContent[] = [];
  try {
    if (creds) {
      log(`Twilio account ${maskTail(creds.accountSid)}.`);
      const senders = await listAll<Sender>(fetchImpl, auth, SENDERS_URL, 'senders');
      if (senders.length === 0) log('WhatsApp senders: none.');
      for (const s of senders) log(`WhatsApp sender ${maskPhone(s.sender_id ?? '?')} status ${s.status ?? '?'}`);
      if (onlineSenders(senders).length === 0) {
        log('No registered WhatsApp sender: only the sandbox. Not submitting.');
        return 3;
      }
      existing = await listAll<ExistingContent>(fetchImpl, auth, CONTENT_LIST_URL, 'contents');
      log(`Existing content templates on the account: ${existing.length}.`);
    }

    const counts = { create: 0, approve_only: 0, skip: 0 };
    for (const item of items) {
      const d = decide(item, existing);
      counts[d.action]++;
      if (d.action === 'skip') { log(`SKIP ${item.name} [${item.language}]: exists (${d.sid}), approval ${d.status}`); continue; }
      if (d.action === 'approve_only') {
        log(`${submit ? 'SUBMIT APPROVAL' : 'WOULD SUBMIT APPROVAL'} ${item.name} [${item.language}] ${item.category}: exists (${d.sid}), never submitted`);
        if (submit) await call(fetchImpl, auth, approvalUrl(d.sid), { name: item.name, category: item.category });
        continue;
      }
      printItem(log, submit ? 'CREATE' : 'WOULD CREATE', item);
      if (submit) {
        const created = (await call(fetchImpl, auth, CONTENT_CREATE_URL, contentBody(item))) as { sid?: string };
        if (!created.sid) throw new ApiError(`POST /v1/Content for ${item.name} [${item.language}] returned no sid`);
        await call(fetchImpl, auth, approvalUrl(created.sid), { name: item.name, category: item.category });
        log(`    created ${created.sid}, approval requested (${item.category})`);
      }
    }

    for (const p of problems) log(`PROBLEM: ${p}`);
    const templates = new Set(items.map((i) => i.name)).size;
    log(`${templates} templates x ${TEMPLATE_LANGUAGES.length} languages = ${items.length} submissions: ${counts.create} to create, ${counts.approve_only} approval only, ${counts.skip} already there.`);
    log(submit ? 'Done. Put each approved SID in its WA_TEMPLATE_<NAME>_<LANG> env var once Meta approves it.' : 'Dry run: nothing was created or submitted.');
    return 0;
  } catch (e) {
    if (e instanceof ApiError) {
      log(`Twilio API error: ${e.message}`);
      log('Stopped. Safe to run again: what was created is skipped next time.');
      return 1;
    }
    throw e;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const code = await run(process.argv.slice(2), process.env as Env, globalThis.fetch as unknown as FetchLike, (l) => console.log(l));
  process.exit(code);
}
