// The classifier's command catalogue (brain/commands.ts reads and checks the model's answer against it). Its own file with no imports,
// so prompt.ts can carry it in CLASSIFY_PROMPT without an import cycle.
export interface Command {
  /** The sentence, with {slot}s; this exact wording is what the rules read. */
  shape: string;
  /** What the classifier is told it is for (in the prompt, after the shape). */
  for: string;
}

/** The catalogue. Each shape is checked by a test to be understood by the rules (with the switches it needs) and to change nothing unasked. */
export const COMMANDS: readonly Command[] = [
  { shape: 'show my goals', for: 'see their savings goals' },
  { shape: 'show my accounts', for: 'see every account and its balance' },
  { shape: 'how much is in my {account}', for: 'the balance of one account or bank' },
  { shape: 'what do I owe on my credit card', for: 'what is owed on their card' },
  { shape: 'show my banks', for: 'see which banks are linked' },
  { shape: 'add a bank', for: 'link another bank' },
  { shape: 'cancel my {goal} goal', for: 'stop or delete one of their goals' },
  { shape: 'how much have I spent on {category}', for: 'spending on one kind of thing this week' },
  { shape: 'what was my biggest spend {period}', for: 'their largest single payment' },
  { shape: 'list everything I spent {period}', for: 'every payment, day by day' },
  { shape: "what's coming out this week", for: 'bills and payments due' },
  { shape: 'what can I spend today', for: "today's amount" },
  { shape: 'how am I doing this week', for: 'the week so far' },
  { shape: 'how did you work that out', for: 'how the week was worked out' },
  { shape: 'who owes me', for: 'people who owe them from splits' },
  { shape: 'what do you remember about me', for: 'what Stash has kept about them' },
  { shape: 'help', for: 'what Stash can do' },
];

/** The catalogue as the classifier sees it: one line each. Stable text, so the prompt's cached prefix does not change. */
export const COMMANDS_FOR_PROMPT = COMMANDS.map((c) => `  "${c.shape}" (${c.for})`).join('\n');
