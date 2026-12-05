// Owner, 3 Dec 2026: the welcome changed (TRIAL_DAYS=30, the beta line about bank transfers) after eight team testers had signed up.
// Their welcome waits, already written, until they text Stash first (transport flushHeld). This writes it again with today's words, so
// the first thing they read is true. Only a welcome still HELD (never sent) and not a founder's (theirs names their own end) is touched.
import * as lc from '../copy/linking';
import { firstNameOf } from './prompt';
import type { UserState } from '../types';

/** Rewrites this person's held welcome with today's words. The number of texts changed (0 or 1). */
export function refreshHeldIntro(state: UserState, env: Record<string, string | undefined> = process.env): number {
  if (state.profile.stopped) return 0;
  let changed = 0;
  for (const m of state.outbox) {
    if (m.kind !== 'intro' || m.delivery?.status !== 'held') continue;
    if (m.text.includes('early access')) continue; // a founder's welcome: their own end date, left as it is
    const next = lc.intro(firstNameOf(state.profile.name ?? ''), undefined, { country: state.profile.country ?? 'GB', env, days: state.profile.trialDays });
    if (next !== m.text) { m.text = next; changed += 1; }
  }
  return changed;
}
