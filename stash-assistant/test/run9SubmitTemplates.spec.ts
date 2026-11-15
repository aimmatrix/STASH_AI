// Run 9 task 24.2: scripts/submit-templates.ts, with a fake fetch (no network).
import { describe, expect, it } from 'vitest';
import {
  approvalUrl, buildPlan, CONTENT_CREATE_URL, CONTENT_LIST_URL, decide, maskPhone, onlineSenders, run, SAMPLES, SENDERS_URL, sourceTemplates,
  type ExistingContent, type Sender,
} from '../scripts/submit-templates';
import { TEMPLATE_LANGUAGES, TEMPLATE_NAMES, varCount, WAITLIST_WELCOME_TEMPLATE } from '../src/transport/templates';

const SID = 'AC0123456789abcdef0123456789abcd';
const TOKEN = 'tok_secret_value_9876';
const ENV = { TWILIO_ACCOUNT_SID: SID, TWILIO_AUTH_TOKEN: TOKEN, PUBLIC_BASE_URL: 'https://stash.example' };
const ONLINE: Sender = { sid: 'XE1', status: 'ONLINE', sender_id: 'whatsapp:+447700900123' };

interface Call { url: string; method: string; body?: unknown; headers?: Record<string, string> }

function fakeTwilio(o: { senders?: Sender[]; contents?: ExistingContent[]; failOn?: string } = {}) {
  const calls: Call[] = [];
  let n = 0;
  const reply = (status: number, j: unknown) => ({ ok: status < 400, status, json: async () => j, text: async () => JSON.stringify(j) });
  const fetchImpl = async (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) => {
    const method = init?.method ?? 'GET';
    calls.push({ url, method, headers: init?.headers, body: init?.body ? JSON.parse(init.body) : undefined });
    if (o.failOn && url.startsWith(o.failOn)) return reply(400, { code: 20001, message: `Bad request (echo ${TOKEN})`, status: 400 });
    if (url === SENDERS_URL) return reply(200, { senders: o.senders ?? [ONLINE], meta: { next_page_url: null } });
    if (url === CONTENT_LIST_URL) return reply(200, { contents: o.contents ?? [], meta: { next_page_url: null } });
    if (url === CONTENT_CREATE_URL && method === 'POST') return reply(201, { sid: `HX${String(++n).padStart(32, '0')}` });
    if (url.endsWith('/ApprovalRequests/whatsapp') && method === 'POST') return reply(201, { status: 'received' });
    return reply(404, { message: 'not found' });
  };
  return { calls, fetchImpl, writes: () => calls.filter((c) => c.method !== 'GET') };
}

function capture() {
  const lines: string[] = [];
  return { lines, log: (l: string) => { lines.push(l); } };
}

const TOTAL = (TEMPLATE_NAMES.length + 1) * TEMPLATE_LANGUAGES.length;

describe('submit-templates: plan', () => {
  it('every template has self-evident samples of the right count, and both languages are planned', () => {
    for (const name of TEMPLATE_NAMES) {
      const buttonVar = varCount(name) - (SAMPLES[name]?.length ?? -99);
      expect([0, 1], name).toContain(buttonVar);
    }
    const { items, problems } = buildPlan(sourceTemplates(), 'https://stash.example');
    expect(problems).toEqual([]);
    expect(items).toHaveLength(TOTAL);
    expect(items.filter((i) => i.name === WAITLIST_WELCOME_TEMPLATE.name).map((i) => i.language)).toEqual(['en_GB', 'en']);
    const pay = items.find((i) => i.name === 'stash_trial_pay_link')!;
    expect(pay.category).toBe('MARKETING');
    expect(pay.button).toEqual({ text: 'Keep Stash', url: 'https://stash.example/pay/{{3}}' });
    expect(Object.keys(pay.variables)).toEqual(['1', '2', '3']);
  });

  it('a template with no samples, or a button with no PUBLIC_BASE_URL, is a problem', () => {
    const { problems } = buildPlan([{ name: 'stash_new', body: 'Hi {{1}} there.', bodyVars: 1, category: 'UTILITY', button: { text: 'Go', path: 'link' } }], null, {});
    expect(problems.join('\n')).toMatch(/stash_new: needs 1 sample/);
    expect(problems.join('\n')).toMatch(/PUBLIC_BASE_URL/);
  });

  it('sender check: only ONLINE WhatsApp senders count; phones masked to the last 4', () => {
    expect(onlineSenders([{ status: 'OFFLINE', sender_id: 'whatsapp:+1' }, { status: 'CREATING', sender_id: 'whatsapp:+2' }])).toEqual([]);
    expect(onlineSenders([ONLINE])).toHaveLength(1);
    expect(maskPhone('whatsapp:+447700900123')).toBe('whatsapp:+********0123');
  });

  it('skip logic: matched on (friendly_name, language)', () => {
    const item = buildPlan(sourceTemplates(), 'https://x.example').items.find((i) => i.name === 'stash_owe_reminder' && i.language === 'en')!;
    expect(decide(item, [])).toEqual({ action: 'create' });
    expect(decide(item, [{ friendly_name: 'stash_owe_reminder', language: 'en_GB', sid: 'HX1', approval_requests: { status: 'approved' } }])).toEqual({ action: 'create' });
    expect(decide(item, [{ friendly_name: 'stash_owe_reminder', language: 'en', sid: 'HX1', approval_requests: { status: 'pending' } }]).action).toBe('skip');
    expect(decide(item, [{ friendly_name: 'stash_owe_reminder', language: 'en', sid: 'HX1', approval_requests: null }])).toEqual({ action: 'approve_only', sid: 'HX1' });
    expect(decide(item, [{ friendly_name: 'stash_owe_reminder', language: 'en', sid: 'HX1', approval_requests: { status: 'unsubmitted' } }])).toEqual({ action: 'approve_only', sid: 'HX1' });
  });
});

describe('submit-templates: run', () => {
  it('dry run with credentials lists but makes no write', async () => {
    const t = fakeTwilio();
    const c = capture();
    expect(await run([], ENV, t.fetchImpl, c.log)).toBe(0);
    expect(t.writes()).toEqual([]);
    expect(t.calls.map((x) => x.url)).toEqual([SENDERS_URL, CONTENT_LIST_URL]);
    expect(c.lines.join('\n')).toMatch(/WOULD CREATE stash_weekly_recap \[en_GB\] UTILITY/);
  });

  it('dry run with no credentials: no network at all, still prints the plan', async () => {
    const t = fakeTwilio();
    const c = capture();
    expect(await run([], {}, t.fetchImpl, c.log)).toBe(0);
    expect(t.calls).toEqual([]);
    expect(c.lines.join('\n')).toMatch(/No Twilio credentials/);
    expect(c.lines.filter((l) => l.startsWith('WOULD CREATE'))).toHaveLength(TOTAL);
  });

  it('--submit with no credentials exits 2', async () => {
    const t = fakeTwilio();
    expect(await run(['--submit'], {}, t.fetchImpl, capture().log)).toBe(2);
    expect(t.calls).toEqual([]);
    expect(await run(['--bogus'], ENV, t.fetchImpl, capture().log)).toBe(2);
  });

  it('sandbox only: exits 3 with no write, even with --submit', async () => {
    for (const senders of [[], [{ sid: 'XE2', status: 'OFFLINE', sender_id: 'whatsapp:+14155238886' }]]) {
      const t = fakeTwilio({ senders });
      const c = capture();
      expect(await run(['--submit'], ENV, t.fetchImpl, c.log)).toBe(3);
      expect(t.writes()).toEqual([]);
      expect(c.lines).toContain('No registered WhatsApp sender: only the sandbox. Not submitting.');
    }
  });

  it('--submit creates both languages and requests approval for each, with the code category', async () => {
    const t = fakeTwilio();
    expect(await run(['--submit'], ENV, t.fetchImpl, capture().log)).toBe(0);
    const creates = t.writes().filter((w) => w.url === CONTENT_CREATE_URL);
    const approvals = t.writes().filter((w) => w.url.endsWith('/ApprovalRequests/whatsapp'));
    expect(creates).toHaveLength(TOTAL);
    expect(approvals).toHaveLength(TOTAL);
    const recap = creates.filter((w) => (w.body as { friendly_name: string }).friendly_name === 'stash_weekly_recap');
    expect(recap.map((w) => (w.body as { language: string }).language)).toEqual(['en_GB', 'en']);
    expect(recap[0].body).toMatchObject({ variables: { 1: '£182', 2: '£200', 3: '£210', 4: '£30' }, types: { 'twilio/text': { body: expect.stringContaining('Your week with Stash') } } });
    const pay = creates.find((w) => (w.body as { friendly_name: string }).friendly_name === 'stash_trial_pay_link')!;
    expect(pay.body).toMatchObject({ types: { 'twilio/call-to-action': { actions: [{ type: 'URL', title: 'Keep Stash', url: 'https://stash.example/pay/{{3}}' }] } } });
    expect(approvals.map((a) => a.body)).toContainEqual({ name: 'stash_trial_pay_link', category: 'MARKETING' });
    expect(approvals.map((a) => a.body)).toContainEqual({ name: 'stash_weekly_recap', category: 'UTILITY' });
    expect(t.calls[0].headers?.Authorization).toBe(`Basic ${Buffer.from(`${SID}:${TOKEN}`).toString('base64')}`);
  });

  it('safe to run twice: an existing (name, language) is skipped; existing but unsubmitted only gets the approval', async () => {
    const t = fakeTwilio({
      contents: [
        { friendly_name: 'stash_weekly_recap', language: 'en_GB', sid: 'HXaaa', approval_requests: { status: 'approved', name: 'stash_weekly_recap' } },
        { friendly_name: 'stash_weekly_recap', language: 'en', sid: 'HXbbb', approval_requests: { status: 'unsubmitted' } },
      ],
    });
    expect(await run(['--submit'], ENV, t.fetchImpl, capture().log)).toBe(0);
    const recapCreates = t.writes().filter((w) => w.url === CONTENT_CREATE_URL && (w.body as { friendly_name: string }).friendly_name === 'stash_weekly_recap');
    expect(recapCreates).toEqual([]);
    expect(t.writes().filter((w) => w.url === approvalUrl('HXaaa'))).toEqual([]);
    expect(t.writes().filter((w) => w.url === approvalUrl('HXbbb')).map((w) => w.body)).toEqual([{ name: 'stash_weekly_recap', category: 'UTILITY' }]);
    expect(t.writes().filter((w) => w.url === CONTENT_CREATE_URL)).toHaveLength(TOTAL - 2);
  });

  it('an API error exits 1 with the status and message, and no credential appears in any log line', async () => {
    const env = { TWILIO_ACCOUNT_SID: SID, TWILIO_API_KEY: 'SKkey0123456789abcdef', TWILIO_API_SECRET: TOKEN, PUBLIC_BASE_URL: 'https://stash.example' };
    const t = fakeTwilio({ failOn: CONTENT_CREATE_URL });
    const c = capture();
    expect(await run(['--submit'], env, t.fetchImpl, c.log)).toBe(1);
    const all = c.lines.join('\n');
    expect(all).toMatch(/HTTP 400: Bad request/);
    expect(all).toMatch(/code 20001/);
    const basic = Buffer.from(`${env.TWILIO_API_KEY}:${TOKEN}`).toString('base64');
    for (const secret of [SID, TOKEN, env.TWILIO_API_KEY, basic]) expect(all).not.toContain(secret);
    expect(all).toContain(SID.slice(-4));
  });

  it('no credential in any line of a full submit run either', async () => {
    const t = fakeTwilio();
    const c = capture();
    await run(['--submit'], ENV, t.fetchImpl, c.log);
    for (const l of c.lines) { expect(l).not.toContain(SID); expect(l).not.toContain(TOKEN); }
  });
});
