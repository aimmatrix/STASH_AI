// lib/sharedGoalPlan/intent.ts
//
// Is a group-chat question about the shared plan? Used ONLY to choose what
// happens when an AI reply fails the plan contract: a plan question gets the
// app's deterministic plan summary posted instead; anything else (dinner,
// banter) is simply not posted, and only the asker is told.

const PLAN_WORDS = /\b(plan|plans|planning|contribut\w*|commit\w*|on track|behind|ahead|deadline|target|finish\w*|goal date|split|each of us|per (?:week|month|person)|a (?:week|month|fortnight)|weekly|monthly|fortnightly|how much|left to save|still need|reach (?:it|the goal)|by when)\b/i;

export function isPlanQuestion(message: string): boolean {
    return PLAN_WORDS.test(message ?? '');
}
