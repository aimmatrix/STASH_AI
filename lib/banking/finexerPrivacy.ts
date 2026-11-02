/** Callback state and signatures must never enter screen analytics. */
export function finexerScreenParams<T extends Record<string, unknown>>(pathname: string, params: T): T | Record<string, never> {
  if (pathname === '/finexer-callback' || 'fx_signature' in params || 'fx_consent' in params) return {};
  return params;
}
