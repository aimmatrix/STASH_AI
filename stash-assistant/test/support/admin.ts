// Test helper: the simulator and admin routes are off unless SIMULATOR=1 and need ADMIN_SECRET (server/adminAuth.ts).
// Tests that exercise those routes pass ADMIN_ENV in the env they give buildServer / registerLinkRoutes and wrap
// the app with asAdmin(), which adds the secret header to every inject() call. Nothing else about the requests changes.
import type { FastifyInstance } from 'fastify';

export const ADMIN_SECRET = 'test-admin-secret-0123456789';
export const ADMIN_ENV = { SIMULATOR: '1', ADMIN_SECRET };
export const ADMIN_HEADERS = { 'x-admin-secret': ADMIN_SECRET };

export function asAdmin<T extends FastifyInstance>(app: T): T {
  const inject = app.inject.bind(app) as (opts: unknown, ...rest: unknown[]) => unknown;
  (app as { inject: unknown }).inject = (opts: unknown, ...rest: unknown[]) =>
    typeof opts === 'object' && opts !== null && !Array.isArray(opts)
      ? inject({ ...(opts as object), headers: { ...ADMIN_HEADERS, ...((opts as { headers?: object }).headers ?? {}) } }, ...rest)
      : inject(opts, ...rest);
  return app;
}
