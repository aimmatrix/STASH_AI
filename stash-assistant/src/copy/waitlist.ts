// Waitlist holding mode (task 8.9): the two lines Stash sends before the beta opens. The owner's words, word for word; the owner may
// edit them. Keep them short and free of figures from the engine (the £12 below is an example of what a person might text, not a figure).
// The WhatsApp template `waitlist_welcome` (transport/templates.ts, docs/whatsapp-templates.md) is WAITLIST_WELCOME word for word: change
// one and the test makes you change the other (and the template must then be submitted again).

/** The one welcome every paid-waitlist buyer gets, once (scripts/waitlist-welcome.ts). */
export const WAITLIST_WELCOME =
  "Hi, it's Stash 👋 Thank you for joining the Stash Assistant waitlist. You're in. We'll keep you posted as we build and message you here "
  + "as soon as the beta is ready for you. When it's live, Stash tells you what you can safely spend this week and each day, answers quick "
  + "questions like 'can I afford this?' or 'spent £12 on lunch', warns you when a day goes over, and sends a short recap every Sunday. "
  + 'Nothing to do for now. Speak soon!';

/** The one reply anyone who texts Stash gets, once ever, buyer or not (waitlist/holding.ts). */
export const WAITLIST_HOLDING =
  "Thanks for your message! Stash isn't live yet, so I can't chat just now, sorry. We'll let you know as soon as it's up and running.";

/**
 * The note on the public sign-up page's answer in holding mode (POST /api/signup with WAITLIST_MODE=1; owner decision, 11 Nov 2026). The
 * SAME words for everyone, so the page never says whether a typed number or email has an account or is on the waitlist. It goes in the
 * answer's `beta` field, the one the beta note uses, so the sign-up page shows it with no change. `waitlistUrl` is the server's own
 * setting (WAITLIST_PAGE_URL), never anything about the person.
 */
export function waitlistSignupNote(waitlistUrl: string | null): string {
  const base = "Stash isn't open yet. If you're on the waitlist, we'll message you as soon as it opens.";
  return waitlistUrl ? `${base} Not on it yet? Join the waitlist: ${waitlistUrl}` : base;
}

/**
 * The one confirmation a number with NO account gets when it texts "delete my data" in holding mode (waitlist/holding.ts): sent once, as
 * free text (the number has just texted, so the window is open), and nothing is ever sent to it from here again. It says only what is
 * true: the messaging record is gone and this number will not be texted. (A paid-waitlist payment stays with Stripe; the last sentence
 * says where to ask about anything else.)
 */
export const WAITLIST_DELETED =
  "I've cleared your messaging history and won't message you again. For payment or waitlist records, email support@stashai.co.uk.";
