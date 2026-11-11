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
