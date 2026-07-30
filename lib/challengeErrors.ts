// lib/challengeErrors.ts
//
// Maps the error slugs the challenge RPCs raise onto i18n keys, so every surface
// shows the same sentence for the same failure and nothing ever leaks a Postgres
// message to a user.
//
// Kept separate from lib/challenges.ts (pure maths) and lib/challengeStore.ts
// (I/O) because both the screens and the store need it, and neither should have
// to import the other.

import { hasStringKey, type StringKey } from '../constants/i18n/strings';

const KEY_BY_CODE: Record<string, StringKey> = {
    free_challenge_limit: 'challenge_err_free_limit',
    challenge_full: 'challenge_err_full',
    challenge_closed: 'challenge_err_closed',
    challenge_not_found: 'challenge_err_not_found',
    validation_failed: 'challenge_err_generic',
    forbidden: 'challenge_err_generic',
    auth_required: 'challenge_err_generic',
    network_error: 'challenge_err_generic',
};

/**
 * i18n key for a server error slug. Unknown slugs fall back to the generic
 * message rather than rendering the slug — a user should never read
 * "23502" or "duplicate key value violates unique constraint".
 */
export function errorKeyFor(code: string | undefined): StringKey {
    const key = code ? KEY_BY_CODE[code] : undefined;
    if (key && hasStringKey(key)) return key;
    return 'challenge_err_generic';
}
