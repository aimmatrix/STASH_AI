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
