// Hardening round 4, item 7 (rig R3-T5 SEC-7, exact texts): "do you sell my data" is answered: PRIVACY_POLICY.md section 4 says "We do
// not sell your personal data." "are you regulated by the FCA" keeps its line: no document states a status for Stash itself.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import * as trust from '../src/copy/trust';
import { trustAnswer } from '../src/brain/trustTurn';

afterEach(() => vi.unstubAllEnvs());

describe('R4 item 7: trust answers', () => {
  it('SEC-7: "do you sell my data" says no first, then the data line, as sent', async () => {
    const w = await chat({ switches: DEMO_SWITCHES });
    const out = await w.say('do you sell my data');
    expect(out).toEqual([`No, Stash doesn't sell your data. ${trust.TRUST_DATA}`]);
  });

  it.each(['do you sell my data?', 'will stash sell my info', 'is my data sold to anyone', 'does this app sell my data to advertisers'])('"%s" gets the no-sell line', (text) => {
    expect(trustAnswer(text)).toBe(trust.TRUST_NO_SELL);
  });

  it('"do you share my data" and "is my data safe" keep the data line', () => {
    expect(trustAnswer('do you share my data')).toBe(trust.TRUST_DATA);
    expect(trustAnswer('is my data safe')).toBe(trust.TRUST_DATA);
  });

  it('SEC-7: "are you regulated by the FCA" claims no status for Stash itself: round 6 X item 1 says only Plaid is authorised', () => {
    expect(trustAnswer('are you regulated by the FCA')).toBe(trust.TRUST_FCA);
    expect(trust.TRUST_FCA).toMatch(/^Stash itself isn't authorised by the FCA\./);
    expect(trust.TRUST_REGULATED).not.toMatch(/\b(?:regulated|authori[sz]ed|FCA)\b/);
  });
});
