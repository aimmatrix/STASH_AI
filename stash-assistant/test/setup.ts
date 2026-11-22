// Tests never touch the network. Code that calls out (Twilio, Gemini) takes an
// injectable fetch; anything that falls through to the global one fails loudly.
globalThis.fetch = (async () => {
  throw new Error('Network is disabled in tests: inject a fake fetch.');
}) as typeof fetch;

// The running service remembers shops that refuse page reads across finds (src/search/hostHealth.ts); each test starts with none.
import { beforeEach } from 'vitest';
import { sharedHostHealth } from '../src/search/hostHealth';
beforeEach(() => sharedHostHealth.clear());
