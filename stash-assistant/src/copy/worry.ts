// Live findings L1 (19 Nov 2026): the words for a money worry, a vague "what now" and an acknowledgement (brain/worryTurn.ts).
// Short, kind, plain. Never "no stress" or "don't worry" (it minimises), never "you should have" (it lectures), no em dashes.

export const WORRY_LEADS = [
  "That sounds really stressful, and I'm glad you said something.",
  "That's a hard spot to be in, and you're not on your own with it.",
] as const;

export const worryCopy = {
  LEAD_STRESS: WORRY_LEADS[0],
  LEAD_BROKE: WORRY_LEADS[1],
  leftWeek: (left: string, perDay: string) => `You've still got ${left} left this week, about ${perDay} a day.`,
  leftWeekOnly: (left: string) => `You've still got ${left} left this week.`,
  billCovered: (label: string, amount: string, when: string) => `Your bills are already set aside, so ${label} (${amount}) ${when} is covered.`,
  BILLS_ASIDE: 'Your bills are already set aside, and next week starts fresh on Monday.',
  OFFER: 'Want a couple of simple next steps?',
  NEXT_LEAD: "Here's where I'd start.",
  stepPerDay: (perDay: string, left: string) => `Keep to about ${perDay} a day for the rest of this week (${left} left).`,
  stepLeftOnly: (left: string) => `Keep the rest of this week to the ${left} that's left.`,
  STEP_OVER: 'Keep the rest of this week to essentials; next week starts fresh on Monday.',
  stepTopKind: (kind: string, amount: string) => `${kind} is your biggest everyday spend this month (${amount}), so it's the easiest place to trim.`,
  NEXT_AGAIN_LEAD: 'One more thing worth a look.',
  // Intent push (20 Nov 2026): "how do I make my finances better".
  IMPROVE_LEAD: "Here's what I'd do:",
  stepTrim: (kind: string, amount: string, quarter: string) => `${kind} is your biggest everyday spend this month (${amount}). Trimming it by a quarter frees up about ${quarter}.`,
  stepGoalOn: (name: string, weekly: string) => `You're putting ${weekly} a week towards ${name}, so keep that going.`,
  stepGoalsOn: (n: number, weekly: string) => `You're putting ${weekly} a week towards your ${n} goals, so keep that going.`,
  STEP_CHECK_SUBS: 'Check what you pay for every month: ask "what are my subscriptions" and drop any you don\'t use.',
  STEP_START_GOAL: 'Pick one thing to save for, like a trip or a new phone, and I\'ll work out a weekly amount that fits.',
  SEE_MONTH_OFFER: 'Want to see where your money went this month?',
  stepNextKind: (kind: string, amount: string) => `${kind} is your next biggest everyday spend this month (${amount}).`,
  SEE_REST: 'Say "where did my money go this month" to see the rest.',
  ACK: 'Okay 👍',
  ACK_AFTER_WORRY: "Okay. I'm here whenever you want to go through it.",
  HELP_AGAIN: 'That\'s the list. Try "how am I doing" to start, or tell me what\'s on your mind.',
} as const;

/**
 * Terra round 2 (R2): a feeling, an apology or small talk with nothing asked ("dont judge me", "sorry, long day", "ugh", "thanks for
 * listening"): one short kind line and nothing else, never figures.
 */
export const smallTalkCopy = {
  NO_JUDGING: "No judging here, ever. I'm just here to help with the numbers.",
  SORRY: 'No need to be sorry at all.',
  SORRY_DAY: "No need to be sorry. Sounds like a long day, so go easy on yourself. I'm here whenever you need me.",
  ROUGH: "Sorry it's been a rough one. I'm here whenever you need me.",
  TIRED: "Sounds like you need a rest. I'm here whenever you need me.",
  THANKS: "Any time. I'm here whenever you need me.",
  // Terra round 3 (S1).
  NIGHT: 'Night 😊 Sleep well.',
  ACK: 'Okay 👍',
  JUST_MOANING: "Moan away, that's allowed. I'm here whenever you need me.",
  NOT_MUCH: "I know, it's not loads. It's what's left once your bills are set aside, so those are covered, and whatever you don't spend stays yours.",
} as const;
