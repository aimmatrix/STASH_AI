// Where the person lives: the one question, its answer, and the things they can say about it at any time. HOME_COUNTRY_ENABLED=1
// only (features.ts homeCountryOn): with the flag unset both entries here return at once (null / false) and nothing is asked or kept.
//
// The table of places and what the bank says about the country live in bank/markets.ts. What is kept is profile.homeCountry (and
// homeCountryAt). It decides only where Stash searches (brain/findTurn.ts).
//
// CONTRACT (brain/findTurn.ts and the router import these two; their signatures are fixed):
import type { OutboundKind, UserState } from '../types';

type Env = Record<string, string | undefined>;

/**
 * The home question to add to a message that is going out NOW, or null when it should not be asked (flag off, already asked once,
 * already known). Calling it records the question as asked: it is asked once, ever. The caller adds the returned text to its message.
 */
export function homeQuestionFor(_state: UserState, _now: Date, _env: Env = process.env): string | null {
  return null;
}

export interface HomeCtx {
  now: Date;
  /** The router's say: records and sends through deps.send. */
  say: (kind: OutboundKind, text: string) => Promise<void>;
  env?: Env;
}

/**
 * The router's hook. True when the text was an answer to the home question ("yes", "no", "Canada") or a plain statement about where
 * they live ("I live in Canada", "where do you think I live?") and is fully answered here; false to route it as usual.
 */
export async function homeTurn(_state: UserState, _raw: string, _ctx: HomeCtx): Promise<boolean> {
  return false;
}
