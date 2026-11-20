// The classifier's command catalogue (brain/commands.ts reads and checks the model's answer against it). Its own file with no imports,
// so prompt.ts can carry it in CLASSIFY_PROMPT without an import cycle.
export interface Command {
  /** The sentence, with {slot}s; this exact wording is what the rules read. */
  shape: string;
  /** What the classifier is told it is for (in the prompt, after the shape). */
  for: string;
  /**
   * Review fix (17 Nov 2026, finding 4). 'show': a pure "show me" (reads and says figures; opens no flow, keeps no question, makes no
   * link or token, changes nothing), so the model's pick may run directly. 'offer': it starts something (a yes/no question, a link, a
   * token), so it is only ever offered in "Did you mean…?" and runs only when the person picks it. Required: a new entry must be
   * classified (test/understandFix1.spec.ts checks every entry and runs every 'show' one to prove it changes nothing).
   */
  run: 'show' | 'offer';
  /**
   * Conversation push (17 Nov 2026): 'question' = only in the question read's prompt (prompt.ts QUESTION_PROMPT), not the classifier's:
   * those shapes answer a question exactly (a period, one goal, a measure), and the classify prompt stays the size it was.
   */
  only?: 'question';
}

/** The catalogue. Each shape is checked by a test to be understood by the rules (with the switches it needs) and to change nothing unasked. */
export const COMMANDS: readonly Command[] = [
  { shape: 'show my goals', for: 'see their savings goals', run: 'show' },
  { shape: 'show my accounts', for: 'see every account and its balance', run: 'show' },
  { shape: 'how much is in my {account}', for: 'the balance of one account or bank', run: 'show' },
  { shape: 'what do I owe on my credit card', for: 'what is owed on their card', run: 'show' },
  { shape: 'show my banks', for: 'see which banks are linked', run: 'show' },
  { shape: 'add a bank', for: 'link another bank', run: 'offer' },
  { shape: 'cancel my {goal} goal', for: 'stop or delete one of their goals', run: 'offer' },
  // Conversation push (17 Nov 2026, tester D): the shapes a question needed that had none, so the model's pick keeps the period, the
  // one goal and the measure asked (each answered by code, brain/askAnswers.ts). The period shape comes before the plain one: the first
  // shape a sentence fits is the one checked.
  { shape: 'how much have I spent on {category} {period}', for: 'spending on one kind of thing in one period', run: 'show', only: 'question' },
  { shape: 'how much have I spent on {category}', for: 'spending on one kind of thing this week', run: 'show' },
  { shape: 'where did my money go {period}', for: 'their spending by kind in a period, biggest first', run: 'show', only: 'question' },
  { shape: 'how much have I spent today', for: 'the total they spent today', run: 'show', only: 'question' },
  { shape: 'how much is left this week', for: "what is left of this week's amount", run: 'show', only: 'question' },
  { shape: 'how is my {goal} goal doing', for: 'ONE goal: saved, still to save, what a week needs', run: 'show', only: 'question' },
  { shape: 'is my {goal} goal on track', for: 'whether ONE goal is on track for its date, and what a week needs', run: 'show', only: 'question' },
  { shape: 'what bills are due before payday', for: 'the bills due between now and their next pay', run: 'show', only: 'question' },
  { shape: 'how much money have I got', for: 'what is in their accounts and what is left to spend', run: 'show', only: 'question' },
  { shape: 'what was my biggest spend {period}', for: 'their largest single payment', run: 'show' },
  { shape: 'list everything I spent {period}', for: 'every payment, day by day', run: 'show' },
  { shape: 'what were my top {count} spends {period}', for: 'their few largest payments ({count} 2 to 10, only a number they typed)', run: 'show' },
  { shape: "what's coming out this week", for: 'bills and payments due', run: 'show' },
  { shape: 'what can I spend today', for: "today's amount", run: 'show' },
  { shape: 'how am I doing this week', for: 'the week so far', run: 'show' },
  { shape: 'how did you work that out', for: 'how the week was worked out', run: 'show' },
  { shape: 'who owes me', for: 'people who owe them from splits', run: 'show' },
  { shape: 'what do you remember about me', for: 'what Stash has kept about them', run: 'show' },
  { shape: 'help', for: 'what Stash can do', run: 'show' },
];

/** The catalogue as the classifier sees it: one line each. Stable text, so the prompt's cached prefix does not change. */
export const COMMANDS_FOR_PROMPT = COMMANDS.filter((c) => !c.only).map((c) => `  "${c.shape}" (${c.for})`).join('\n');
/** Conversation push: the whole catalogue, for the question read (prompt.ts QUESTION_PROMPT). */
export const QUESTION_COMMANDS_FOR_PROMPT = COMMANDS.map((c) => `  "${c.shape}" (${c.for})`).join('\n');

/**
 * Say it how you like (20 Nov 2026, brain/actionWords.ts checkActionSay): things Stash DOES, for a text the rules could not read. The
 * classifier may answer one of these as a command; code then checks every figure and name is one the person typed, and the action
 * runs with its own read-back, yes and bank approval (a send is never set up before a bare YES; money moves only when they approve it
 * in their bank). Stable text, so the prompt's cached prefix does not change.
 */
export const ACTIONS_FOR_PROMPT = [
  '  "send {amount} to {name}" (pay someone; may end "for {label}")',
  '  "request {amount} from {name}" (ask someone to pay them; may end "for {label}")',
  '  "send money to {name}", "request money from {name}" (no amount said)',
  '  "split {amount} with {name}" (share a bill; one or more people)',
  '  "show my pay QR", "my payees"',
].join('\n');
