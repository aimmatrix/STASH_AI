// The bank providers Stash can link with, built from env. Adding Plaid for the
// UK = a plaid.ts implementing BankProvider, one line below, then
// BANK_PROVIDER_GB=plaid. Nothing else in the assistant changes.
import type { BankProviderId, CountryCode } from '../types';
import { getPersona, PERSONAS } from '../fixtures/personas';
import { toLocalIsoDay } from '../clock';
import { createMono, monoConfig } from './mono';
import { createTrueLayer, trueLayerConfig } from './truelayer';
import { providerFor } from './countries';
import { LinkError, SyncError, type BankProvider, type Fetch } from './types';

export type Providers = Record<BankProviderId, BankProvider>;

/** The test personas as a "bank": the link page lists them and finish() loads one's history. */
export function createDemoBank(now: () => Date = () => new Date()): BankProvider {
  return {
    id: 'demo',
    label: 'Demo bank',
    configured: true,
    async start(i) {
      return { url: `${i.callbackUrl}?demo=1` };
    },
    async finish(i) {
      const persona = getPersona(i.query.persona ?? '');
      if (!persona) throw new LinkError('Pick one of the demo banks.');
      return {
        provider: 'demo',
        institution: `Demo bank (${persona.name})`,
        currency: 'GBP',
        accounts: [{ id: `demo_${persona.id}`, name: `${persona.name}'s current account`, type: 'TRANSACTION', currency: 'GBP', balance: null, used: true }],
        txns: persona.history(toLocalIsoDay(now(), i.tz)),
      };
    },
    // The demo bank's feed is the scheduler's persona replay, not a sync (no credential is ever kept for it).
    async sync() {
      throw new SyncError('The demo bank has nothing to sync.');
    },
  };
}

function notYet(id: BankProviderId, label: string): BankProvider {
  const fail = async (): Promise<never> => { throw new LinkError(`Bank linking through ${label} isn't set up yet.`, false); };
  return { id, label, configured: false, start: fail, finish: fail, sync: fail };
}

export function createProviders(env: Record<string, string | undefined>, f: Fetch = fetch, now: () => Date = () => new Date()): Providers {
  return {
    truelayer: createTrueLayer(trueLayerConfig(env), f, now),
    mono: createMono(monoConfig(env), f),
    plaid: notYet('plaid', 'Plaid'),
    demo: createDemoBank(now),
  };
}

export function providerForCountry(providers: Providers, country: CountryCode, env: Record<string, string | undefined>): BankProvider {
  return providers[providerFor(country, env)];
}

/** Persona choices for the demo bank page. */
export function demoChoices(): { id: string; name: string; blurb: string }[] {
  return Object.values(PERSONAS).map((p) => ({ id: p.id, name: p.name, blurb: p.blurb }));
}
