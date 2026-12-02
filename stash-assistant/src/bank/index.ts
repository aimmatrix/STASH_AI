// The bank providers Stash can link with, built from env. Plaid (run 8 task 18.3) is
// built beside TrueLayer and Mono and is used for the UK only with
// BANK_PROVIDER_GB=plaid (bank/countries.ts providerFor); unset, TrueLayer as before.
import type { BankProviderId, CountryCode } from '../types';
import { getPersona, PERSONAS } from '../fixtures/personas';
import { toLocalIsoDay } from '../clock';
import { createMono, monoConfig } from './mono';
import { createPlaid, plaidConfig } from './plaid';
import { createLunchFlow, lunchFlowAllows, lunchFlowConfig } from './lunchflow';
import { createFena, fenaConfig, fenaPhoneAllows } from './fena';
import { createTrueLayer, trueLayerConfig } from './truelayer';
import { providerFor } from './countries';
import { LinkError, SyncError, type BankProvider, type Fetch } from './types';

export type Providers = Record<BankProviderId, BankProvider>;

/**
 * The test personas as a "bank": the link page lists them and finish() loads one's history. It is the SIMULATOR's: with
 * `enabled` false (createProviders turns it off unless SIMULATOR=1) it is not configured and refuses to start or finish, so
 * a `?demo=1` or `?persona=` on a link can never load made-up money into a real person's account.
 */
export function createDemoBank(now: () => Date = () => new Date(), enabled = true): BankProvider {
  const off = (): never => { throw new LinkError('The demo bank is only for the simulator.', false); };
  return {
    id: 'demo',
    label: 'Demo bank',
    configured: enabled,
    async start(i) {
      if (!enabled) return off();
      return { url: `${i.callbackUrl}?demo=1` };
    },
    async finish(i) {
      if (!enabled) return off();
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

export function createProviders(env: Record<string, string | undefined>, f: Fetch = fetch, now: () => Date = () => new Date()): Providers {
  return {
    truelayer: createTrueLayer(trueLayerConfig(env), f, now),
    mono: createMono(monoConfig(env), f),
    plaid: createPlaid(plaidConfig(env), f),
    // The owner's own Lunch Flow test (SIMULATOR=1 only; BANK_PROVIDER_GB=lunchflow): bank/lunchflow.ts.
    lunchflow: createLunchFlow(lunchFlowConfig(env), f, now),
    // Fena's AIS Data API (bank/fena.ts): BANK_PROVIDER_GB=fena for the UK, or only the numbers on FENA_PHONES (providerForUser).
    fena: createFena(fenaConfig(env), f, { now }),
    demo: createDemoBank(now, env.SIMULATOR === '1'),
  };
}

export function providerForCountry(providers: Providers, country: CountryCode, env: Record<string, string | undefined>): BankProvider {
  return providers[providerFor(country, env)];
}

/**
 * The provider for this person: the owner's own numbers on LUNCHFLOW_PHONES go to Lunch Flow (their own banks, read with their own
 * key); numbers on FENA_PHONES go to Fena; everyone else follows their country exactly as before. Unset LUNCHFLOW_PHONES and FENA_PHONES
 * (or no keys): always the country's provider.
 */
export function providerForUser(providers: Providers, user: { phone?: string; country: CountryCode }, env: Record<string, string | undefined>): BankProvider {
  // FENA_PHONES (the owner's Fena test, 2 Dec 2026) comes first: a number on it links through Fena whatever else is set. Unset: nothing changes.
  if (providers.fena.configured && fenaPhoneAllows(fenaConfig(env), user.phone)) return providers.fena;
  const cfg = lunchFlowConfig(env);
  if (cfg && cfg.phones.length > 0 && lunchFlowAllows(cfg, user.phone)) return providers.lunchflow;
  return providerForCountry(providers, user.country, env);
}

/** Persona choices for the demo bank page. */
export function demoChoices(): { id: string; name: string; blurb: string }[] {
  return Object.values(PERSONAS).map((p) => ({ id: p.id, name: p.name, blurb: p.blurb }));
}
