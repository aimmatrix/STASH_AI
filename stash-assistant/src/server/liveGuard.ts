// Security run S1.3: no control panel beside real people's data.
//
// SIMULATOR=1 registers the control panel and the admin routes, which can read and change anyone (PLAN 11, server/adminAuth.ts).
// That is fine on a demo wired to sandboxes; it must never sit beside a live bank, a live Stripe account or real bank data. The server
// REFUSES TO START when SIMULATOR=1 AND any live setting is present, with one plain line naming the settings (never their values), the
// same pattern as adminSecretProblem. Nothing is changed: it stops before the store is opened.
//
// FAIL-SAFE: when a setting cannot be told apart as a sandbox one, it is treated as live and the server refuses. "Live" is:
//   - Plaid:     PLAID_ENV set to anything but "sandbox" (bank/plaid.ts plaidConfig: "production" is real banks).
//   - Stripe:    STRIPE_SECRET_KEY set to anything but a test key (sk_test_ / rk_test_); sk_live_ and rk_live_ are live.
//   - TrueLayer: TRUELAYER_ENV set to anything but "sandbox" (bank/truelayer.ts trueLayerConfig: "live" is real banks).
//   - Mono:      MONO_SECRET_KEY set to anything but a test key (test_...); bank/mono.ts monoConfig: "live_..." is real banks.
// Unset or empty is never live. Without SIMULATOR=1 nothing here applies.
import { simulatorOn } from './adminAuth';
import { ANALYTICS_KEY_ENV, ANALYTICS_KEY_MIN } from '../analytics';
import { providerFor } from '../bank/countries';
import { monoConfig } from '../bank/mono';
import { plaidConfig } from '../bank/plaid';
import { fenaConfig } from '../bank/fena';
import { trueLayerConfig } from '../bank/truelayer';
import { KEY_ENV, readKey } from '../bank/vault';
import { northAmericaBanksOn } from '../features';
import { HEALTH_SECRET_MIN_LENGTH } from './health';

type Env = Record<string, string | undefined>;

const val = (env: Env, name: string): string => (env[name] ?? '').trim();

/** The names (never the values) of the settings that select a live service. Empty when every one is unset or a sandbox/test value. */
export function liveSettings(env: Env): string[] {
  const out: string[] = [];
  const plaid = val(env, 'PLAID_ENV').toLowerCase();
  if (plaid && plaid !== 'sandbox') out.push('PLAID_ENV');
  const stripe = val(env, 'STRIPE_SECRET_KEY');
  if (stripe && !/^(sk|rk)_test_/.test(stripe)) out.push('STRIPE_SECRET_KEY');
  const tl = val(env, 'TRUELAYER_ENV').toLowerCase();
  if (tl && tl !== 'sandbox') out.push('TRUELAYER_ENV');
  const mono = val(env, 'MONO_SECRET_KEY');
  if (mono && !mono.startsWith('test_')) out.push('MONO_SECRET_KEY');
  return out;
}

/** Why the server must not start (SIMULATOR=1 beside a live setting), or null when it may. Never carries a value. */
export function simulatorLiveProblem(env: Env): string | null {
  if (!simulatorOn(env)) return null;
  const live = liveSettings(env);
  if (live.length === 0) return null;
  return `SIMULATOR=1 must not run beside live settings (${live.join(', ')}): the control panel can read and change anyone. Unset SIMULATOR or use sandbox settings. The server will not start.`;
}

// ---- production readiness (23 Nov 2026): a live server (SIMULATOR is not 1) never starts with unsafe settings -------------------------
//
// Reviews R6-8, R6-2, R3-5, R6-17. Each check names settings, never their values, and the server refuses to start with one plain line
// (the same pattern as above), before the store is opened. The warnings below never stop a start; they print one line each.

/** The settings that carry a real person's messages or words to a real provider (R6-17). */
export const REAL_MESSAGE_SETTINGS = ['TWILIO_AUTH_TOKEN', 'LOOPMESSAGE_API_KEY', 'GEMINI_API_KEY'] as const;
/** The model provider keys (brain/llm.ts). */
export const MODEL_KEY_SETTINGS = ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY', 'XAI_API_KEY'] as const;
/** The countries a BANK_PROVIDER_<CODE> may name (bank/countries.ts). */
const BANK_COUNTRIES = ['GB', 'NG', 'CA', 'US'] as const;
const LLM_NAMES = ['openai', 'claude', 'gemini', 'xai'];

/** Does LLM_PROVIDERS name at least one valid provider (brain/llm.ts reads anything else as unset)? */
function llmProvidersExplicit(env: Env): boolean {
  return val(env, 'LLM_PROVIDERS').split(',').some((s) => LLM_NAMES.includes(s.trim().toLowerCase()));
}

/** The bank providers this server would use: every explicit BANK_PROVIDER_<CODE>, and Plaid for Canada and the US when they are open. */
function chosenBankProviders(env: Env): Set<'plaid' | 'truelayer' | 'mono' | 'fena'> {
  const out = new Set<'plaid' | 'truelayer' | 'mono' | 'fena'>();
  for (const c of BANK_COUNTRIES) {
    const v = val(env, `BANK_PROVIDER_${c}`).toLowerCase();
    if (v === 'plaid' || v === 'truelayer' || v === 'mono' || v === 'fena') out.add(v);
  }
  if (northAmericaBanksOn(env)) {
    for (const c of ['CA', 'US'] as const) { const p = providerFor(c, env); if (p === 'plaid' || p === 'truelayer' || p === 'mono') out.add(p); }
  }
  return out;
}

/** Plaid is in use: its keys are set, or a country is sent to it. */
export function plaidInUse(env: Env): boolean {
  return plaidConfig(env) !== null || chosenBankProviders(env).has('plaid');
}

/**
 * Every reason a live server must not start, as setting names (empty: it may start). Not SIMULATOR=1 only (the simulator has its own
 * checks above and in simulatorPlainStoreProblem).
 */
export function liveConfigProblems(env: Env): string[] {
  if (simulatorOn(env)) return [];
  const out: string[] = [];
  // R6-8: links, re-links and pay pages sent to people are built from it, and Twilio signatures are checked against it.
  const base = val(env, 'PUBLIC_BASE_URL');
  let https = false;
  try { https = new URL(base).protocol === 'https:'; } catch { https = false; }
  if (!https) out.push('PUBLIC_BASE_URL must be an https address');
  // R6-8: a country sent to a provider whose keys are missing.
  const chosen = chosenBankProviders(env);
  // Lunch Flow's Personal API key reads the OWNER's banks: never on a live server (bank/lunchflow.ts).
  if (BANK_COUNTRIES.some((c) => val(env, `BANK_PROVIDER_${c}`).toLowerCase() === 'lunchflow')) out.push('BANK_PROVIDER_<country>=lunchflow is for the local test server only (SIMULATOR=1)');
  if (chosen.has('plaid') && !plaidConfig(env)) out.push('PLAID_CLIENT_ID and PLAID_SECRET must be set (a country uses Plaid)');
  if (chosen.has('truelayer') && !trueLayerConfig(env)) out.push('TRUELAYER_CLIENT_ID, TRUELAYER_CLIENT_SECRET and TRUELAYER_REDIRECT_URI must be set (a country uses TrueLayer)');
  if (chosen.has('mono') && !monoConfig(env)) out.push('MONO_SECRET_KEY must be set (a country uses Mono)');
  if (chosen.has('fena') && !fenaConfig(env)) out.push('FENA_TERMINAL_ID and FENA_TERMINAL_SECRET must be set (a country uses Fena)');
  // Fena reads UK banks only (its AIS Data API is Open Banking UK).
  if (BANK_COUNTRIES.some((c) => c !== 'GB' && val(env, `BANK_PROVIDER_${c}`).toLowerCase() === 'fena')) out.push('BANK_PROVIDER_<country>=fena is for the UK only (BANK_PROVIDER_GB)');
  // R6-8: anything but "production" is Plaid's sandbox, so it must be said out loud.
  if (plaidInUse(env) && !['production', 'sandbox'].includes(val(env, 'PLAID_ENV').toLowerCase())) out.push('PLAID_ENV must be production or sandbox');
  // R6-2: without the key a link says it worked and the credential is dropped, so the bank is never read again and cannot be revoked.
  const anyBank = plaidConfig(env) !== null || trueLayerConfig(env) !== null || monoConfig(env) !== null || fenaConfig(env) !== null;
  if (anyBank && !readKey(env[KEY_ENV])) out.push(`${KEY_ENV} must be 32 bytes (a bank provider is set up)`);
  // R3-5: with LLM_PROVIDERS unset, which provider reads people's words would depend on which keys happen to be set.
  const modelKeys = MODEL_KEY_SETTINGS.filter((k) => val(env, k) !== '');
  if (modelKeys.length > 1 && !llmProvidersExplicit(env)) out.push(`LLM_PROVIDERS must name the provider to use (${modelKeys.join(', ')} are all set)`);
  // A secret that is set but too short is a mistake, not a choice: the code would quietly ignore it.
  const health = val(env, 'HEALTH_SECRET');
  if (health && health.length < HEALTH_SECRET_MIN_LENGTH) out.push(`HEALTH_SECRET must be at least ${HEALTH_SECRET_MIN_LENGTH} characters`);
  const analytics = val(env, ANALYTICS_KEY_ENV);
  if (analytics && analytics.length < ANALYTICS_KEY_MIN) out.push(`${ANALYTICS_KEY_ENV} must be at least ${ANALYTICS_KEY_MIN} characters`);
  return out;
}

/** The one start-up line for liveConfigProblems, or null when there is nothing wrong. Names only, never a value. */
export function liveConfigProblem(env: Env): string | null {
  const p = liveConfigProblems(env);
  return p.length === 0 ? null : `A live server needs safe settings, so Stash did not start: ${p.join('; ')}.`;
}

/**
 * R6-17: SIMULATOR=1 lets the store keep plain values when STORE_KEY is missing. Beside a real message or model key, that would be real
 * people's words unencrypted on disk, so STORE_KEY is then required. Null when the server may start.
 */
export function simulatorPlainStoreProblem(env: Env): string | null {
  if (!simulatorOn(env) || readKey(env.STORE_KEY)) return null;
  const real = REAL_MESSAGE_SETTINGS.filter((k) => val(env, k) !== '');
  if (real.length === 0) return null;
  return `SIMULATOR=1 beside ${real.join(', ')} needs STORE_KEY (32 bytes, openssl rand -hex 32), so real messages are never kept unencrypted. The server will not start.`;
}

/** The privacy switches a live server should have on (R6-9: warned, never refused; turning them on is the owner's call). */
export const LIVE_SWITCHES = ['STOP_BANK_ENABLED', 'RECORD_RETENTION', 'PROVIDER_GUARD', 'SEAL_SIDE_FILES'] as const;

/** Start-up warnings for a live server (never a refusal). One line each, names only. Empty with SIMULATOR=1. */
export function liveConfigWarnings(env: Env): string[] {
  if (simulatorOn(env)) return [];
  const out: string[] = [];
  const off = LIVE_SWITCHES.filter((k) => env[k] !== '1');
  if (off.length > 0) out.push(`Live server with privacy switches off: ${off.join(', ')} (docs/hosting.md, demo-to-production checklist).`);
  if (val(env, 'HEALTH_SECRET') === '') out.push('HEALTH_SECRET is not set: the detailed health view, and why the service is degraded, are never shown.');
  return out;
}
