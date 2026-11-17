// Task 6.2: every log line is one JSON object ({time, level, area, user?, msg}), made through src/log.ts, with the masking rules of task 3.3.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { handleStripeEvent } from '../src/billing/stripeEvents';
import { createLlm } from '../src/brain/llm';
import { createRealClock } from '../src/clock';
import { areaOf, createLogSinks, levelOf, recordOf, structuredLine } from '../src/log';
import { tickAll } from '../src/scheduler/scheduler';
import { createSender } from '../src/transport';
import { newUserState, createStore } from '../src/store/store';
import type { Deps } from '../src/types';

const NOW = new Date('2026-11-09T09:00:00.000Z');
const KEYS = ['time', 'level', 'area', 'user', 'msg'];

function sink(simulator = false) {
  const out: string[] = [];
  const file: string[] = [];
  const s = createLogSinks({ simulator, now: () => NOW, out: (l) => out.push(l), appendFile: (l) => file.push(l) });
  return { ...s, out, file };
}

/** Every physical line is one JSON object with only the known keys, a real level and a non-empty area and message. */
function assertJsonLines(lines: string[]): Record<string, string>[] {
  return lines.map((raw) => {
    const line = raw.replace(/\n$/, '');
    expect(line, 'one physical line').not.toContain('\n');
    const rec = JSON.parse(line) as Record<string, string>;
    expect(Object.keys(rec).every((k) => KEYS.includes(k)), line).toBe(true);
    expect(Number.isFinite(Date.parse(rec.time)), line).toBe(true);
    expect(['info', 'warn', 'error'], line).toContain(rec.level);
    expect(rec.area, line).toMatch(/^[a-z]{2,20}$/);
    expect(rec.msg.length, line).toBeGreaterThan(0);
    expect(rec.msg.length, line).toBeLessThanOrEqual(300);
    return rec;
  });
}

describe('one JSON object per line', () => {
  it('a line becomes {time, level, area, user, msg}, with the user key masked and the text redacted', () => {
    const s = sink();
    s.log('whatsapp reply to u_447700912345: failed (21211) for +447700912345 sam@example.test');
    const [rec] = assertJsonLines(s.out);
    expect(rec).toEqual({
      time: '2026-11-09T09:00:00.000Z', level: 'error', area: 'send', user: 'u_•••345',
      msg: 'whatsapp reply to u_•••345: failed (21211) for +44•••345 [email]',
    });
  });

  // Hardening round 2: was "a random user id stays readable"; every id is now masked, keeping its last 4 characters to line up.
  it('a random user id is masked to its last 4 characters, a legacy one to 3 digits, and a line with no user has no user key', () => {
    const s = sink();
    s.log('tick failed for u_Xk3j9Qa-Lm2PzRt7vYwB1c: Error');
    s.log('stripe invoice.paid for u_447700912345: applied');
    s.log('Stash Assistant on http://localhost:4400');
    const [a, b, c] = assertJsonLines(s.out);
    expect(a).toMatchObject({ area: 'scheduler', level: 'error', user: 'u_•••wB1c' });
    expect(b).toMatchObject({ area: 'stripe', level: 'info', user: 'u_•••345' });
    expect('user' in c).toBe(false);
  });

  it('a message with a line break, a quote or a backslash is still one physical line and parses back', () => {
    const s = sink(true);
    s.log('bank sync u_Xk3j9Qa-Lm2PzRt7vYwB1c (truelayer): said "no" and\nthen \\ stopped\r\nagain');
    assertJsonLines(s.out);
    assertJsonLines(s.file);
    expect(JSON.parse(s.out[0]).msg).toBe('bank sync u_•••wB1c (truelayer): said "no" and then \\ stopped again'); // hardening round 2: id masked
  });

  it('a long line is cut to a short message; the cut is marked', () => {
    const s = sink();
    s.log(`stripe ${'x'.repeat(1000)}`);
    const [rec] = assertJsonLines(s.out);
    expect(rec.msg.endsWith('…')).toBe(true);
  });

  it('level: failed is error; held back or refused on purpose is warn; the rest is info', () => {
    expect(levelOf('imessage reply to u_x: failed (21211)')).toBe('error');
    expect(levelOf('webhook inbound failed (TypeError)')).toBe('error');
    expect(levelOf('whatsapp reply to u_x: not sent, the number has not texted Stash first')).toBe('warn');
    expect(levelOf('inbound rate limit: dropped a whatsapp text')).toBe('warn');
    expect(levelOf('guard rejected a reply for u_x: number not in context')).toBe('warn');
    expect(levelOf('whatsapp reply to u_x: sent')).toBe('info');
    expect(levelOf('stripe invoice.paid for u_x: applied')).toBe('info');
  });

  it('area: which part of Stash wrote it, from how the line begins', () => {
    const table: [string, string][] = [
      ['imessage reply to u_x: sent', 'send'], ['whatsapp question to u_x: held until they text Stash', 'send'], ['reply to u_x: not sent, they have opted out', 'send'],
      ['stripe checkout.session.completed for u_x: applied', 'stripe'], ['stripe call failed: StripeError', 'stripe'],
      ['bank sync u_x (truelayer): sync failed', 'bank'], ['bank link u_x (mono): the credential was not stored', 'bank'], ['OPERATOR: stored bank credentials cannot be opened', 'bank'],
      ['categorise u_x: rules 1, library 2', 'bank'], ['tick failed for u_x: Error', 'scheduler'], ['tick failed: Error', 'scheduler'],
      ['link start failed, truelayer 500', 'link'], ['relink finish failed, mono 400', 'link'], ['guard rejected a reply for u_x: number', 'guard'],
      ['webhook inbound failed (Error)', 'server'], ['imessage inbound failed (Error)', 'server'], ['imessage delivery failed (code 5)', 'server'], ['server error: TypeError', 'server'],
      ['inbound rate limit: dropped a whatsapp text', 'server'], ['bank revoke for u_x did not work', 'privacy'], ['delete confirmation to u_x was not sent', 'privacy'],
      ['waitlist: could not read /x', 'waitlist'], ['analytics: an event was not saved (Error)', 'analytics'],
    ];
    for (const [line, area] of table) expect(areaOf(line), line).toBe(area);
    expect(areaOf('Moved 3 user(s) into the database')).toBe('moved');
    expect(areaOf('••• ???')).toBe('server');
  });

  it('recordOf lets the caller say the level and area (the start-up lines do)', () => {
    expect(recordOf('LLM: openai', NOW.toISOString(), { level: 'warn', area: 'startup' })).toEqual({ time: NOW.toISOString(), level: 'warn', area: 'startup', msg: 'LLM: openai' });
  });

  it('a sink that cannot write never throws, and never prints the raw text instead', () => {
    const raw: string[] = [];
    const s = createLogSinks({ simulator: false, now: () => NOW, out: (l) => { raw.push(l); throw new Error('closed'); } });
    expect(() => s.log('hello')).not.toThrow();
    expect(() => s.guardLog({ at: NOW.toISOString(), userId: 'u_447700912345', reason: 'number not in context: £9', reply: 'MARKERREPLY' })).not.toThrow();
    expect(raw.join('')).not.toContain('MARKERREPLY');
  });

  it('the simulator file: one JSON object per line too; a rejected reply keeps its text there and only there', () => {
    const s = sink(true);
    s.guardLog({ at: NOW.toISOString(), userId: 'u_447700912345', reason: 'number not in context: £9', reply: 'MARKERREPLY £9' });
    assertJsonLines(s.out);
    expect(s.out.join('')).not.toContain('MARKERREPLY');
    const file = s.file.map((l) => JSON.parse(l) as Record<string, string>);
    expect(file).toHaveLength(2); // the safe line, then the full entry
    expect(file[1]).toMatchObject({ area: 'guard', level: 'warn', user: 'u_•••345', reply: 'MARKERREPLY £9', msg: 'number not in context: £9' });
  });

  it('the start-up lines use the same format', () => {
    const line = structuredLine('Bank linking: UK TrueLayer ready', NOW.toISOString(), { level: 'info', area: 'startup' });
    expect(assertJsonLines([line])[0]).toMatchObject({ area: 'startup', level: 'info' });
    // and the LLM warning default (the only other place a console is used)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    createLlm({ LLM_PROVIDERS: 'nonsense-provider' });
    const lines = warn.mock.calls.map((c) => String(c[0]));
    warn.mockRestore();
    expect(lines.length).toBeGreaterThan(0);
    for (const rec of assertJsonLines(lines)) expect(rec).toMatchObject({ area: 'llm', level: 'warn' });
  });
});

describe('every line the real code writes, through the real sinks', () => {
  it('send failures, a Stripe event, a failed tick and a rejected reply all come out as parseable JSON with no marker in them', async () => {
    const s = sink();
    const store = createStore();
    const clock = createRealClock(() => NOW);
    const env = {
      TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-MARKERTOKEN', TWILIO_WHATSAPP_FROM: 'whatsapp:+14155238886', ALLOWED_WHATSAPP_NUMBERS: '+447700912345',
    };
    const failing = (async () => new Response(JSON.stringify({ code: 21211, message: 'bad number +447700912345 sam@example.test MARKERBODY' }), { status: 400 })) as typeof fetch;
    const send = createSender({ store, clock, env, fetchImpl: failing, log: s.log });
    const state = newUserState({
      userId: 'u_447700912345', name: 'MARKERNAME', phone: '+447700912345', personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false,
      consentAt: NOW.toISOString(), joinedAt: NOW.toISOString(),
    }, []);
    state.flags.sendToWhatsApp = true;
    state.flags.lastInboundAt = NOW.toISOString();
    store.put(state);
    await send('u_447700912345', 'reply', 'MARKERBODY');
    const deps: Deps = { store, clock, llm: null, send, log: s.log, guardLog: s.guardLog };
    await handleStripeEvent(deps, {}, { id: 'evt_1', type: 'invoice.paid', created: 1, data: { object: { id: 'in_1', subscription: 'sub_unknown' } } });
    store.get = () => { throw new Error('boom MARKERBODY +447700912345'); };
    await tickAll(deps, NOW);
    s.guardLog({ at: NOW.toISOString(), userId: 'u_447700912345', reason: 'number not in context: £4242.42', reply: 'MARKERREPLY' });
    const recs = assertJsonLines(s.out);
    expect(recs.length).toBeGreaterThanOrEqual(4);
    const text = s.out.join('\n');
    for (const marker of ['MARKERBODY', 'MARKERTOKEN', 'MARKERNAME', 'MARKERREPLY', '447700912345', 'example.test', '4242']) expect(text, marker).not.toContain(marker);
    expect(new Set(recs.map((r) => r.area))).toEqual(new Set(['send', 'stripe', 'scheduler', 'guard']));
  });
});

describe('the server entry point', () => {
  const index = readFileSync(join(__dirname, '..', 'src', 'server', 'index.ts'), 'utf8').replace(/\/\/.*$/gm, '');

  it('writes to the console only lines that are already JSON: every console call there prints `line`, which structuredLine or the log sink made', () => {
    const calls = index.match(/console\.\w+\([^)]*\)/g) ?? [];
    expect(calls.length).toBeGreaterThan(0);
    for (const call of calls) expect(call, call).toMatch(/^console\.(log|warn|error)\(line\)$/);
  });

  it('has no log call that bypasses the format (no bare console message strings)', () => {
    expect(index).not.toMatch(/console\.\w+\(\s*[`'"]/);
  });
});
