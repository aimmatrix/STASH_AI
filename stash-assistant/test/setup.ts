// Tests never touch the network. Code that calls out (Twilio, Gemini) takes an
// injectable fetch; anything that falls through to the global one fails loudly.
globalThis.fetch = (async () => {
  throw new Error('Network is disabled in tests: inject a fake fetch.');
}) as typeof fetch;
