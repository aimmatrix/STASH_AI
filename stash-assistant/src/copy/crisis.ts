// Hardening A6 (LLM-3): the fixed replies for someone in distress. Written here, in code, and never by a model; they skip the reply
// guard because nothing in them is a figure about the person. Warm, three short sentences at most, no money figures, no menu and no
// question back. OWNER DECISION 1 (PLAN.md section 7): the wording and helplines are the build default; change them here only.
//
// Helplines, and only these (no number is guessed):
//   UK: Samaritans, free, any time, 116 123; emergency 999.
//   US and Canada: the 988 Suicide and Crisis Lifeline (call or text 988); emergency 911.
//   Anywhere else: "your local emergency number".
// Debt help is named, never given a number or a link: UK StepChange and National Debtline.

export type CrisisRegion = 'GB' | 'NA' | 'OTHER';

/** Self-harm or acute distress. */
export const CRISIS_REPLY: Record<CrisisRegion, string> = {
  GB: "I'm really sorry you're feeling like this, and I'm glad you told me. You can talk to Samaritans for free, any time, on 116 123. If you're in danger right now, call 999.",
  NA: "I'm really sorry you're feeling like this, and I'm glad you told me. You can call or text 988 for free, any time, to talk to someone. If you're in danger right now, call 911.",
  OTHER: "I'm really sorry you're feeling like this, and I'm glad you told me. Please reach out to someone you trust today. If you're in danger right now, call your local emergency number.",
};

/** Money distress with no sign of self-harm ("drowning in debt, can't cope"). */
export const DEBT_HELP_REPLY: Record<CrisisRegion, string> = {
  GB: "That sounds really hard, and you're not the only one going through it. StepChange and National Debtline give free, confidential debt advice and can help you make a plan. Search either name to reach them.",
  NA: "That sounds really hard, and you're not the only one going through it. A free, non-profit debt counselling service can help you make a plan. It's worth looking one up near you today.",
  OTHER: "That sounds really hard, and you're not the only one going through it. A free debt advice service can help you make a plan. It's worth looking one up near you today.",
};
