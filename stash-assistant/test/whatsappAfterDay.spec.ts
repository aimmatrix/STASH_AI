// WhatsApp after 24 hours (owner, 3 Dec 2026). On iMessage Stash can text at any time; on WhatsApp, once a person has been quiet for
// 24 hours, only an approved template can go. Three changes close most of that gap:
//   1. templates carry a quick-reply button: a tap is a text from the person, so the window opens and the full message follows;
//   2. three new templates: money in, a booked payment at its time, and "I have a quick question";
//   3. the one-template-a-day limit no longer holds back (or is used up by) a message the person asked for, or one about a problem.
// The tap on the weekly recap and on the question nudge is tested with the scheduler in test/whatsappWindow.spec.ts (sections 7 and 12).
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createClock } from '../src/clock';
import { createStore, newUserState } from '../src/store/store';
import { createSender } from '../src/transport';
import {
  KIND_RULES, MAX_UNCOUNTED_TEMPLATES_A_DAY, OUTSIDE_DAILY_LIMIT, QUICK_REPLY_MAX_CHARS, TEMPLATES, TEMPLATE_LANGUAGES, TEMPLATE_NAMES,
  bookedPaymentTemplate, categoryOf, moneyInTemplate, outsideDailyLimit, questionWaitingTemplate, renderTemplate, templateEnvName, validCall,
  type TemplateDef, type TemplateName,
} from '../src/transport/templates';
import { buildPlan, contentBody, run, sourceTemplates, SAMPLES } from '../scripts/submit-templates';
import { ASK_MAX_MS, sendLaterTick, stopSendLaterTimer } from '../src/brain/sendLater';
import { DETAILS, LINK_URL, world, type World } from './support/sendWorld';
import type { Deps, SendOptions, SendRoute, Store, TemplateCall } from '../src/types';

afterEach(() => { stopSendLaterTimer(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

const UK = '+447700900123';
const NOW = '2026-12-03T12:00:00.000Z';
const HOUR = 3_600_000;
const BASE_ENV = {
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'twilio-secret', TWILIO_WHATSAPP_FROM: 'whatsapp:+14155238886', ALLOWED_WHATSAPP_NUMBERS: UK,
};
const sidOf = (name: string, lang: string) => `HX${createHash('md5').update(`${name}:${lang}`).digest('hex')}`;
function sids(names: readonly string[] = TEMPLATE_NAMES): Record<string, string> {
  const out: Record<string, string> = {};
  for (const n of names) for (const l of TEMPLATE_LANGUAGES) out[templateEnvName(n as TemplateName, l)] = sidOf(n, l);
  return out;
}
const defs = TEMPLATES as Record<TemplateName, TemplateDef>;
const QUICK = TEMPLATE_NAMES.filter((n) => defs[n].quick);

/** One person on WhatsApp who last texted 30 hours ago (the window is closed), a real sender with Twilio mocked. */
function setup(o: { env?: Record<string, string>; respond?: () => Response } = {}) {
  const store: Store = createStore();
  const clock = createClock(NOW);
  const state = newUserState({ userId: 'u1', name: 'sam', phone: UK, personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false, consentAt: '', joinedAt: '' }, []);
  state.flags.sendToWhatsApp = true;
  state.flags.lastInboundAt = new Date(new Date(NOW).getTime() - 30 * HOUR).toISOString();
  store.put(state);
  const calls: URLSearchParams[] = [];
  const fetchImpl = (async (_url: string, init: RequestInit) => {
    calls.push(new URLSearchParams(String(init.body)));
    return o.respond ? o.respond() : new Response(JSON.stringify({ sid: `SM${calls.length}` }), { status: 201 });
  }) as unknown as typeof fetch;
  const env: Record<string, string> = { ...BASE_ENV, ...(o.env ?? sids()) };
  const send = createSender({ store, clock, env, fetchImpl });
  return { store, clock, env, send, calls, state: () => store.require('u1') };
}

const MONEY_IN = moneyInTemplate([{ amount: '£50', from: 'Junaid Dikko', refund: false }], '£50')!;
const BOOKED = bookedPaymentTemplate({ amount: '£20', name: 'Jay' })!;
const EVENING: TemplateCall = { name: 'stash_evening_week_left', vars: ['£12', '£40'] };

// =====================================================================================================================
describe('1. the templates and their buttons', () => {
  it('the three new templates, word for word', () => {
    expect(renderTemplate(MONEY_IN)).toBe('Money in: £50 from Junaid Dikko. Tap the button to see how your week looks now.\n[How am I doing?]');
    expect(renderTemplate(BOOKED)).toBe("It's time for the £20 to Jay you booked. Tap the button and I'll send the link to approve it in your bank. Nothing is sent until you approve it.\n[Send the link]");
    expect(renderTemplate(questionWaitingTemplate()!)).toBe("I have a quick question about a payment in your account, so your figures stay right. Tap the button and I'll ask it.\n[Ask me]");
  });

  it('money in: one payment says who from, a refund says so, several are counted with their total', () => {
    expect(moneyInTemplate([{ amount: '£22.75', from: 'Trainline', refund: true }], '£22.75')!.vars).toEqual(['£22.75 refund from Trainline']);
    expect(moneyInTemplate([{ amount: '£50.00', refund: false }], '£50.00')!.vars).toEqual(['£50.00']);
    expect(moneyInTemplate([{ amount: '£400.00', from: 'A', refund: false }, { amount: '£12.50', from: 'B', refund: false }], '£412.50')!.vars).toEqual(['2 payments, £412.50 in all']);
    expect(moneyInTemplate([], '£0.00')).toBeNull();
    // A name on two lines is put on one (WhatsApp refuses a new line in a variable).
    expect(moneyInTemplate([{ amount: '£5.00', from: 'A\nB', refund: false }], '£5.00')!.vars).toEqual(['£5.00 from A B']);
  });

  it('each goes for its kind and no other', () => {
    expect(validCall('money_in', MONEY_IN)).toBe(true);
    expect(validCall('reply', BOOKED)).toBe(true);
    expect(validCall('question', questionWaitingTemplate()!)).toBe(true);
    expect(validCall('daily_reminder', MONEY_IN)).toBe(false);
    expect(validCall('money_in', BOOKED)).toBe(false);
    expect(KIND_RULES.money_in.outside).toBe('template');
  });

  it('a quick reply is short, takes no variable, never sits beside a URL button, and is UTILITY', () => {
    expect(QUICK.sort()).toEqual(['stash_booked_payment_due', 'stash_habits_update', 'stash_money_in', 'stash_question_waiting', 'stash_weekly_recap', 'stash_weekly_recap_late']);
    for (const n of QUICK) {
      const d = defs[n];
      expect(d.quick!.text.length, n).toBeGreaterThan(0);
      expect(d.quick!.text.length, n).toBeLessThanOrEqual(QUICK_REPLY_MAX_CHARS);
      expect(d.quick!.text, n).not.toMatch(/\{\{/);
      expect(d.button, n).toBeUndefined();
      expect(categoryOf(n), n).toBe('UTILITY');
    }
  });

  it('the weekly recaps tell the person to tap, as revision 2', () => {
    for (const n of ['stash_weekly_recap', 'stash_weekly_recap_late'] as const) {
      expect(defs[n].body).toMatch(/Tap the button for the full recap\.$/);
      expect(defs[n].revision).toBe(2);
      expect(defs[n].quick).toEqual({ text: 'Full recap' });
    }
  });

  it('the document names each quick reply, and only on the templates that have one', () => {
    const doc = readFileSync(new URL('../docs/whatsapp-templates.md', import.meta.url), 'utf8');
    const sections = new Map(doc.split(/^#### /m).slice(1).filter((p) => p.startsWith('stash_')).map((p) => [p.split('\n')[0].trim(), p]));
    for (const n of TEMPLATE_NAMES) {
      const said = /\*\*Quick reply:\*\* `([^`]+)`/.exec(sections.get(n) ?? '')?.[1];
      expect(said, n).toBe(defs[n].quick?.text);
    }
  });
});

// =====================================================================================================================
describe('2. submitting them (scripts/submit-templates.ts)', () => {
  it('a quick reply is created as twilio/quick-reply with the template\'s name as its id; the others are unchanged', () => {
    const { items, problems } = buildPlan(sourceTemplates(), 'https://stash.example.test');
    expect(problems).toEqual([]);
    const booked = items.find((i) => i.name === 'stash_booked_payment_due' && i.language === 'en_GB')!;
    expect(contentBody(booked)).toEqual({
      friendly_name: 'stash_booked_payment_due', language: 'en_GB', variables: { 1: '£20', 2: 'Jay' },
      types: { 'twilio/quick-reply': { body: defs.stash_booked_payment_due.body, actions: [{ title: 'Send the link', id: 'stash_booked_payment_due' }] } },
    });
    const recap = items.find((i) => i.codeName === 'stash_weekly_recap' && i.language === 'en')!;
    expect(recap.name).toBe('stash_weekly_recap_v2');
    expect(Object.keys(contentBody(recap).types as object)).toEqual(['twilio/quick-reply']);
    expect(Object.keys(contentBody(items.find((i) => i.name === 'stash_daily_morning')!).types as object)).toEqual(['twilio/text']);
    expect(Object.keys(contentBody(items.find((i) => i.name === 'stash_bank_link_ended')!).types as object)).toEqual(['twilio/call-to-action']);
    for (const n of QUICK) expect(SAMPLES[n], n).toHaveLength(defs[n].vars.length);
  });

  it('a quick reply that is too long, or beside a URL button, stops a submit', () => {
    const bad = buildPlan([
      { name: 'stash_x', body: 'Hello.', bodyVars: 0, category: 'UTILITY', quick: { text: 'This is far too long for a button' } },
      { name: 'stash_y', body: 'Hello.', bodyVars: 0, category: 'UTILITY', quick: { text: 'Ok' }, button: { text: 'Go', path: 'link' } },
    ], 'https://stash.example.test', { stash_x: [], stash_y: [] });
    expect(bad.problems).toEqual([
      `stash_x: the quick-reply button's words must be 1 to ${QUICK_REPLY_MAX_CHARS} characters.`,
      'stash_y: a template takes a URL button or a quick reply, not both.',
    ]);
  });

  it('--only plans just the named templates (a dry run asks Twilio for nothing with no credentials); a name that is not a template is refused', async () => {
    const lines: string[] = [];
    const fetchImpl = (async () => { throw new Error('no network in a dry run without credentials'); }) as never;
    expect(await run(['--only', 'stash_money_in,stash_weekly_recap'], {}, fetchImpl, (l) => lines.push(l))).toBe(0);
    const would = lines.filter((l) => l.startsWith('WOULD CREATE')).map((l) => l.split(' ').slice(2, 4).join(' '));
    expect(would).toEqual(['stash_weekly_recap_v2 [en_GB]', 'stash_weekly_recap_v2 [en]', 'stash_money_in [en_GB]', 'stash_money_in [en]']);
    expect(lines.some((l) => l.includes('quick reply: "How am I doing?"'))).toBe(true);
    const bad: string[] = [];
    expect(await run(['--only=stash_nope'], {}, fetchImpl, (l) => bad.push(l))).toBe(2);
    expect(bad[0]).toBe('Not a template: stash_nope');
    expect(await run(['--only'], {}, fetchImpl, () => {})).toBe(2);
  });
});

// =====================================================================================================================
describe('3. the one-a-day limit is for routine updates', () => {
  it('what is outside it: what they asked for, and problems with their bank link or payment', () => {
    expect([...OUTSIDE_DAILY_LIMIT].sort()).toEqual([
      'stash_bank_link_ended', 'stash_bank_relinked', 'stash_booked_payment_due', 'stash_money_in',
      'stash_payment_failed', 'stash_refund_ended', 'stash_refund_ended_no_restart', 'stash_subscription_ended',
    ]);
    for (const n of OUTSIDE_DAILY_LIMIT) expect(TEMPLATE_NAMES as string[], n).toContain(n);
    for (const n of ['stash_daily_morning', 'stash_weekly_recap', 'stash_evening_week_left', 'stash_question_waiting', 'stash_hidden_update']) expect(outsideDailyLimit(n), n).toBe(false);
  });

  it('money in goes after the day\'s template has gone, and does not use the day up for the evening message', async () => {
    const w = setup();
    expect((await w.send('u1', 'eod_rebalance', 'evening', { template: EVENING })).delivery).toMatchObject({ ok: true });
    const day = w.state().flags.lastTemplateDay;
    expect(day).toBeDefined();
    expect((await w.send('u1', 'money_in', 'note', { template: MONEY_IN })).delivery).toMatchObject({ ok: true, template: { name: 'stash_money_in' } });
    expect((await w.send('u1', 'reply', 'due', { template: BOOKED })).delivery).toMatchObject({ ok: true, template: { name: 'stash_booked_payment_due' } });
    // A second routine template the same day is still refused.
    expect((await w.send('u1', 'eod_rebalance', 'evening', { template: EVENING })).delivery).toMatchObject({ ok: false, status: 'template_cap' });
    expect(w.calls.map((c) => c.get('ContentSid'))).toEqual([sidOf('stash_evening_week_left', 'en_GB'), sidOf('stash_money_in', 'en_GB'), sidOf('stash_booked_payment_due', 'en_GB')]);
    expect(w.calls.every((c) => !c.has('Body'))).toBe(true);
    expect(w.state().flags.uncountedTemplates).toEqual({ day, count: 2 });

    const first = setup();
    await first.send('u1', 'money_in', 'note', { template: MONEY_IN });
    expect(first.state().flags.lastTemplateDay).toBeUndefined();
    expect((await first.send('u1', 'eod_rebalance', 'evening', { template: EVENING })).delivery).toMatchObject({ ok: true });
  });

  it(`FAIL-SAFE: they stop at ${MAX_UNCOUNTED_TEMPLATES_A_DAY} a day, and start again the next day`, async () => {
    const w = setup();
    for (let i = 0; i < MAX_UNCOUNTED_TEMPLATES_A_DAY; i += 1) expect((await w.send('u1', 'money_in', `note ${i}`, { template: MONEY_IN })).delivery?.ok, String(i)).toBe(true); // (the same text twice is refused as a duplicate)
    expect((await w.send('u1', 'money_in', 'one more', { template: MONEY_IN })).delivery).toMatchObject({ ok: false, status: 'template_cap' });
    expect(w.calls).toHaveLength(MAX_UNCOUNTED_TEMPLATES_A_DAY);
    w.clock.set(new Date(new Date(NOW).getTime() + 24 * HOUR).toISOString());
    expect((await w.send('u1', 'money_in', 'the next day', { template: MONEY_IN })).delivery?.ok).toBe(true);
    expect(w.state().flags.uncountedTemplates?.count).toBe(1);
  });

  it('one Twilio refuses is not counted; with no approved id nothing goes and nothing is counted', async () => {
    const refused = setup({ respond: () => new Response(JSON.stringify({ code: 63016, message: 'no' }), { status: 400 }) });
    expect((await refused.send('u1', 'money_in', 'note', { template: MONEY_IN })).delivery).toMatchObject({ ok: false, status: 'refused' });
    expect(refused.state().flags.uncountedTemplates?.count).toBe(0);
    const none = setup({ env: {} });
    expect((await none.send('u1', 'money_in', 'note', { template: MONEY_IN })).delivery).toMatchObject({ ok: false, status: 'no_template' });
    expect(none.calls).toHaveLength(0);
    expect(none.state().flags.uncountedTemplates).toBeUndefined();
  });

  it('templateReady: only for someone really reached on WhatsApp, and only with the approved id set', () => {
    const w = setup();
    expect(w.send.templateReady?.('u1', 'stash_booked_payment_due')).toBe(true);
    expect(w.send.templateReady?.('u1', 'stash_not_a_template')).toBe(false);
    expect(w.send.templateReady?.('nobody', 'stash_booked_payment_due')).toBe(false);
    expect(setup({ env: {} }).send.templateReady?.('u1', 'stash_booked_payment_due')).toBe(false);
    const im = setup();
    const s = im.state();
    s.flags.channel = 'imessage';
    im.store.put(s);
    expect(im.send.templateReady?.('u1', 'stash_booked_payment_due')).toBe(false);
  });
});

// =====================================================================================================================
describe('4. a booked payment whose time comes after 24 hours of quiet', () => {
  const ON = { SEND_LATER_ENABLED: '1' };
  const creates = (w: World) => w.calls.filter((c) => c.path === '/payment_initiation/payment/create').length;
  const later = (w: World, ms: number) => w.deps.clock.set(new Date(w.deps.clock.now().getTime() + ms).toISOString());

  /** The send world, as a person on WhatsApp: `closed` says whether the 24-hour window is closed; every send's options are kept. */
  async function wa(o: { ready?: boolean } = {}) {
    const w = await world({ env: ON });
    const real = w.deps.send;
    const seen: { text: string; opts?: SendOptions }[] = [];
    const box = { closed: false, ready: o.ready ?? true };
    const route = (): SendRoute => (box.closed ? { via: 'template', lang: 'en_GB', usedToday: true, ready: () => box.ready } : { via: 'free' });
    const send = (async (...a: Parameters<Deps['send']>) => { seen.push({ text: a[2], opts: a[3] }); return real(...a); }) as Deps['send'];
    w.deps.send = Object.assign(send, { route, templateReady: () => box.ready });
    const s = w.s();
    s.flags.channel = 'whatsapp';
    s.flags.lastInboundAt = w.deps.clock.now().toISOString();
    w.deps.store.put(s);
    return { w, seen, box };
  }
  async function book(w: World, text: string): Promise<string> {
    const first = await w.say(text);
    if (first.startsWith("What's Jay's")) await w.say(DETAILS);
    return w.say('YES');
  }

  it('it can be booked for after the window closes once the template is approved; before, it is refused as it was', async () => {
    const a = await wa();
    expect(await book(a.w, 'send £20 to Jay in 3 days')).toMatch(/^Booked\. I'll text you the link for £20 to Jay /);
    const b = await wa({ ready: false });
    const refused = await b.w.say('send £20 to Jay in 3 days');
    const said = refused.startsWith("What's Jay's") ? await b.w.say(DETAILS) : refused;
    expect(said).toMatch(/^On WhatsApp I can only text you within a day of your last message/);
    expect(b.w.s().scheduledSends ?? []).toHaveLength(0);
  });

  it('at its time the template goes and nothing is set up at the bank; the tap sets it up and sends the link, once', async () => {
    const { w, seen, box } = await wa();
    await book(w, 'send £20 to Jay in 3 days');
    box.closed = true;
    later(w, 3 * 24 * HOUR);
    seen.length = 0;
    await sendLaterTick(w.deps, w.deps.clock.now());
    expect(seen).toHaveLength(1);
    expect(seen[0].opts?.template).toEqual({ name: 'stash_booked_payment_due', vars: ['£20', 'Jay'] });
    expect(seen[0].text).toBe(renderTemplate(BOOKED));
    expect(w.s().scheduledSends![0]).toMatchObject({ status: 'asked', askedAt: w.deps.clock.now().toISOString() });
    expect(creates(w)).toBe(0);
    // Another tick: nothing more is sent, and it still waits.
    await sendLaterTick(w.deps, w.deps.clock.now());
    expect(seen).toHaveLength(1);

    // They tap "Send the link" two hours later: a text from them, so the window is open.
    later(w, 2 * HOUR);
    box.closed = false;
    await w.say('Send the link');
    const said = w.sent().at(-1)!;
    expect(said).toMatch(/^It's time for the £20 to Jay you booked\.\n/);
    expect(said).toContain('Tap to approve the £20 to Jay in your bank');
    expect(creates(w)).toBe(1);
    expect(w.s().scheduledSends![0].status).toBe('done');
    // A second tap sets nothing more up.
    await w.say('Send the link');
    expect(creates(w)).toBe(1);
  });

  it('"scheduled payments" shows it as ready, and "cancel 1" cancels it: nothing is ever set up', async () => {
    const { w, box } = await wa();
    await book(w, 'send £20 to Jay in 3 days');
    box.closed = true;
    later(w, 3 * 24 * HOUR);
    await sendLaterTick(w.deps, w.deps.clock.now());
    box.closed = false;
    expect(await w.say('scheduled payments')).toBe('Booked: £20 to Jay, ready now, say "send the link". To stop it, say "cancel 1".');
    expect(await w.say('cancel 1')).toBe('Done. The £20 to Jay is cancelled. Nothing was sent.');
    expect(w.s().scheduledSends![0].status).toBe('cancelled');
    await w.say('send the link');
    expect(creates(w)).toBe(0);
  });

  it('not tapped in a day: nothing is set up; a late tap is answered once, plainly', async () => {
    const { w, seen, box } = await wa();
    await book(w, 'send £20 to Jay in 3 days');
    box.closed = true;
    later(w, 3 * 24 * HOUR);
    await sendLaterTick(w.deps, w.deps.clock.now());
    later(w, ASK_MAX_MS + 60_000);
    seen.length = 0;
    await sendLaterTick(w.deps, w.deps.clock.now());
    expect(w.s().scheduledSends![0]).toMatchObject({ status: 'missed' });
    expect(w.s().scheduledSends![0].missedOwed).toBeUndefined();
    expect(seen).toHaveLength(0);
    box.closed = false;
    expect(await w.say('Send the link')).toBe('That was a while ago, so I\'ve not set up the £20 to Jay. Nothing was sent. Say "send £20 to Jay" to do it now.');
    expect(creates(w)).toBe(0);
    expect(w.s().scheduledSends![0].askGoneTold).toBe(true);
  });

  it('no approved id at its time: missed, with its one line owed for when they can be told, as before', async () => {
    const { w, seen, box } = await wa();
    await book(w, 'send £20 to Jay in 10 minutes');
    box.closed = true;
    box.ready = false;
    later(w, 10 * 60_000);
    seen.length = 0;
    await sendLaterTick(w.deps, w.deps.clock.now());
    expect(seen).toHaveLength(0);
    expect(w.s().scheduledSends![0]).toMatchObject({ status: 'missed', missedOwed: true });
    box.closed = false;
    await sendLaterTick(w.deps, w.deps.clock.now());
    expect(w.sent().at(-1)).toMatch(/^I couldn't text you the link for the £20 to Jay at /);
  });

  it('the money-in button\'s own words are a question the rules already answer (no model needed)', async () => {
    const { w } = await wa();
    const said = await w.say(defs.stash_money_in.quick!.text);
    expect(said).not.toMatch(/not sure what you mean/i);
    expect(said).toMatch(/week/i);
  });

  it('"send the link" with nothing waiting for it is read as any other text', async () => {
    const { w } = await wa();
    const said = await w.say('send the link');
    expect(said).not.toMatch(/booked|while ago/);
    expect(creates(w)).toBe(0);
  });
});
