// 3 Dec 2026: every UK link through Fena (BANK_PROVIDER_GB=fena). Fena only reads a bank, so a send is told plainly it is not here yet,
// never offered an "add a bank" link that would loop back to Fena; the welcome does not list sending money.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { world } from './support/sendWorld';
import * as copy from '../src/copy/sendMoney';
import { nextLinkCanPay } from '../src/bank/linkPays';
import { ukLinksCanPay } from '../src/bank/countries';
import { coreFeatureSet } from '../src/copy/linking';

const FENA = { FENA_TERMINAL_ID: 'abc123abc123abc123abc123', FENA_TERMINAL_SECRET: 'secret' };

afterEach(() => { vi.unstubAllEnvs(); });

describe('Fena for every UK link', () => {
  it('a UK link can pay only when the UK is not on a read-only provider', () => {
    expect(ukLinksCanPay({ BANK_PROVIDER_GB: 'plaid' })).toBe(true);
    expect(ukLinksCanPay({})).toBe(true);
    expect(ukLinksCanPay({ BANK_PROVIDER_GB: 'fena' })).toBe(false);
    expect(ukLinksCanPay({ BANK_PROVIDER_GB: 'lunchflow' })).toBe(false);
  });

  it('a number on FENA_PHONES links through Fena whatever the UK uses, so its next link cannot pay', () => {
    const env = { BANK_PROVIDER_GB: 'plaid', ...FENA, FENA_PHONES: '+447700900123' };
    expect(nextLinkCanPay('+447700900123', env)).toBe(false);
    expect(nextLinkCanPay('+447700900999', env)).toBe(true);
    expect(nextLinkCanPay('+447700900999', { ...env, BANK_PROVIDER_GB: 'fena' })).toBe(false);
  });

  it('the welcome lists sending money only while a UK link can pay', () => {
    expect(coreFeatureSet('GB', { SEND_MONEY_ENABLED: '1', BANK_PROVIDER_GB: 'plaid' }).send).toBe(true);
    expect(coreFeatureSet('GB', { SEND_MONEY_ENABLED: '1', BANK_PROVIDER_GB: 'fena' }).send).toBe(false);
  });

  it('a send with no bank that can pay is told plainly, with no link offered, when the next link would be Fena', async () => {
    const w = await world({ link: 'none', env: { MULTI_BANK_ENABLED: '1', ...FENA, FENA_PHONES: '+447700900123' } });
    expect(await w.say('send £30 to Jay')).toBe(copy.SEND_NOT_YET);
    expect(w.s().sendWaiting).toBeUndefined();
  });

  it('unchanged when the next link can pay: the link is offered as before', async () => {
    const w = await world({ link: 'none', env: { MULTI_BANK_ENABLED: '1' } });
    expect(await w.say('send £30 to Jay')).toBe(copy.NEEDS_BANK_LINK);
  });
});
