// Production readiness (R8-20): a developer's shell never changes what a spec sees. Feature flags (*_ENABLED) and provider keys are
// cleared ONCE, before the spec file loads; anything a spec sets itself (process.env, vi.stubEnv) is untouched. CI sets none of these.
const SHELL_ONLY = /^(?:[A-Z0-9_]+_ENABLED|[A-Z0-9_]+_API_KEY|TWILIO_AUTH_TOKEN|STRIPE_SECRET_KEY|PLAID_SECRET|MONO_SECRET_KEY|TRUELAYER_CLIENT_SECRET|BACKUP_S3_[A-Z_]+|ALERT_WEBHOOK_URL|ALERT_TEXT_TO)$/;
for (const name of Object.keys(process.env)) if (SHELL_ONLY.test(name)) delete process.env[name];

// Tests never touch the network. Code that calls out (Twilio, Gemini) takes an
// injectable fetch; anything that falls through to the global one fails loudly.
globalThis.fetch = (async () => {
  throw new Error('Network is disabled in tests: inject a fake fetch.');
}) as typeof fetch;

// The running service remembers shops that refuse page reads across finds (src/search/hostHealth.ts); each test starts with none.
import { beforeEach } from 'vitest';
import { sharedHostHealth } from '../src/search/hostHealth';
beforeEach(() => sharedHostHealth.clear());
