// Owner request, 4 Dec 2026: "users can report issues there in the chat and get it sent to me" (brain/reportTurn.ts). Written here,
// never by a model. Short, plain, kind. No em dashes.
import { SUPPORT_EMAIL } from './about';

export const reportCopy = {
  /** "report a problem", "I found a bug", "REPORT": no details yet. */
  ASK_PROBLEM: "Sorry something's not right. Tell me what happened in one message and I'll pass it straight to the Stash team.",
  /** "I have some feedback", "feedback": no details yet. */
  ASK_FEEDBACK: "Go ahead. Tell me in one message and I'll pass it straight to the Stash team.",
  /** A vague complaint ("it's not working", "I keep getting an error"): asked before anything is sent. */
  OFFER: "Sorry about that. Want me to send this to the Stash team? Reply YES, or tell me a bit more about what happened and I'll send that.",
  /** A photo with no words while Stash waits for the report. */
  NEED_WORDS: "I can only pass on words for now. Tell me what happened in a message and I'll send it to the team.",
  /** "never mind" while Stash waits for the report. */
  DROPPED: 'No problem. If anything goes wrong, text REPORT and tell me what happened.',
  /** The report reached the owner. */
  SENT: "Thanks for telling me. I've sent that to the Stash team so they can look into it.",
  /** It could not be sent just now (no owner number set up, the text failed, or too many reports this hour). */
  NOT_SENT: `Thanks for telling me. I couldn't pass it on just now, so please email ${SUPPORT_EMAIL} and the team will look into it.`,
  /** Over the person's own daily limit. */
  TOO_MANY: `Thanks. You've sent a few reports today, so for anything else please email ${SUPPORT_EMAIL} and the team will pick it up.`,

  /** The text the owner gets. `who` is the person's name and number, `words` their report (links broken so they can't be tapped). */
  owner: (kind: 'problem' | 'feedback', who: string, channel: string, words: string) =>
    `Stash ${kind === 'feedback' ? 'feedback' : 'problem report'}\nFrom: ${who} (${channel})\n\n"${words}"`,
} as const;
