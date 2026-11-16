// Owner decision, 16 Nov 2026 (owner question 6): a UK payment whose words say it went to the person's own account ("MONZO TOPUP",
// "OWN ACCOUNT", "TO SELF") is ASKED about by default ("Was the £40 to MONZO TOPUP OWN ACCOUNT your own account, or spending?"), never
// assumed. A person who wants it automatic says so; the choice is kept as one rule (OWN_WORDS_AUTO_KEY) that engine/moves.ts reads.
//   "stop asking about own account transfers" / "make own account transfers automatic" -> on
//   "ask me about own account transfers" -> off
// The WHOLE message only. FAIL-SAFE: off by default; a miss keeps asking (money stays counted until answered).
import type { AnswerRule, UserState } from '../types';
import { normaliseText } from './rules';

/** The rule that says "treat own-account wording as my own money without asking". Its key matches no real payee. */
export const OWN_WORDS_AUTO_KEY = '__own_account_words__';

const ON = /^(?:please )?(?:stop asking (?:me )?about|don'?t ask (?:me )?about|make|always count|always treat)(?: my)? own(?:[- ]account)? (?:transfers?|moves?|payments?)(?: (?:automatic|as mine|as my own(?: money)?))?(?: please)?$/;
const OFF = /^(?:please )?(?:ask me about|start asking (?:me )?about|always ask (?:me )?about)(?: my)? own(?:[- ]account)? (?:transfers?|moves?|payments?)(?: please)?$/;

export const ownWordsAuto = (rules: readonly AnswerRule[] | undefined): boolean => (rules ?? []).some((r) => r.key === OWN_WORDS_AUTO_KEY);

/** The reply, or null when the text is not one of these commands. Changes state.rules. */
export function ownWordsTurn(state: UserState, raw: string): string | null {
  const t = normaliseText(raw).replace(/[.!?]+$/, '').trim();
  if (ON.test(t)) {
    if (!ownWordsAuto(state.rules)) state.rules = [...(state.rules ?? []), { key: OWN_WORDS_AUTO_KEY, meaning: 'own_account', direction: 'out' }];
    return 'Done. A transfer your bank marks as going to your own account (like "OWN ACCOUNT" or a Monzo top-up) won\'t count as spending, and I won\'t ask. Say "ask me about own account transfers" to change it back.';
  }
  if (OFF.test(t)) {
    state.rules = (state.rules ?? []).filter((r) => r.key !== OWN_WORDS_AUTO_KEY);
    return 'OK, I\'ll ask you about each transfer your bank marks as going to your own account.';
  }
  return null;
}

/** The line added after "My own account" to such a question: how to make it automatic. */
export const OWN_WORDS_TIP = 'Say "stop asking about own account transfers" and I\'ll count these as yours automatically.';
