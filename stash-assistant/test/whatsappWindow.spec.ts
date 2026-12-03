// Task 8.1: WhatsApp's 24-hour window and templates.
//   - Inside 24 hours of the person's last WhatsApp message: free text, as before. Outside it (and at exactly 24 hours, and whenever the
//     time is missing or odd): only an approved template, sent with Twilio's Content API (ContentSid + ContentVariables), the SID read from
//     env per template and language. iMessage has no window.
//   - One table (transport/templates.ts KIND_RULES) decides every OutboundKind; docs/whatsapp-templates.md says the same.
//   - Outside the window at most ONE template a day, carrying the lead part only; a missing SID sends nothing, is recorded as no_template,
//     does not use the day, and the part stays owed.
//   - A send refused or not attempted (stopped, untrusted, no window, no template, template cap, the provider said no) does not use up the
//     day (flags.lastProactiveDay). A timeout still does (it may have gone).
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createClock, londonAt } from '../src/clock';
import { createStore, newUserState } from '../src/store/store';
import { createSender } from '../src/transport';
import { afterNewTxns } from '../src/brain/events';
import { completeRelink } from '../src/bank/sync';
import { bankWorld } from './support/fakeBank';
import { sendIMessage } from '../src/transport/loopmessage';
import {
  KIND_RULES, MAX_TEMPLATES_A_DAY, OUTSIDE_WINDOW_CARRIES, PAY_LINK_CATEGORY, TEMPLATES, TEMPLATE_LANGUAGES, TEMPLATE_NAMES, WINDOW_MS,
  billHeadsUpTemplate, billingTemplate, categoryOf, deliveryNotSent, founderEndedLinkTemplate, founderEndsTomorrowTemplate, founderPayLinkTemplate,
  paidThanksTemplate, paymentCheckTemplate, paymentFailedTemplate, refundEndedTemplate, subscriptionEndedTemplate, templateOpts, dailyMorningTemplate, eveningTemplate, overAlertTemplate, overYesterdayTemplate,
  payLandedTemplate, planTemplate, relinkTemplate, subReminderTemplate, templateEnvName, templateLanguage, trialTemplate, validCall,
  outsideDailyLimit, varCount, weeklyRecapTemplate, windowOpen, type TemplateName,
} from '../src/transport/templates';
import { onboardUser } from '../src/brain/onboard';
import { receiveInbound } from '../src/server/inbound';
import { advanceTo } from '../src/scheduler/scheduler';
import { money } from '../src/copy/format';
import { ceilToPound, floorToPound, moneyMentions, withCurrency } from '../src/money';
import type { DayState, Deps, OutboundKind, Store, TemplateCall, Txn, UserState, WeekReview } from '../src/types';

const UK = '+447700900123';
const NG = '+2348012345678';
const NOW = '2026-11-11T12:00:00.000Z'; // Wednesday, London = UTC in November
const HOUR = 3_600_000;
const BASE_ENV = {
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'twilio-secret', TWILIO_WHATSAPP_FROM: 'whatsapp:+14155238886',
  ALLOWED_WHATSAPP_NUMBERS: `${UK},${NG}`,
};
/** A made-up Content SID, different for every template and language. */
const sidOf = (name: string, lang: string) => `HX${createHash('md5').update(`${name}:${lang}`).digest('hex')}`;
function sids(names: readonly string[] = TEMPLATE_NAMES, langs: readonly string[] = TEMPLATE_LANGUAGES): Record<string, string> {
  const out: Record<string, string> = {};
  for (const n of names) for (const l of langs) out[templateEnvName(n as TemplateName, l as 'en_GB' | 'en')] = sidOf(n, l);
  return out;
}

const declaredKinds = (): OutboundKind[] => {
  const types = readFileSync(new URL('../src/types.ts', import.meta.url), 'utf8');
  const block = /export type OutboundKind =([\s\S]*?);/.exec(types)?.[1] ?? '';
  return [...block.replace(/\/\/.*$/gm, '').matchAll(/'([a-z_]+)'/g)].map((m) => m[1] as OutboundKind);
};
/** A valid call for the kind's first template (placeholder figures: the sender only checks shape). */
const anyCall = (kind: OutboundKind): TemplateCall | undefined => {
  const rule = KIND_RULES[kind];
  if (rule.outside !== 'template') return undefined;
  const name = rule.templates[0];
  return { name, vars: Array.from({ length: varCount(name) }, (_, i) => `£${i + 1}`) };
};

interface Call { url: string; params: URLSearchParams }

/** One person who has texted Stash on WhatsApp, a real sender with Twilio mocked. */
function setup(o: { phone?: string; lastInboundAt?: string; env?: Record<string, string>; now?: string; respond?: (p: URLSearchParams) => Response | Promise<Response> } = {}) {
  const store: Store = createStore();
  const clock = createClock(o.now ?? NOW);
  const state = newUserState({
    userId: 'u1', name: 'sam', phone: o.phone ?? UK, personaId: 'sam', tz: 'Europe/London',
    dailyReminders: false, paused: false, consentAt: '', joinedAt: '',
  }, []);
  state.flags.sendToWhatsApp = true;
  state.flags.lastInboundAt = o.lastInboundAt ?? new Date(new Date(o.now ?? NOW).getTime() - 30 * HOUR).toISOString();
  store.put(state);
  const calls: Call[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    const params = new URLSearchParams(String(init.body));
    calls.push({ url, params });
    return o.respond ? o.respond(params) : new Response(JSON.stringify({ sid: `SM${calls.length}` }), { status: 201 });
  }) as unknown as typeof fetch;
  const env: Record<string, string> = { ...BASE_ENV, ...(o.env ?? sids()) };
  const logs: string[] = [];
  const send = createSender({ store, clock, env, fetchImpl, log: (l) => logs.push(l) });
  return { store, clock, env, send, calls, logs, state: () => store.require('u1') };
}

// =====================================================================================================================
describe('1. the window', () => {
  const now = new Date(NOW);
  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();

  it('open inside 24 hours of their last message, closed at exactly 24 hours and after', () => {
    expect(windowOpen(ago(0), now)).toBe(true);
    expect(windowOpen(ago(WINDOW_MS - 1000), now)).toBe(true);
    expect(windowOpen(ago(WINDOW_MS), now)).toBe(false);
    expect(windowOpen(ago(WINDOW_MS + 1000), now)).toBe(false);
  });

  it('FAIL-SAFE: closed when unsure (no time, a time that cannot be read, a time in the future, an unreadable clock)', () => {
    expect(windowOpen(undefined, now)).toBe(false);
    expect(windowOpen('', now)).toBe(false);
    expect(windowOpen('not a time', now)).toBe(false);
    expect(windowOpen(new Date(now.getTime() + 60_000).toISOString(), now)).toBe(false);
    expect(windowOpen(ago(HOUR), new Date(NaN))).toBe(false);
  });

  it('Nigerian numbers use the en set, everyone else en_GB', () => {
    expect(templateLanguage(NG)).toBe('en');
    expect(templateLanguage('08012345678'.replace(/^0/, '+234'))).toBe('en');
    expect(templateLanguage(UK)).toBe('en_GB');
    expect(templateLanguage('07700 900123')).toBe('en_GB');
  });
});

// =====================================================================================================================
describe('2. the table: every kind has a decision, and the document says the same', () => {
  const readDoc = () => readFileSync(new URL('../docs/whatsapp-templates.md', import.meta.url), 'utf8');

  it('every OutboundKind has an entry, and no entry is for a kind that does not exist', () => {
    const declared = declaredKinds();
    expect(declared.length).toBeGreaterThanOrEqual(24);
    for (const k of declared) expect(KIND_RULES[k], `no entry for "${k}" in KIND_RULES`).toBeDefined();
    expect(Object.keys(KIND_RULES).sort()).toEqual([...declared].sort());
  });

  it('every template a kind names exists, and every template is named by a kind', () => {
    const named = new Set<string>();
    for (const rule of Object.values(KIND_RULES)) {
      if (rule.outside !== 'template') { expect(rule.why.length).toBeGreaterThan(0); continue; }
      expect(rule.templates.length).toBeGreaterThan(0);
      expect(rule.fill.length).toBeGreaterThan(0);
      for (const t of rule.templates) { expect(TEMPLATES[t], t).toBeDefined(); named.add(t); }
    }
    expect([...named].sort()).toEqual([...TEMPLATE_NAMES].sort());
  });

  it('the defaults: one template a day, the lead only, pay-link templates MARKETING and the rest UTILITY, an en_GB and an en set', () => {
    expect(MAX_TEMPLATES_A_DAY).toBe(1);
    expect(OUTSIDE_WINDOW_CARRIES).toBe('lead');
    expect(PAY_LINK_CATEGORY).toBe('MARKETING');
    expect([...TEMPLATE_LANGUAGES]).toEqual(['en_GB', 'en']);
    for (const n of TEMPLATE_NAMES) {
      const payLink = (TEMPLATES[n] as { button?: { path: string } }).button?.path === 'pay';
      expect(categoryOf(n), n).toBe(payLink ? 'MARKETING' : 'UTILITY');
    }
    expect(categoryOf('stash_trial_pay_link')).toBe('MARKETING');
    expect(categoryOf('stash_weekly_recap')).toBe('UTILITY');
  });

  it('each body numbers its variables 1, 2, 3 in order, as many as it describes', () => {
    for (const n of TEMPLATE_NAMES) {
      const def = TEMPLATES[n];
      const numbers = [...def.body.matchAll(/\{\{(\d+)\}\}/g)].map((m) => Number(m[1]));
      expect(numbers, n).toEqual(def.vars.map((_, i) => i + 1));
      expect(def.body, n).not.toMatch(/^\{\{|\}\}$/);
    }
  });

  it('the document\'s table names the same templates for every kind (none = only inside the window)', () => {
    const rows = new Map([...readDoc().matchAll(/^\| `([a-z_]+)` \| (.*?) \| (.*?) \|$/gm)].map((m) => [m[1], m[2]]));
    for (const kind of declaredKinds()) {
      expect(rows.has(kind), kind).toBe(true);
      const docNames = [...rows.get(kind)!.matchAll(/`(stash_[a-z_]+)`/g)].map((m) => m[1]).sort();
      const rule = KIND_RULES[kind];
      expect(docNames, kind).toEqual(rule.outside === 'template' ? [...rule.templates].sort() : []);
    }
  });

  it('the document has every template with the same body word for word, category, variable count and env names', () => {
    const sections = new Map(readDoc().split(/^#### /m).slice(1).filter((p) => p.startsWith('stash_')).map((p) => [p.split('\n')[0].trim(), p]));
    expect([...sections.keys()].sort()).toEqual([...TEMPLATE_NAMES].sort());
    for (const n of TEMPLATE_NAMES) {
      const part = sections.get(n)!;
      expect(/\*\*Body:\*\* `([^`]+)`/.exec(part)?.[1], `${n}: body`).toBe(TEMPLATES[n].body);
      expect(/\*\*Category:\*\* (UTILITY|MARKETING)/.exec(part)?.[1], `${n}: category`).toBe(categoryOf(n));
      const buttons = /\*\*Buttons:\*\* (.*)/.exec(part)?.[1] ?? '';
      const body = TEMPLATES[n].body;
      const count = new Set([...`${body} ${buttons}`.matchAll(/\{\{(\d+)\}\}/g)].map((m) => m[1])).size;
      expect(count, `${n}: variable count`).toBe(varCount(n));
      expect(buttons.length > 0, `${n}: button`).toBe((TEMPLATES[n] as { button?: unknown }).button !== undefined);
      for (const lang of TEMPLATE_LANGUAGES) expect(part, `${n}: env for ${lang}`).toContain(`\`${templateEnvName(n, lang)}\``);
    }
  });

  it('.env.example lists every template SID, with no value filled in', () => {
    const example = readFileSync(new URL('../.env.example', import.meta.url), 'utf8');
    for (const n of TEMPLATE_NAMES) for (const l of TEMPLATE_LANGUAGES) expect(example).toMatch(new RegExp(`^${templateEnvName(n, l)}=$`, 'm'));
  });
});

// =====================================================================================================================
describe('3. the sender, kind by kind: inside, outside, exactly 24 hours', () => {
  const now = new Date(NOW).getTime();
  const CASES = [
    { name: 'inside (23h59m59s)', lastInboundAt: new Date(now - WINDOW_MS + 1000).toISOString(), open: true },
    { name: 'exactly 24 hours', lastInboundAt: new Date(now - WINDOW_MS).toISOString(), open: false },
    { name: 'outside (3 days)', lastInboundAt: new Date(now - 72 * HOUR).toISOString(), open: false },
    { name: 'a time in the future (clock oddity)', lastInboundAt: new Date(now + HOUR).toISOString(), open: false },
  ];
  for (const kind of declaredKinds()) {
    for (const c of CASES) {
      it(`${kind}: ${c.name}`, async () => {
        const t = setup({ lastInboundAt: c.lastInboundAt });
        const rule = KIND_RULES[kind];
        const call = anyCall(kind);
        const m = await t.send('u1', kind, `free text for ${kind}`, call ? { template: call } : undefined);
        if (c.open) {
          // Free text, as before: the template is never used inside the window.
          expect(t.calls).toHaveLength(1);
          expect(t.calls[0].params.get('Body')).toBe(`free text for ${kind}`);
          expect(t.calls[0].params.has('ContentSid')).toBe(false);
          expect(m.delivery).toEqual({ channel: 'whatsapp', ok: true, providerId: 'SM1' });
          expect(t.state().flags.lastTemplateDay).toBeUndefined();
          return;
        }
        if (rule.outside === 'window_only') {
          expect(t.calls).toHaveLength(0);
          expect(m.delivery).toEqual({ channel: 'whatsapp', ok: false, status: 'no_window' });
          expect(t.state().outbox[0].delivery?.status).toBe('no_window'); // recorded, never sent
          return;
        }
        expect(t.calls).toHaveLength(1);
        const p = t.calls[0].params;
        expect(p.get('ContentSid')).toBe(sidOf(call!.name, 'en_GB'));
        if (call!.vars.length === 0) expect(p.has('ContentVariables')).toBe(false);
        else expect(JSON.parse(p.get('ContentVariables')!)).toEqual(Object.fromEntries(call!.vars.map((v, i) => [String(i + 1), v])));
        expect(p.has('Body')).toBe(false);
        expect(p.get('To')).toBe(`whatsapp:${UK}`);
        expect(m.delivery).toMatchObject({ channel: 'whatsapp', ok: true, template: { name: call!.name, lang: 'en_GB' } });
        // (Owner, 3 Dec 2026: a template outside the one-a-day limit does not use the day's one.)
        expect(t.state().flags.lastTemplateDay).toBe(outsideDailyLimit(call!.name) ? undefined : '2026-11-11');
      });
    }
    if (KIND_RULES[kind].outside === 'template') {
      it(`${kind}: outside the window with no template given, nothing is sent (no_window)`, async () => {
        const t = setup();
        const m = await t.send('u1', kind, 'free text');
        expect(t.calls).toHaveLength(0);
        expect(m.delivery?.status).toBe('no_window');
        expect(t.state().flags.lastTemplateDay).toBeUndefined();
      });
    }
  }

  it('a template for another kind, or a malformed one, is never sent', async () => {
    const bad: [OutboundKind, TemplateCall][] = [
      ['weekly_review', { name: 'stash_trial_pay_link', vars: ['tomorrow', '£4.99 a month', 'tok'] }], // not this kind's
      ['weekly_review', { name: 'stash_weekly_recap', vars: ['£1', '£2', '£3'] }], // one short
      ['weekly_review', { name: 'stash_weekly_recap', vars: ['£1', '£2', '£3', '£4', '£5'] }], // one too many
      ['weekly_review', { name: 'stash_weekly_recap', vars: ['£1', '£2\nmore', '£3', '£4'] }], // a new line
      ['weekly_review', { name: 'stash_weekly_recap', vars: ['£1', '£2\t', '£3', '£4'] }], // a tab
      ['weekly_review', { name: 'stash_weekly_recap', vars: ['£1', 'a    b', '£3', '£4'] }], // four spaces
      ['weekly_review', { name: 'stash_weekly_recap', vars: ['£1', ' ', '£3', '£4'] }], // empty
      ['weekly_review', { name: 'stash_nope', vars: [] }],
      ['optout', { name: 'stash_bank_relinked', vars: [] }], // a window-only kind
    ];
    for (const [kind, call] of bad) {
      const t = setup();
      const m = await t.send('u1', kind, 'x', { template: call });
      expect(t.calls, JSON.stringify(call)).toHaveLength(0);
      expect(m.delivery?.status).toBe('no_window');
      expect(validCall(kind, call)).toBe(false);
    }
  });

  it('the pre-flight says the same: template outside the window, free inside it, free for anyone not really on WhatsApp', () => {
    const outside = setup();
    expect(outside.send.route?.('u1')).toMatchObject({ via: 'template', lang: 'en_GB', usedToday: false });
    const r = outside.send.route!('u1');
    expect(r.via === 'template' && r.ready('stash_weekly_recap')).toBe(true);
    expect(setup({ lastInboundAt: new Date(new Date(NOW).getTime() - HOUR).toISOString() }).send.route?.('u1')).toEqual({ via: 'free' });
    const toggleOff = setup();
    toggleOff.state().flags.sendToWhatsApp = false;
    expect(toggleOff.send.route?.('u1')).toEqual({ via: 'free' });
    const notAllowed = setup({ phone: '+447700900999' });
    expect(notAllowed.send.route?.('u1')).toEqual({ via: 'free' });
    const noSids = setup({ env: {} });
    const r2 = noSids.send.route!('u1');
    expect(r2.via === 'template' && r2.ready('stash_weekly_recap')).toBe(false);
  });
});

// =====================================================================================================================
describe('4. no SID: nothing sent, recorded as no_template, the day\'s template not used', () => {
  const call: TemplateCall = { name: 'stash_weekly_recap', vars: ['£198', '£230', '£230', '£32'] };

  it('a template with no SID set is not sent, and a template that does have one still goes the same day', async () => {
    const t = setup({ env: sids(['stash_bill_heads_up']) });
    const m = await t.send('u1', 'weekly_review', 'review', { template: call });
    expect(t.calls).toHaveLength(0);
    expect(m.delivery).toEqual({ channel: 'whatsapp', ok: false, status: 'no_template', template: { name: 'stash_weekly_recap', lang: 'en_GB' } });
    expect(t.state().flags.lastTemplateDay).toBeUndefined();
    expect(t.logs.join('\n')).toContain('no approved template id for stash_weekly_recap');
    await t.send('u1', 'bill_heads_up', 'heads up', { template: { name: 'stash_bill_heads_up', vars: ['Rent', '£850', 'tomorrow'] } });
    expect(t.calls).toHaveLength(1);
    expect(t.calls[0].params.get('ContentSid')).toBe(sidOf('stash_bill_heads_up', 'en_GB'));
  });

  it('a value that is not a Content SID counts as none', async () => {
    for (const v of ['HX123', 'SM' + 'a'.repeat(32), 'HX' + 'g'.repeat(32), ' ']) {
      const t = setup({ env: { [templateEnvName('stash_weekly_recap', 'en_GB')]: v } });
      const m = await t.send('u1', 'weekly_review', 'review', { template: call });
      expect(t.calls, v).toHaveLength(0);
      expect(m.delivery?.status).toBe('no_template');
    }
  });

  it('a Nigerian number needs the en SID: with only en_GB set, nothing goes', async () => {
    const t = setup({ phone: NG, env: sids(TEMPLATE_NAMES, ['en_GB']) });
    const m = await t.send('u1', 'weekly_review', 'review', { template: call });
    expect(t.calls).toHaveLength(0);
    expect(m.delivery).toMatchObject({ status: 'no_template', template: { lang: 'en' } });
    const both = setup({ phone: NG });
    await both.send('u1', 'weekly_review', 'review', { template: call });
    expect(both.calls[0].params.get('ContentSid')).toBe(sidOf('stash_weekly_recap', 'en'));
  });
});

// =====================================================================================================================
describe('5. one template a day', () => {
  const recap: TemplateCall = { name: 'stash_weekly_recap', vars: ['£198', '£230', '£230', '£32'] };
  const heads: TemplateCall = { name: 'stash_bill_heads_up', vars: ['Rent', '£850', 'tomorrow'] };

  it('the second template on the same local day is not sent (template_cap), whatever its kind; the next day one goes again', async () => {
    const t = setup();
    await t.send('u1', 'weekly_review', 'review', { template: recap });
    const second = await t.send('u1', 'bill_heads_up', 'heads up', { template: heads });
    const alert = await t.send('u1', 'over_alert', 'over', { template: { name: 'stash_over_week', vars: ['£12', '£230'] } });
    expect(t.calls).toHaveLength(1);
    expect(second.delivery).toMatchObject({ ok: false, status: 'template_cap' });
    expect(alert.delivery).toMatchObject({ ok: false, status: 'template_cap' });
    t.clock.set('2026-11-12T00:05:00.000Z');
    await t.send('u1', 'bill_heads_up', 'heads up', { template: heads });
    expect(t.calls).toHaveLength(2);
  });

  it('the day is the person\'s own: Lagos midnight comes an hour before London\'s', async () => {
    for (const [phone, expected] of [[NG, 2], [UK, 1]] as const) {
      const t = setup({ phone, now: '2026-11-11T22:30:00.000Z' });
      await t.send('u1', 'weekly_review', 'review', { template: recap });
      t.clock.set('2026-11-11T23:30:00.000Z'); // 00:30 in Lagos, still 23:30 in London
      await t.send('u1', 'bill_heads_up', 'heads up', { template: heads });
      expect(t.calls.length, phone).toBe(expected);
    }
  });

  it('a template Twilio refuses (a 4xx) gives the day back; one that timed out or got no answer does not (it may have gone)', async () => {
    let n = 0;
    const refused = setup({ respond: () => (n++ === 0 ? new Response(JSON.stringify({ code: 63016, message: 'no' }), { status: 400 }) : new Response('{"sid":"SM9"}', { status: 201 })) });
    const first = await refused.send('u1', 'weekly_review', 'review', { template: recap });
    expect(first.delivery).toMatchObject({ ok: false, status: 'refused' });
    expect(refused.state().flags.lastTemplateDay).toBeUndefined();
    const again = await refused.send('u1', 'bill_heads_up', 'heads up', { template: heads });
    expect(again.delivery).toMatchObject({ ok: true });

    const down = setup({ respond: () => { throw new Error('socket hang up'); } });
    const lost = await down.send('u1', 'weekly_review', 'review', { template: recap });
    expect(lost.delivery?.ok).toBe(false);
    expect(lost.delivery?.status).toBeUndefined(); // not "refused": it may have reached Twilio
    expect(down.state().flags.lastTemplateDay).toBe('2026-11-11');
    expect((await down.send('u1', 'bill_heads_up', 'heads up', { template: heads })).delivery?.status).toBe('template_cap');
  });

  it('two template sends at once never both go (the day is claimed before Twilio is asked)', async () => {
    const t = setup();
    const [a, b] = await Promise.all([
      t.send('u1', 'weekly_review', 'review', { template: recap }),
      t.send('u1', 'bill_heads_up', 'heads up', { template: heads }),
    ]);
    expect(t.calls).toHaveLength(1);
    expect([a.delivery?.status, b.delivery?.status]).toContain('template_cap');
  });

  it('a stopped person is sent no template either', async () => {
    const t = setup();
    t.state().profile.stopped = true;
    const m = await t.send('u1', 'weekly_review', 'review', { template: recap });
    expect(t.calls).toHaveLength(0);
    expect(m.delivery?.status).toBe('stopped');
    expect(t.state().flags.lastTemplateDay).toBeUndefined();
  });
});

// =====================================================================================================================
describe('6. variables are engine figures only', () => {
  const day = (o: Partial<DayState>): DayState => ({
    date: '2026-11-11', spentBeforeToday: 4000, spentToday: 1200, allowanceToday: 3300, remainingWeek: 16800,
    daysLeftIncludingToday: 5, overToday: false, overWeek: false, ...o,
  });
  /** Every amount in the variables is one of these engine figures (the number guard's rule: nothing the engine did not give). */
  const onlyFigures = (c: TemplateCall | null, figures: number[]) => {
    expect(c).not.toBeNull();
    for (const v of c!.vars) for (const mention of moneyMentions(v)) expect(figures, `${c!.name}: ${v}`).toContain(mention.pence);
  };

  it('each builder writes the figures it was given, with the free text\'s own formats', () => {
    onlyFigures(dailyMorningTemplate('sam', day({})), [3300 - 1200, 16800]);
    expect(dailyMorningTemplate('sam', day({}))!.vars).toEqual(['Sam', money(2100), money(16800)]);
    expect(dailyMorningTemplate('Sam', day({ overWeek: true, remainingWeek: -1200 }))!.name).toBe('stash_over_week');
    onlyFigures(overAlertTemplate(day({ spentToday: 5300, allowanceToday: 3800, overToday: true, remainingWeek: 17900 })), [5300, 1500, 3800, 17900]);
    onlyFigures(overYesterdayTemplate('Sam', 5300, 3800), [5300, 1500, 3800]);
    expect(overYesterdayTemplate('Sam', 3000, 3800)).toBeNull(); // not over: nothing to tell
    expect(eveningTemplate({ spentToday: 4700, tomorrow: { amount: 3000, days: 6 }, remainingWeek: 18000, overWeek: false })!.vars).toEqual([money(4700), money(3000), 'for the next 6 days']);
    expect(eveningTemplate({ spentToday: 4700, tomorrow: { amount: 3000, days: 1 }, remainingWeek: 3000, overWeek: false })!.vars[2]).toBe('for tomorrow');
    expect(eveningTemplate({ spentToday: 4700, tomorrow: null, remainingWeek: 0, overWeek: false })!.name).toBe('stash_evening_week_left');
    expect(eveningTemplate({ spentToday: 4700, tomorrow: null, remainingWeek: -1200, overWeek: true })!.vars).toEqual([money(4700), money(1200)]);
    expect(billHeadsUpTemplate({ label: 'Rent', amount: 85000, due: '2026-11-12', today: '2026-11-11' })!.vars).toEqual(['Rent', '£850', 'tomorrow']);
    expect(payLandedTemplate({ label: 'Deliveroo', amount: 24000, after: 24700 })!.vars).toEqual(['Deliveroo pay', '£240', '£247']);
    expect(subReminderTemplate([{ label: 'Netflix', amount: 1299 }, { label: 'Spotify', amount: 1099 }], 'tomorrow')!.vars).toEqual(['tomorrow', 'Netflix £12.99, Spotify £10.99']);
    expect(planTemplate({ usual: 3200, stretch: 6000 }, 'tomorrow')!.vars).toEqual(['£32', '£60']);
    expect(planTemplate(null, 'tomorrow')).toBeNull(); // no figures, no template (the label is never a variable)
    expect(trialTemplate({ step: 'link', price: '£4.99 a month', linkSent: false, endDay: '2026-11-12', today: '2026-11-11', payToken: 'tok' })!.vars).toEqual(['tomorrow', '£4.99 a month', 'tok']);
    expect(trialTemplate({ step: 'link', price: '£4.99 a month', linkSent: false, endDay: '2026-11-11', today: '2026-11-11', payToken: 'tok' })!.vars[0]).toBe('today');
    expect(trialTemplate({ step: 'notice', price: '£4.99 a month', linkSent: true, endDay: null, today: '2026-11-11', payToken: undefined })!.name).toBe('stash_trial_ends_tomorrow_link_sent');
    expect(trialTemplate({ step: 'notice', price: null, linkSent: false, endDay: null, today: '2026-11-11', payToken: undefined })!.name).toBe('stash_trial_price_pending');
    expect(trialTemplate({ step: 'follow_up', price: '£4.99 a month', linkSent: true, endDay: null, today: '2026-11-11', payToken: undefined })).toBeNull();
    expect(billingTemplate({ kind: 'ended', refunded: true, restartAllowed: true, price: '£4.99 a month', payToken: 'tok' })!.name).toBe('stash_refund_ended');
    expect(relinkTemplate('upgrade', 'tok')!.name).toBe('stash_bank_link_upgrade');
    expect(relinkTemplate(undefined, undefined)).toBeNull();
  });

  it('a Nigerian person\'s figures are in naira', () => {
    withCurrency('NGN', () => {
      const c = billHeadsUpTemplate({ label: 'Rent', amount: 15_000_000, due: '2026-11-12', today: '2026-11-11' })!;
      expect(c.vars[1]).toMatch(/^₦/);
      expect(c.vars.join(' ')).not.toContain('£');
    });
  });

  it('the weekly recap carries the headline and next week, with copy weeklyReview\'s rounding', () => {
    const review = {
      weekStart: '2026-11-09', weekEnd: '2026-11-15', budget: 23000, spent: 19730, left: 3270, underBudget: true, streak: 1,
      next: { budget: 23000 }, billsNextWeek: [], goalProgress: [],
    } as unknown as WeekReview;
    const c = weeklyRecapTemplate(review)!;
    expect(c.name).toBe('stash_weekly_recap');
    expect(c.vars).toEqual(['£198', '£230', '£230', money(floorToPound(Math.floor(23000 / 7)))]);
    expect(weeklyRecapTemplate(review, true)!.name).toBe('stash_weekly_recap_late');
    expect(weeklyRecapTemplate({ ...review, budget: 0 })).toBeNull();
  });
});

// =====================================================================================================================
// The scheduler with a real sender: the day's one message outside the window.
const SUN = '2026-11-15';
const MON9 = '2026-11-09T09:00:00.000Z';

async function world(o: { env?: Record<string, string>; persona?: 'sam' | 'alex'; textFirst?: boolean } = {}) {
  const store = createStore();
  const clock = createClock(MON9);
  const calls: { at: string; params: URLSearchParams }[] = [];
  let fail: 'refuse' | 'throw' | null = null;
  const fetchImpl = (async (_url: string, init: RequestInit) => {
    const params = new URLSearchParams(String(init.body));
    calls.push({ at: clock.now().toISOString(), params });
    const f = fail;
    fail = null;
    if (f === 'throw') throw new Error('socket hang up');
    if (f === 'refuse') return new Response(JSON.stringify({ code: 21610, message: 'refused' }), { status: 400 });
    return new Response(JSON.stringify({ sid: `SM${calls.length}` }), { status: 201 });
  }) as unknown as typeof fetch;
  const env: Record<string, string> = { ...BASE_ENV, ...(o.env ?? sids()) };
  const send = createSender({ store, clock, env, fetchImpl });
  const deps: Deps = { store, clock, llm: null, send, baseUrl: 'https://stash.test' };
  const { userId } = await onboardUser(deps, { name: 'Sam', phone: UK, personaId: o.persona ?? 'sam', consent: true, sendToWhatsApp: true, channel: 'whatsapp' });
  const text = (t: string) => receiveInbound(deps, send, { phone: UK, text: t, channel: 'whatsapp' });
  if (o.textFirst !== false) await text('Hi Stash');
  const s = store.require(userId);
  for (const q of s.questions) q.status = 'answered';
  store.put(s);
  return {
    store, clock, env, deps, calls, text, id: userId,
    state: (): UserState => store.require(userId),
    goTo: (iso: string | Date) => advanceTo(deps, typeof iso === 'string' ? new Date(iso) : iso, { everyday: false }),
    failNext: (how: 'refuse' | 'throw') => { fail = how; },
    templates: (name?: string) => calls.filter((c) => c.params.has('ContentSid') && (!name || c.params.get('ContentSid') === sidOf(name, 'en_GB'))),
    on: (day: string) => calls.filter((c) => c.at.slice(0, 10) === day),
  };
}

describe('7. the scheduler outside the window', () => {
  it('Sunday: the review goes as ONE template (headline and next week, engine figures); the full review follows their reply, inside the window, once', async () => {
    const w = await world();
    await w.goTo(londonAt(SUN, '18:05'));
    const recap = w.templates('stash_weekly_recap');
    expect(recap).toHaveLength(1);
    expect(w.on(SUN)).toHaveLength(1);
    expect(recap[0].params.has('Body')).toBe(false);
    const held = w.state().flags.heldReview!;
    expect(held.templated).toBe(true);
    const vars = Object.values(JSON.parse(recap[0].params.get('ContentVariables')!) as Record<string, string>);
    expect(vars.slice(1)).toEqual([money(held.review.budget), money(held.review.next.budget), money(floorToPound(Math.floor(held.review.next.budget / 7)))]);
    expect([money(held.review.spent), money(ceilToPound(held.review.spent))]).toContain(vars[0]);
    expect(w.state().flags.lastProactiveDay).toBe(SUN);
    expect(w.state().flags.lastTemplateDay).toBe(SUN);
    expect(w.state().flow).toBeUndefined(); // the leftover offer was not asked, so no "1" can answer it
    const review = w.state().outbox.filter((m) => m.kind === 'weekly_review');
    expect(review.at(-1)!.delivery).toMatchObject({ ok: true, template: { name: 'stash_weekly_recap', lang: 'en_GB' } });
    expect(review.at(-1)!.text).toContain('Tap the button for the full recap.\n[Full recap]');
    // No reply: Monday's morning has nothing to send (the full review is never a second template).
    await w.goTo(londonAt('2026-11-16', '19:00'));
    expect(w.templates('stash_weekly_recap')).toHaveLength(1);
    expect(w.templates('stash_weekly_recap_late')).toHaveLength(0);
    // They reply: the full review goes at the next allowed time, as free text, and is counted once.
    await w.text('thanks');
    await w.goTo(londonAt('2026-11-17', '08:10'));
    const full = w.calls.filter((c) => (c.params.get('Body') ?? '').startsWith('Last week'));
    expect(full).toHaveLength(1);
    expect(w.state().flags.heldReview).toBeUndefined();
    expect(w.store.listEvents().filter((e) => e.name === 'review_sent')).toHaveLength(1);
    await w.goTo(londonAt('2026-11-19', '21:00'));
    expect(w.calls.filter((c) => (c.params.get('Body') ?? '').startsWith('Last week'))).toHaveLength(1);
  });

  it('owner, 3 Dec 2026: a tap on "Full recap" brings the full review at once, the same evening, and it is not sent again', async () => {
    const w = await world();
    await w.goTo(londonAt(SUN, '18:05'));
    expect(w.templates('stash_weekly_recap')).toHaveLength(1);
    w.clock.set(londonAt(SUN, '18:20').toISOString());
    await w.text('Full recap'); // the tap: a text from them with the button's words, so the window is open
    const full = w.calls.filter((c) => /^(?:Your week|This week|Last week)/.test(c.params.get('Body') ?? ''));
    expect(full).toHaveLength(1);
    expect(full[0].params.get('Body')).not.toMatch(/^Last week/); // still Sunday: worded for the week they are in
    expect(w.state().outbox.at(-1)).toMatchObject({ kind: 'weekly_review', delivery: { ok: true } });
    expect(w.state().flags.heldReview).toBeUndefined();
    await w.goTo(londonAt('2026-11-17', '21:00'));
    expect(w.calls.filter((c) => /^(?:Your week|This week|Last week)/.test(c.params.get('Body') ?? ''))).toHaveLength(1);
    // With no recap waiting, the same words are read as any other text.
    const before = w.calls.length;
    await w.text('full recap');
    expect(w.calls.slice(before).some((c) => /^(?:Your week|This week|Last week)/.test(c.params.get('Body') ?? ''))).toBe(false);
  });

  it('no SID: nothing is sent, no_template is recorded, the day is not used, and the review stays owed until a SID is set', async () => {
    const w = await world({ env: {} });
    await w.goTo(londonAt(SUN, '18:05'));
    expect(w.on(SUN)).toHaveLength(0);
    const review = w.state().outbox.filter((m) => m.kind === 'weekly_review');
    expect(review).toHaveLength(1);
    expect(review[0].delivery).toMatchObject({ ok: false, status: 'no_template', template: { name: 'stash_weekly_recap' } });
    expect(w.state().flags.lastProactiveDay).not.toBe(SUN);
    expect(w.state().flags.lastTemplateDay).toBeUndefined();
    expect(w.state().flags.heldReview).toMatchObject({ day: SUN });
    expect(w.state().flags.heldReview!.templated).toBeUndefined();
    Object.assign(w.env, sids(['stash_weekly_recap_late']));
    await w.goTo(londonAt('2026-11-16', '08:05'));
    expect(w.templates('stash_weekly_recap_late')).toHaveLength(1);
    expect(w.state().flags.heldReview?.templated).toBe(true);
  });

  it('the opt-in morning text never takes the day\'s template from the Sunday review', async () => {
    const w = await world();
    await w.text('daily on');
    await w.goTo(londonAt(SUN, '18:05'));
    expect(w.on(SUN).map((c) => c.params.get('ContentSid'))).toEqual([sidOf('stash_weekly_recap', 'en_GB')]);
  });

  it('every template the scheduler sends is one the table allows for its kind, at most one a day, never with a Body', async () => {
    const w = await world({ persona: 'alex' });
    await w.text('daily on');
    await w.goTo(londonAt('2026-11-23', '21:00'));
    const byDay = new Map<string, number>();
    for (const c of w.templates()) byDay.set(c.at.slice(0, 10), (byDay.get(c.at.slice(0, 10)) ?? 0) + 1);
    expect(w.templates().length).toBeGreaterThan(3);
    for (const [d, n] of byDay) expect(n, d).toBe(1);
    for (const m of w.state().outbox.filter((x) => x.delivery?.template)) {
      const rule = KIND_RULES[m.kind];
      expect(rule.outside === 'template' && (rule.templates as readonly string[]).includes(m.delivery!.template!.name), `${m.kind} ${m.delivery!.template!.name}`).toBe(true);
    }
    expect(w.templates().every((c) => !c.params.has('Body'))).toBe(true);
  });
});

describe('8. a send refused or not attempted leaves the day free', () => {
  it('Twilio refuses the 18:00 message: the day stays free, so the 20:30 rebalance still goes; the refused part is not sent again', async () => {
    const w = await world({ env: {} });
    await w.text('daily on');
    await w.goTo(londonAt('2026-11-12', '17:00'));
    await w.text("I'm going out on Friday"); // opens the window; Stash promises a text tomorrow evening... Thursday 18:00
    w.failNext('refuse');
    await w.goTo(londonAt('2026-11-12', '18:05'));
    const evening = w.on('2026-11-12').filter((c) => c.at >= londonAt('2026-11-12', '18:00').toISOString());
    expect(evening).toHaveLength(1);
    const refusedText = evening[0].params.get('Body')!;
    expect(w.state().outbox.find((m) => m.text === refusedText)?.delivery?.status).toBe('refused');
    expect(w.state().flags.lastProactiveDay).not.toBe('2026-11-12');
    await w.goTo(londonAt('2026-11-12', '20:35'));
    const later = w.calls.filter((c) => c.at >= londonAt('2026-11-12', '20:30').toISOString());
    expect(later).toHaveLength(1);
    expect(later[0].params.get('Body')).toMatch(/^Today:/);
    expect(w.state().flags.lastProactiveDay).toBe('2026-11-12');
    expect(w.calls.filter((c) => c.params.get('Body') === refusedText)).toHaveLength(1); // dropped, never sent twice
  });

  it('no answer from Twilio (it may have gone): the day stays used, so nothing else goes that day', async () => {
    const w = await world({ env: {} });
    await w.text('daily on');
    await w.goTo(londonAt('2026-11-12', '17:00'));
    await w.text("I'm going out on Friday");
    w.failNext('throw');
    await w.goTo(londonAt('2026-11-12', '18:05'));
    expect(w.state().flags.lastProactiveDay).toBe('2026-11-12');
    await w.goTo(londonAt('2026-11-12', '20:35'));
    expect(w.calls.filter((c) => c.at >= londonAt('2026-11-12', '20:30').toISOString())).toHaveLength(0);
  });

  it('a number that never texted Stash: the review is recorded (unverified), not sent, and does not use the day', async () => {
    const w = await world({ textFirst: false });
    await w.goTo(londonAt(SUN, '18:05'));
    expect(w.calls).toHaveLength(0);
    expect(w.state().outbox.find((m) => m.kind === 'weekly_review')?.delivery?.status).toBe('unverified');
    expect(w.state().flags.lastProactiveDay).not.toBe(SUN);
  });

  it('STOP lands while the message is being made (stopped, the scheduler\'s pause not yet seen): the sender\'s last gate refuses it and the day is not used', async () => {
    const w = await world();
    const s = w.state();
    s.profile.stopped = true; // a real STOP also pauses; this is the race the sender's last gate is for
    w.store.put(s);
    const before = w.calls.length;
    await w.goTo(londonAt(SUN, '18:05'));
    expect(w.calls.length).toBe(before);
    expect(w.state().outbox.find((m) => m.kind === 'weekly_review')).toBeUndefined(); // not even written to the thread
    expect(w.state().flags.lastProactiveDay).not.toBe(SUN);
  });
});

describe('9. iMessage has no window', () => {
  it('a person on iMessage who last texted three days ago gets the free text; a template given is ignored', async () => {
    const store = createStore();
    const clock = createClock(NOW);
    const state = newUserState({
      userId: 'u1', name: 'Sam', phone: UK, personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false, consentAt: '', joinedAt: '',
    }, []);
    state.flags.channel = 'imessage';
    state.flags.sendToIMessage = true;
    state.flags.lastIMessageAt = new Date(new Date(NOW).getTime() - 72 * HOUR).toISOString();
    store.put(state);
    const bodies: unknown[] = [];
    const fetchImpl = (async (_u: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify({ success: true, message_id: 'L1' }), { status: 200 });
    }) as unknown as typeof fetch;
    const pacer = { run: <T>(job: () => Promise<T>) => job() };
    const send = createSender({ store, clock, env: { ...sids(), LOOPMESSAGE_API_KEY: 'k', ALLOWED_IMESSAGE_NUMBERS: UK }, fetchImpl, pacer });
    expect(send.route?.('u1')).toEqual({ via: 'free' });
    await send('u1', 'weekly_review', 'Your week: £198 of £230', { template: { name: 'stash_weekly_recap', vars: ['£198', '£230', '£230', '£32'] } });
    await new Promise((r) => setTimeout(r, 0));
    // (Known-bugs fix, 20 Nov 2026: every iMessage send also carries its own tag, transport/loopConfirm.ts.)
    expect(bodies).toEqual([{ contact: UK, text: 'Your week: £198 of £230', passthrough: expect.stringMatching(/^stash:/) }]);
    expect(store.require('u1').flags.lastTemplateDay).toBeUndefined();
  });
});

describe('10. LoopMessage: a refusal is told apart from a message that may have gone', () => {
  const reply = (status: number, body: unknown) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
  it('4xx or success: false is refused; 5xx or no answer is not; a send that worked is unchanged', async () => {
    expect((await sendIMessage({ apiKey: 'k' }, UK, 'x', reply(400, { code: 120, message: 'no' }))).refused).toBe(true);
    expect((await sendIMessage({ apiKey: 'k' }, UK, 'x', reply(200, { success: false, message: 'no' }))).refused).toBe(true);
    expect((await sendIMessage({ apiKey: 'k' }, UK, 'x', reply(502, {}))).refused).toBeUndefined();
    expect((await sendIMessage({ apiKey: 'k' }, UK, 'x', (async () => { throw new Error('reset'); }) as unknown as typeof fetch)).refused).toBeUndefined();
    expect(await sendIMessage({ apiKey: 'k' }, UK, 'x', reply(200, { success: true, message_id: 'L1' }))).toEqual({ ok: true, providerId: 'L1' });
  });
});

// =====================================================================================================================
describe('11. founders and refunds (the templates the billing code passes)', () => {
  it('founder end-of-free-period templates: engine day and price only, never "free week"; the pay-link ones are MARKETING', () => {
    const tomorrow = founderEndsTomorrowTemplate({ endDay: '2027-04-15', price: '£4.99 a month' })!;
    expect(tomorrow).toEqual({ name: 'stash_founder_ends_tomorrow', vars: ['Thu 15 Apr', '£4.99 a month'] });
    expect(founderPayLinkTemplate({ endDay: '2027-04-15', price: '£4.99 a month', payToken: 'tok' })).toEqual({ name: 'stash_founder_pay_link', vars: ['Thu 15 Apr', '£4.99 a month', 'tok'] });
    expect(founderEndedLinkTemplate({ price: '£4.99 a month', payToken: 'tok' })).toEqual({ name: 'stash_founder_ended_link', vars: ['£4.99 a month', 'tok'] });
    expect(founderPayLinkTemplate({ endDay: '2027-04-15', price: '£4.99 a month', payToken: undefined })).toBeNull();
    for (const n of ['stash_founder_ends_tomorrow', 'stash_founder_pay_link', 'stash_founder_ended_link'] as const) {
      expect(TEMPLATES[n].body, n).not.toMatch(/free week/i);
      expect(TEMPLATES[n].body, n).toMatch(/free period/);
      expect(KIND_RULES.trial.outside === 'template' && KIND_RULES.trial.templates.includes(n)).toBe(true);
    }
    expect(categoryOf('stash_founder_pay_link')).toBe('MARKETING');
    expect(categoryOf('stash_founder_ended_link')).toBe('MARKETING');
    expect(categoryOf('stash_founder_ends_tomorrow')).toBe('UTILITY');
    // The trial step dispatcher picks the founder ones for a founder.
    const base = { price: '£4.99 a month', linkSent: false, endDay: '2027-04-15', today: '2027-04-14', payToken: 'tok', founder: true } as const;
    expect(trialTemplate({ ...base, step: 'notice' })!.name).toBe('stash_founder_ends_tomorrow');
    expect(trialTemplate({ ...base, step: 'link', today: '2027-04-15' })!.name).toBe('stash_founder_pay_link');
    expect(trialTemplate({ ...base, step: 'link_late' })!.name).toBe('stash_founder_ended_link');
    expect(trialTemplate({ ...base, step: 'follow_up' })!.name).toBe('stash_payment_check');
    expect(trialTemplate({ ...base, step: 'notice', founder: false })!.name).toBe('stash_trial_ends_tomorrow');
  });

  it('a refund with no restart allowed gets the template with NO pay button; with it allowed, the restart button', () => {
    const no = refundEndedTemplate({ restartAllowed: false, payToken: 'tok' })!;
    expect(no).toEqual({ name: 'stash_refund_ended_no_restart', vars: [] });
    expect((TEMPLATES.stash_refund_ended_no_restart as { button?: unknown }).button).toBeUndefined();
    expect(categoryOf('stash_refund_ended_no_restart')).toBe('UTILITY');
    expect(refundEndedTemplate({ restartAllowed: true, payToken: 'tok' })).toEqual({ name: 'stash_refund_ended', vars: ['tok'] });
    expect(refundEndedTemplate({ restartAllowed: true, payToken: undefined })).toBeNull();
    expect(billingTemplate({ kind: 'ended', refunded: true, restartAllowed: false, price: '£4.99 a month', payToken: 'tok' })!.name).toBe('stash_refund_ended_no_restart');
    expect(validCall('billing', no)).toBe(true);
  });

  it('the small helpers: one per template the billing code sends, and the send options and not-sent test', () => {
    expect(paidThanksTemplate('£4.99 a month')).toEqual({ name: 'stash_paid_thanks', vars: ['£4.99 a month'] });
    expect(paidThanksTemplate(null)).toBeNull();
    expect(paymentCheckTemplate('tok')).toEqual({ name: 'stash_payment_check', vars: ['tok'] });
    expect(paymentFailedTemplate('tok')).toEqual({ name: 'stash_payment_failed', vars: ['tok'] });
    expect(subscriptionEndedTemplate({ price: '£4.99 a month', payToken: 'tok' })).toEqual({ name: 'stash_subscription_ended', vars: ['£4.99 a month', 'tok'] });
    expect(templateOpts(null)).toBeUndefined();
    expect(templateOpts(paidThanksTemplate('£4.99 a month'))).toEqual({ template: { name: 'stash_paid_thanks', vars: ['£4.99 a month'] } });
    for (const status of ['stopped', 'unverified', 'no_window', 'no_template', 'template_cap', 'refused'] as const) {
      expect(deliveryNotSent({ delivery: { channel: 'whatsapp', ok: false, status } }), status).toBe(true);
    }
    expect(deliveryNotSent({ delivery: { channel: 'whatsapp', ok: false, error: 'timed out' } })).toBe(false); // may have gone
    expect(deliveryNotSent({ delivery: { channel: 'whatsapp', ok: false, status: 'queued' } })).toBe(false);
    expect(deliveryNotSent({ delivery: { channel: 'simulator', ok: true } })).toBe(false);
  });
});

// =====================================================================================================================
// brain/events.ts: what lands from the bank, sent straight away, outside the window.
const WED = '2026-11-11';
const spend = (id: string, amount: number, description = 'ZARA UK'): Txn => ({ id, date: WED, amount: -amount, description, type: 'card', category: 'Shopping' });
const disney = (id: string, date: string): Txn => ({ id, date, amount: -799, description: 'DISNEYPLUS', type: 'card' });

async function feedWorld(o: { env?: Record<string, string>; persona?: 'sam' | 'jay'; respond?: () => Response } = {}) {
  const store = createStore();
  const clock = createClock(MON9);
  const calls: URLSearchParams[] = [];
  const fetchImpl = (async (_u: string, init: RequestInit) => {
    calls.push(new URLSearchParams(String(init.body)));
    return o.respond ? o.respond() : new Response(JSON.stringify({ sid: `SM${calls.length}` }), { status: 201 });
  }) as unknown as typeof fetch;
  const env: Record<string, string> = { ...BASE_ENV, ...(o.env ?? sids()) };
  const send = createSender({ store, clock, env, fetchImpl });
  const deps: Deps = { store, clock, llm: null, send, baseUrl: 'https://stash.test' };
  const { userId } = await onboardUser(deps, { name: 'Sam', phone: UK, personaId: o.persona ?? 'sam', consent: true, sendToWhatsApp: true, channel: 'whatsapp' });
  await receiveInbound(deps, send, { phone: UK, text: 'Hi Stash', channel: 'whatsapp' });
  const s = store.require(userId);
  for (const q of s.questions) q.status = 'answered';
  store.put(s);
  clock.set(`${WED}T12:00:00.000Z`); // 51 hours after their last text: the window is closed
  calls.length = 0;
  return { store, clock, env, deps, calls, id: userId, state: () => store.require(userId) };
}

describe('12. brain/events.ts outside the window', () => {
  it('the over-budget alert goes as its template', async () => {
    const w = await feedWorld();
    await afterNewTxns(w.deps, w.id, [spend('o1', 6000)], { source: 'bank' });
    expect(w.calls.map((c) => c.get('ContentSid'))).toEqual([sidOf('stash_over_today', 'en_GB')]);
    expect(w.calls[0].has('Body')).toBe(false);
    expect(w.state().flags.overAlertDay).toBe(WED);
  });

  it('no SID: the alert is not sent and NOT marked told; it is held for 08:00, where it goes as a template', async () => {
    const w = await feedWorld({ env: {} });
    await afterNewTxns(w.deps, w.id, [spend('o1', 6000)], { source: 'bank' });
    expect(w.calls).toHaveLength(0);
    expect(w.state().outbox.at(-1)).toMatchObject({ kind: 'over_alert', delivery: { status: 'no_template' } });
    expect(w.state().flags.overAlertDay).toBeUndefined();
    expect(w.state().flags.heldOverAlert).toBe(true);
    Object.assign(w.env, sids(['stash_over_yesterday']));
    await advanceTo(w.deps, londonAt('2026-11-12', '08:05'), { everyday: false });
    expect(w.calls.map((c) => c.get('ContentSid'))).toEqual([sidOf('stash_over_yesterday', 'en_GB')]);
    expect(w.state().flags.heldOverAlert).toBe(false);
  });

  it('owner, 3 Dec 2026: a new question outside the window sends ONE nudge template; the "Ask me" tap asks it in full', async () => {
    const w = await feedWorld();
    w.state().txns.push(disney('d1', '2026-10-10'));
    await afterNewTxns(w.deps, w.id, [disney('d2', WED)], { source: 'bank' });
    expect(w.calls.map((c) => c.get('ContentSid'))).toEqual([sidOf('stash_question_waiting', 'en_GB')]);
    expect(w.calls[0].has('Body')).toBe(false);
    const q = () => w.state().questions.find((x) => x.id.includes('disney'));
    expect(q()?.status).toBe('queued'); // nobody has seen the question yet
    expect(w.state().flags.questionNudgeAt).toBe(`${WED}T12:00:00.000Z`);
    expect(w.state().flags.lastQueuedQuestionDay).toBe(WED);
    expect(w.state().flags.lastTemplateDay).toBe(WED); // a routine template: it is the day's one
    // Another new payment the same day: no second nudge.
    await afterNewTxns(w.deps, w.id, [disney('d3', WED)], { source: 'bank' });
    expect(w.calls).toHaveLength(1);
    // The tap: a text from them, so the window is open and the question goes as ordinary text.
    w.clock.set(`${WED}T13:00:00.000Z`);
    await receiveInbound(w.deps, w.deps.send as never, { phone: UK, text: 'Ask me', channel: 'whatsapp' });
    const asked = w.state().outbox.at(-1)!;
    expect(asked.kind).toBe('question');
    expect(asked.text).toMatch(/^I spotted something new\./);
    expect(asked.delivery).toMatchObject({ ok: true });
    expect(q()?.status).toBe('asked');
    expect(w.state().flags.questionNudgeAt).toBeUndefined();
  });

  it('a new question is never a template: with no approved nudge it is not sent, stays queued, and uses neither its day nor the day\'s message', async () => {
    const w = await feedWorld({ env: sids(TEMPLATE_NAMES.filter((n) => n !== 'stash_question_waiting')) });
    w.state().txns.push(disney('d1', '2026-10-10'));
    await afterNewTxns(w.deps, w.id, [disney('d2', WED)], { source: 'bank' });
    expect(w.calls).toHaveLength(0);
    expect(w.state().outbox.filter((m) => m.kind === 'question' && m.at.startsWith(WED))).toHaveLength(0);
    const q = w.state().questions.find((x) => x.id.includes('disney'));
    expect(q?.status).toBe('queued');
    expect(w.state().flags.lastQueuedQuestionDay).toBeUndefined();
    expect(w.state().flags.lastProactiveDay).toBeUndefined();
  });

  it('a question the provider refuses (inside the window) is NOT marked asked, and the day stays free', async () => {
    const w = await feedWorld({ respond: () => new Response(JSON.stringify({ code: 21610, message: 'no' }), { status: 400 }) });
    w.state().flags.lastInboundAt = `${WED}T11:00:00.000Z`; // they texted an hour ago
    w.state().txns.push(disney('d1', '2026-10-10'));
    await afterNewTxns(w.deps, w.id, [disney('d2', WED)], { source: 'bank' });
    expect(w.calls).toHaveLength(1);
    expect(w.state().outbox.at(-1)).toMatchObject({ kind: 'question', delivery: { status: 'refused' } });
    expect(w.state().questions.find((x) => x.id.includes('disney'))?.status).toBe('queued');
    expect(w.state().flags.lastQueuedQuestionDay).toBeUndefined();
    expect(w.state().flags.lastProactiveDay).toBeUndefined();
  });

  it('a pay-landed text that cannot go is held for the next message, and does not use the day; with a SID it goes as its template', async () => {
    for (const withSid of [false, true]) {
      const w = await feedWorld({ persona: 'jay', env: withSid ? sids() : {} });
      const state = w.state();
      const stream = state.analysis!.incomes.find((x) => x.counted && x.pattern !== 'fixed' && /ROOFOODS|DELIVEROO/i.test(x.key))!;
      const like = state.txns.find((t) => t.id === stream.txnIds[0])!;
      await afterNewTxns(w.deps, w.id, [{ ...like, id: 'pay1', date: WED, amount: Math.round(stream.typicalAmount * 0.5) }], { source: 'bank' });
      if (withSid) {
        expect(w.calls.map((c) => c.get('ContentSid'))).toEqual([sidOf('stash_pay_landed', 'en_GB')]);
        expect(w.state().flags.lastProactiveDay).toBe(WED);
        expect(w.state().flags.heldPay ?? []).toHaveLength(0);
      } else {
        expect(w.calls).toHaveLength(0);
        expect(w.state().flags.lastProactiveDay).toBeUndefined();
        expect(w.state().flags.heldPay).toMatchObject([{ day: WED, amount: Math.round(stream.typicalAmount * 0.5) }]);
      }
    }
  });
});

describe('13. bank/sync.ts: "You\'re linked again" outside the window', () => {
  it('goes as the stash_bank_relinked template', async () => {
    const w = await bankWorld({ clock: 'virtual', start: '2026-11-09T09:00:00.000Z' });
    const calls: URLSearchParams[] = [];
    const fetchImpl = (async (_u: string, init: RequestInit) => {
      calls.push(new URLSearchParams(String(init.body)));
      return new Response(JSON.stringify({ sid: 'SM1' }), { status: 201 });
    }) as unknown as typeof fetch;
    w.deps.send = createSender({ store: w.store, clock: w.clock, env: { ...BASE_ENV, ...sids() }, fetchImpl });
    const s = w.store.require(w.userId);
    s.flags.sendToWhatsApp = true;
    s.flags.channel = 'whatsapp';
    s.flags.lastInboundAt = '2026-11-09T09:00:00.000Z';
    w.store.put(s);
    w.setNow('2026-11-12T10:00:00.000Z');
    const linked = await w.deps.bank!.providers.truelayer.finish({ token: 't', callbackUrl: '', query: { code: 'c' } });
    await completeRelink(w.deps, w.store.require(w.userId), linked);
    expect(calls.map((c) => c.get('ContentSid'))).toContain(sidOf('stash_bank_relinked', 'en_GB'));
    expect(calls.every((c) => !c.has('Body'))).toBe(true);
  });
});


// =====================================================================================================================
// Rework round 1: a held over-alert (raised in quiet hours) is never dropped when the morning send cannot go.
describe('14. the held over-alert stays held until it really goes, and goes once', () => {
  const lateSpend = async (w: Awaited<ReturnType<typeof world>>, day: string, amount: number) => {
    await w.goTo(londonAt(day, '23:00'));
    await afterNewTxns(w.deps, w.id, [{ id: `late_${day}`, date: day, amount: -amount, description: 'ZARA UK', type: 'card', category: 'Shopping' }], { source: 'bank' });
    expect(w.state().flags.heldOverAlert).toBe(true); // quiet hours: held for the morning
  };
  const varsOf = (c: { params: URLSearchParams }) => Object.values(JSON.parse(c.params.get('ContentVariables')!) as Record<string, string>);

  it('P1: no SIDs on Thursday morning: it stays held (not told); once the SIDs are set it goes on Friday, naming Wednesday, once', async () => {
    const w = await world({ env: {} });
    await lateSpend(w, WED, 6000);
    await w.goTo(londonAt('2026-11-12', '08:05'));
    expect(w.state().outbox.at(-1)).toMatchObject({ kind: 'over_alert', delivery: { status: 'no_template' } });
    expect(w.state().flags.heldOverAlert).toBe(true);
    expect(w.state().flags.overAlertDay).toBeUndefined();
    Object.assign(w.env, sids());
    await w.goTo(londonAt('2026-11-13', '08:05'));
    const told = w.templates('stash_over_on_day');
    expect(told).toHaveLength(1);
    expect(varsOf(told[0]).slice(0, 2)).toEqual(['Wed 11 Nov', '£60']);
    expect(w.state().flags.heldOverAlert).toBe(false);
    expect(w.state().flags.overAlertDay).toBe(WED);
    await w.goTo(londonAt('2026-11-15', '09:00'));
    expect(w.templates('stash_over_on_day')).toHaveLength(1);
    expect(w.templates('stash_over_yesterday')).toHaveLength(0);
  });

  it('P6: Saturday night, all SIDs: Sunday\'s template is the review\'s, so the alert waits; it goes on Monday naming Saturday, once', async () => {
    const w = await world();
    await lateSpend(w, '2026-11-14', 15000);
    await w.goTo(londonAt(SUN, '08:05'));
    expect(w.state().flags.heldOverAlert).toBe(true);
    expect(w.state().flags.overAlertDay).toBeUndefined();
    await w.goTo(londonAt(SUN, '18:05'));
    expect(w.on(SUN).map((c) => c.params.get('ContentSid'))).toEqual([sidOf('stash_weekly_recap', 'en_GB')]);
    await w.goTo(londonAt('2026-11-16', '08:05'));
    const told = w.templates('stash_over_on_day');
    expect(told).toHaveLength(1);
    expect(varsOf(told[0]).slice(0, 2)).toEqual(['Sat 14 Nov', '£150']);
    expect(w.state().flags.heldOverAlert).toBe(false);
    await w.goTo(londonAt('2026-11-18', '21:00'));
    expect(w.templates('stash_over_on_day')).toHaveLength(1);
  });

  it('P2: daily texts on, all SIDs: the 08:30 template is the alert (stash_over_yesterday with its figures), not the plain morning one', async () => {
    const w = await world();
    await w.text('daily on');
    await lateSpend(w, WED, 6000);
    await w.goTo(londonAt('2026-11-12', '08:35'));
    const thu = w.on('2026-11-12');
    expect(thu.map((c) => c.params.get('ContentSid'))).toEqual([sidOf('stash_over_yesterday', 'en_GB')]);
    expect(varsOf(thu[0]).slice(0, 2)).toEqual(['Sam', '£60']);
    expect(w.state().flags.heldOverAlert).toBe(false);
    expect(w.state().flags.overAlertDay).toBe(WED);
    await w.goTo(londonAt('2026-11-13', '08:35'));
    expect(w.templates('stash_over_yesterday')).toHaveLength(1);
    expect(w.templates('stash_over_on_day')).toHaveLength(0);
  });

  it('P2b: daily texts on, the alert\'s template has no SID: the reminder does not go and the alert is NOT cleared; it goes the next morning', async () => {
    const w = await world({ env: sids(TEMPLATE_NAMES.filter((n) => n !== 'stash_over_yesterday')) });
    await w.text('daily on');
    await lateSpend(w, WED, 6000);
    await w.goTo(londonAt('2026-11-12', '08:35'));
    expect(w.on('2026-11-12')).toHaveLength(0);
    expect(w.state().flags.heldOverAlert).toBe(true);
    expect(w.state().flags.overAlertDay).toBeUndefined();
    await w.goTo(londonAt('2026-11-13', '08:35'));
    expect(w.templates('stash_over_on_day')).toHaveLength(1);
    expect(w.state().flags.heldOverAlert).toBe(false);
  });

  it('inside the window the reminder carries yesterday\'s line as before, and clears the hold', async () => {
    const w = await world({ env: {} });
    await w.text('daily on');
    await lateSpend(w, WED, 6000);
    await w.text('thanks'); // Wed 23:00: the window is open on Thursday morning
    await w.goTo(londonAt('2026-11-12', '08:35'));
    const morning = w.on('2026-11-12').map((c) => c.params.get('Body') ?? '');
    expect(morning).toHaveLength(1);
    expect(morning[0]).toContain('Yesterday you spent £60');
    expect(w.state().flags.heldOverAlert).toBe(false);
  });

  it('a held alert that cannot go for HELD_OVER_DAYS mornings is dropped, never told late', async () => {
    const w = await world({ env: {} });
    await lateSpend(w, WED, 6000);
    await w.goTo(londonAt('2026-11-13', '08:05')); // Thu and Fri mornings: no SID
    expect(w.state().flags.heldOverAlert).toBe(true);
    await w.goTo(londonAt('2026-11-14', '08:05')); // Sat: three days on, too old to tell
    expect(w.state().flags.heldOverAlert).toBe(false);
    expect(w.state().flags.heldOverInfo).toBeUndefined();
    Object.assign(w.env, sids());
    await w.goTo(londonAt('2026-11-16', '09:00'));
    expect(w.templates('stash_over_on_day')).toHaveLength(0);
    expect(w.templates('stash_over_yesterday')).toHaveLength(0);
  });
});
