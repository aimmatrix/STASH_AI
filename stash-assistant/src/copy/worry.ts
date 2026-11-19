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
  OFFER: 'Say "what now" and I\'ll give you a couple of simple next steps.',
  NEXT_LEAD: "Here's where I'd start.",
  stepPerDay: (perDay: string, left: string) => `Keep to about ${perDay} a day for the rest of this week (${left} left).`,
  stepLeftOnly: (left: string) => `Keep the rest of this week to the ${left} that's left.`,
  STEP_OVER: 'Keep the rest of this week to essentials; next week starts fresh on Monday.',
  stepTopKind: (kind: string, amount: string) => `${kind} is your biggest everyday spend this month (${amount}), so it's the easiest place to trim.`,
  NEXT_AGAIN_LEAD: 'One more thing worth a look.',
  stepNextKind: (kind: string, amount: string) => `${kind} is your next biggest everyday spend this month (${amount}).`,
  SEE_REST: 'Say "where did my money go this month" to see the rest.',
  ACK: 'Okay 👍',
  ACK_AFTER_WORRY: "Okay. I'm here whenever you want to go through it.",
  HELP_AGAIN: 'That\'s the list. Try "how am I doing" to start, or tell me what\'s on your mind.',
} as const;
