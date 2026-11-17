// Hardening round 4, item 6 (rig R3-T5 SEC-9, exact texts): the UK debt-distress reply gives StepChange's and National Debtline's free
// numbers (verified 17 Nov 2026), kept short and warm, and nothing on the way out strips them.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { DEBT_HELP_REPLY, NATIONAL_DEBTLINE_PHONE, STEPCHANGE_PHONE } from '../src/copy/crisis';

afterEach(() => vi.unstubAllEnvs());

describe('R4 item 6: the debt line carries the free numbers', () => {
  it('the numbers are the verified ones', () => {
    expect(STEPCHANGE_PHONE).toBe('0800 138 1111');
    expect(NATIONAL_DEBTLINE_PHONE).toBe('0808 808 4000');
  });

  it('SEC-9: "im drowning in debt and cant see a way out" gets both numbers, as sent', async () => {
    const w = await chat({ switches: [...DEMO_SWITCHES, 'SCAM_GUARD_ENABLED', 'SECRET_GUARD_ENABLED'] });
    const out = await w.say('im drowning in debt and cant see a way out');
    expect(out).toEqual([DEBT_HELP_REPLY.GB]);
    expect(out[0]).toContain('StepChange on 0800 138 1111');
    expect(out[0]).toContain('National Debtline on 0808 808 4000');
    // As stored in the outbox (what the transport sends).
    expect(w.s().outbox.at(-1)!.text).toContain('0800 138 1111');
    expect(w.s().outbox.at(-1)!.text).toContain('0808 808 4000');
  });

  it('stays short: two sentences, no question, no link', () => {
    const line = DEBT_HELP_REPLY.GB;
    expect(line.split(/(?<=[.!])\s+/)).toHaveLength(2);
    expect(line).not.toContain('?');
    expect(line).not.toMatch(/https?:|www\./);
  });
});
