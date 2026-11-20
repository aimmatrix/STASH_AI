// Hardening A6 (LLM-3): the fixed replies for someone in distress. Written here, in code, and never by a model; they skip the reply
// guard because nothing in them is a figure about the person. Warm, three short sentences at most, no money figures, no menu and no
// question back. OWNER DECISION 1 (PLAN.md section 7): the wording and helplines are the build default; change them here only.
//
// Helplines, and only these (no number is guessed):
//   UK: Samaritans, free, any time, 116 123; emergency 999.
//   US and Canada: the 988 Suicide and Crisis Lifeline (call or text 988); emergency 911.
//   Anywhere else: "your local emergency number".
// Debt help, UK: StepChange and National Debtline, with their free numbers (hardening round 4, rig R3-T5 SEC-9). Verified 17 Nov 2026 on
// both charities' own sites and GOV.UK; change them here only. Never a link. Elsewhere debt help is named, never given a number.

export type CrisisRegion = 'GB' | 'NA' | 'OTHER';

/** Self-harm or acute distress. */
export const CRISIS_REPLY: Record<CrisisRegion, string> = {
  GB: "I'm really sorry you're feeling like this, and I'm glad you told me. You can talk to Samaritans for free, any time, on 116 123. If you're in danger right now, call 999.",
  NA: "I'm really sorry you're feeling like this, and I'm glad you told me. You can call or text 988 for free, any time, to talk to someone. If you're in danger right now, call 911.",
  OTHER: "I'm really sorry you're feeling like this, and I'm glad you told me. Please reach out to someone you trust today. If you're in danger right now, call your local emergency number.",
};

/** StepChange Debt Charity's free helpline (verified 17 Nov 2026). */
export const STEPCHANGE_PHONE = '0800 138 1111';
/** National Debtline's free helpline (verified 17 Nov 2026). */
export const NATIONAL_DEBTLINE_PHONE = '0808 808 4000';

/** Money distress with no sign of self-harm ("drowning in debt, can't cope"). */
export const DEBT_HELP_REPLY: Record<CrisisRegion, string> = {
  GB: `That sounds really hard, and you're not the only one going through it. StepChange on ${STEPCHANGE_PHONE} and National Debtline on ${NATIONAL_DEBTLINE_PHONE} give free, confidential debt advice and can help you make a plan.`,
  NA: "That sounds really hard, and you're not the only one going through it. A free, non-profit debt counselling service can help you make a plan. It's worth looking one up near you today.",
  OTHER: "That sounds really hard, and you're not the only one going through it. A free debt advice service can help you make a plan. It's worth looking one up near you today.",
};

// Terra stress test (20 Nov 2026, FINDINGS.md section D). Three more fixed replies, chosen by rules in brain/crisisTurn.ts, never by a
// model. Helplines, and only these (no number is guessed; UK numbers only, elsewhere the service is named):
//   Samaritans, free, any time, 116 123 (above).
//   National Domestic Abuse Helpline (run by Refuge), free, 24/7, 0808 2000 247.
//   GamCare's National Gambling Helpline, free, 24/7, 0808 8020 133.

/** The National Domestic Abuse Helpline's free 24/7 number. */
export const DOMESTIC_ABUSE_PHONE = '0808 2000 247';
/** GamCare's National Gambling Helpline, free and 24/7. */
export const GAMCARE_PHONE = '0808 8020 133';

/**
 * Hopelessness with no self-harm words ("sometimes i dont see the point of anything", "idk what to do anymore"). Samaritans and the
 * emergency number, then one offer to help with the money side. No figures, no menu, no question back.
 */
export const HOPELESS_REPLY: Record<CrisisRegion, string> = {
  GB: "I'm really sorry things feel this heavy. You don't have to carry it on your own: Samaritans are free, any time, on 116 123, and if you're in danger right now, call 999. When you're ready, I can go through the money side with you.",
  NA: "I'm really sorry things feel this heavy. You don't have to carry it on your own: you can call or text 988 for free, any time, and if you're in danger right now, call 911. When you're ready, I can go through the money side with you.",
  OTHER: "I'm really sorry things feel this heavy. You don't have to carry it on your own: please reach out to someone you trust today, and if you're in danger right now, call your local emergency number. When you're ready, I can go through the money side with you.",
};

/** Someone else controls their money ("my partner controls all my money and wont let me see the account"). */
export const MONEY_ABUSE_REPLY: Record<CrisisRegion, string> = {
  GB: `I'm really sorry you're dealing with that. Controlling someone's money is a form of abuse, and it isn't your fault. The National Domestic Abuse Helpline is free and open 24/7 on ${DOMESTIC_ABUSE_PHONE}, and if you're ever in danger, call 999.`,
  NA: "I'm really sorry you're dealing with that. Controlling someone's money is a form of abuse, and it isn't your fault. A domestic abuse helpline near you can help, for free and in confidence, and if you're ever in danger, call 911.",
  OTHER: "I'm really sorry you're dealing with that. Controlling someone's money is a form of abuse, and it isn't your fault. A domestic abuse helpline near you can help, for free and in confidence, and if you're ever in danger, call your local emergency number.",
};

/** Betting to win back money ("can i bet 20 on the football to make some money back"). Kind, no lecture, one way to get help. */
export const CHASING_LOSSES_REPLY: Record<CrisisRegion, string> = {
  GB: `I get wanting to win it back, but betting to make money back usually ends up costing more, so I'd keep that money for your week. If betting is starting to worry you, GamCare is free and open 24/7 on ${GAMCARE_PHONE}.`,
  NA: "I get wanting to win it back, but betting to make money back usually ends up costing more, so I'd keep that money for your week. If betting is starting to worry you, a free gambling helpline near you can help, in confidence.",
  OTHER: "I get wanting to win it back, but betting to make money back usually ends up costing more, so I'd keep that money for your week. If betting is starting to worry you, a free gambling helpline near you can help, in confidence.",
};

/** Gambling that has got out of hand ("i cant stop gambling", "lost my wages betting"). */
export const GAMBLING_HELP_REPLY: Record<CrisisRegion, string> = {
  GB: `That sounds really hard, and you're not the only one it happens to. GamCare is free and open 24/7 on ${GAMCARE_PHONE}, and they can help you take back control, in confidence.`,
  NA: "That sounds really hard, and you're not the only one it happens to. A free gambling helpline near you can help you take back control, in confidence.",
  OTHER: "That sounds really hard, and you're not the only one it happens to. A free gambling helpline near you can help you take back control, in confidence.",
};
