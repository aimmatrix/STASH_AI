// The reply limits per detail level (review fix 2: its own module with no imports, so guard.ts can read it at load time whatever
// order the modules load in; brain/replyStyle.ts re-exports it).
import type { ReplyDetail } from '../types';

/**
 * The reply limits per detail level, for a MODEL reply (guard.ts): characters, sentences (each "• " line and each line counts as one),
 * and words (whole sentences past it are cut, line breaks kept). The prompt asks for less (short: one line; normal: about 60 words;
 * detailed: about 140), so a reply that runs a little long is cut, not refused.
 */
export const REPLY_LIMITS: Readonly<Record<ReplyDetail, { chars: number; sentences: number; words: number }>> = {
  short: { chars: 300, sentences: 3, words: 40 },
  normal: { chars: 600, sentences: 6, words: 70 },
  detailed: { chars: 1000, sentences: 12, words: 150 },
};

export function replyLimits(detail: ReplyDetail | undefined): { chars: number; sentences: number; words: number } {
  return REPLY_LIMITS[detail ?? 'normal'];
}

