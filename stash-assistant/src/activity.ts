// What people do with Stash (owner request, 4 Dec 2026: "a tracking system so we can see what users are doing on Stash assistant").
//
// Two halves, both read-only for the person:
//  1. Each text a person sends ends with ONE `turn` event (src/analytics.ts track): the feature it was about, whether Stash understood
//     it, whether a model was used, and what it made (a payment link, a request). A word for each: never the text, an amount or a name.
//     The feature is read from what the turn DID first (a payment or request it made, the flow it was in), then from the text's words.
//  2. The activity page (server/activityRoutes.ts, ACTIVITY_SECRET only) puts those events beside what each person's own record already
//     holds (payments and whether the bank sent them, requests and who paid, goals, bank linked). Outcomes are read from the records, so
//     a payment the bank sends hours later shows without any extra event.
//
// FAIL-SAFE: nothing here can change a reply. `turnFacts` is pure; the router calls `track` (which never throws) after the turn is saved.
import type { AnalyticsEvent, FlowState, UserState } from './types';

/** What a text was about. One plain word each (analytics.ts cleanProps keeps only plain words). */
export const FEATURES = [
  'send_money', 'get_paid', 'balance', 'afford', 'safe_to_spend', 'spending', 'bills_subs', 'goal', 'log_spend',
  'notifications', 'bank', 'help', 'account', 'answer', 'chat', 'other',
] as const;
export type Feature = typeof FEATURES[number];

/** How the person would put each feature (the page's labels). The first three are the launch features. */
export const FEATURE_LABEL: Record<Feature, string> = {
  send_money: 'Send money', get_paid: 'Get paid (requests, splits, group links)', balance: 'Balance', afford: 'Can I afford',
  safe_to_spend: 'Safe to spend / my week', spending: 'What did I spend', bills_subs: 'Bills and subscriptions', goal: 'Goals',
  log_spend: 'Logging a spend', notifications: 'Notification settings', bank: 'Linking a bank', help: 'Help', account: 'Stop, pause, billing',
  answer: 'Answering a question', chat: 'Hello, thanks, chat', other: 'Something else',
};

/** How the turn ended for the person. */
export type TurnOutcome = 'answered' | 'not_understood' | 'did_you_mean' | 'model_trouble' | 'failed' | 'silent';

/** What a turn made, read from the record before and after it. */
export type Made = 'payment' | 'booking' | 'request' | 'group' | 'split' | 'goal' | 'none';

// ---- the text's words ---------------------------------------------------------------------------------------------------------------

const norm = (s: string): string => s.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();

/** Checked in this order: the first that fits wins. Questions about past payments come before "send" (they are "know where you stand"). */
const WORDS: [Feature, RegExp][] = [
  ['account', /^(?:stop|start|delete(?: my data| my account)?|unsubscribe|pause|resume|billing|cancel (?:my )?(?:subscription|plan|stash))[.!]?$/],
  ['help', /^(?:help|menu|options|commands|\?)[.!?]?$|\bwhat can you do\b|\bhow (?:does this|do you) work\b/],
  ['notifications', /\bnotifications?\b|\btext me (?:when|every|each|if)\b|\b(?:stop|don'?t) (?:texting|messaging|text|message) me\b|\bquiet hours\b/],
  ['bank', /\b(?:link|connect|add|remove|disconnect|unlink|reconnect)\b.{0,20}\b(?:bank|account|card|monzo|barclays|lloyds|hsbc|natwest|santander|starling|revolut|halifax|nationwide)\b|\bbank link\b/],
  ['spending', /\b(?:did i (?:pay|send)|have i (?:paid|sent)|when did i (?:last )?(?:pay|send)|how much (?:have i|did i) (?:sent|send|paid|pay)|has \w+ (?:sent|paid) me|sent me)\b/],
  ['bills_subs', /\bsubscriptions?\b|\bbills?\b|\bdirect debits?\b|\bstanding orders?\b|\breminders? (?:on|off)\b|\brecurring\b/],
  ['get_paid', /\b(?:request|split|splitting|owes? me|who(?:'s| has)? paid|who (?:hasn'?t|has not|still)\b|each for|group link|chip in|collect|payment link|get paid|pay me back)\b/],
  ['send_money', /\b(?:send|transfer|pay)\b|\bsame again\b|\bpayees?\b|\b(?:did|has) (?:it|that|the payment|my payment) (?:go|gone) through\b|\bsort code\b/],
  ['afford', /\bafford\b|\bshould i (?:buy|get)\b/],
  ['balance', /\bbalance\b|\bhow much (?:money )?(?:do i have|have i got|is in|is left in|in my)\b|\bwhat(?:'s| is) in my (?:account|bank)\b|\bmy savings\b/],
  ['safe_to_spend', /\bwhat can i spend\b|\bsafe to spend\b|\bspend today\b|\bleft (?:this week|today|for the week|to spend)\b|\bgoing out\b|\bmy week\b|\bweek so far\b|\bweek recap\b|\bbudget\b/],
  ['goal', /\bgoals?\b|\bsave (?:up )?(?:for|£|\d)|\bsaving (?:for|up)\b/],
  ['log_spend', /^(?:i )?(?:spent|bought|paid)\b.*\d|\d.*\b(?:on|at)\b \w+$/],
  ['spending', /\bhabits?\b|\bnoticed\b|\bpatterns?\b|\bspen[dt]\b|\bspending\b|\bwhat did i (?:buy|spend)\b|\bwhere(?:'s| is| has| did) (?:my|all my) money\b|\brecap\b|\bthis month\b/],
];
const SHORT_ANSWER = /^(?:yes|no|yep|yeah|yh|yup|nope|nah|y|n|sure|ok|okay|go ahead|do it|send it|cancel|skip|never ?mind|nvm|\d{1,2}|[a-c])[.!]?$/;
const CHAT = /^(?:hi|hey|hello|hiya|yo|sup|thanks|thank you|thx|ty|cheers|ok|okay|cool|nice|great|lol|haha+|good (?:morning|afternoon|evening|night)|gm|gn|how are you)\b/;

/** The feature a text's words point at, or null when they point at none. `answering`: a flow or question of Stash's was open. */
export function featureFromWords(text: string, answering: boolean): Feature | null {
  const t = norm(text);
  if (!t) return null;
  if (answering && SHORT_ANSWER.test(t)) return 'answer';
  for (const [feature, re] of WORDS) if (re.test(t)) return feature;
  if (SHORT_ANSWER.test(t)) return answering ? 'answer' : 'chat';
  if (CHAT.test(t) && t.split(' ').length <= 5) return 'chat';
  return null;
}

// ---- what the turn did --------------------------------------------------------------------------------------------------------------

const FLOW_FEATURE: Partial<Record<FlowState['type'], Feature>> = {
  send_money: 'send_money', payee: 'send_money', same_payment: 'send_money',
  split: 'get_paid', owe: 'get_paid',
  goal: 'goal',
  receipt_log: 'log_spend', screenshot: 'log_spend', basket: 'log_spend',
  plan_build: 'safe_to_spend', plan_offer: 'safe_to_spend', plan_suggest: 'safe_to_spend', leftover: 'safe_to_spend', shortfall: 'safe_to_spend',
};

const ids = (list: readonly { id: string }[] | undefined): Set<string> => new Set((list ?? []).map((x) => x.id));
const added = <T extends { id: string }>(before: readonly T[] | undefined, after: readonly T[] | undefined): T[] => {
  const had = ids(before);
  return (after ?? []).filter((x) => !had.has(x.id));
};

/** What this turn made, the strongest first (a payment beats a request in the same text). */
export function madeThisTurn(before: UserState, after: UserState): Made {
  if (added(before.sends, after.sends).length) return 'payment';
  if (added(before.scheduledSends, after.scheduledSends).length) return 'booking';
  const reqs = added(before.requests, after.requests);
  if (reqs.some((r) => r.group)) return 'group';
  if (reqs.length) return 'request';
  if (added(before.splits, after.splits).length) return 'split';
  if (added(before.goals, after.goals).length) return 'goal';
  return 'none';
}

const MADE_FEATURE: Record<Made, Feature | null> = {
  payment: 'send_money', booking: 'send_money', request: 'get_paid', group: 'get_paid', split: 'get_paid', goal: 'goal', none: null,
};

/** How the turn ended, from what Stash sent (its own fixed lines: copy/replies.ts notSure, didYouMean, MODEL_TROUBLE; copy/interrupt.ts). */
export function outcomeOf(sentTexts: readonly string[], failed: boolean): TurnOutcome {
  if (failed) return 'failed';
  if (sentTexts.length === 0) return 'silent';
  if (sentTexts.some((t) => t.startsWith("I'm having trouble with that right now"))) return 'model_trouble';
  if (sentTexts.some((t) => t.startsWith("I'm not sure what you mean") || t.startsWith("I didn't catch that"))) return 'not_understood';
  if (sentTexts.some((t) => t.startsWith('Did you mean one of these?'))) return 'did_you_mean';
  return 'answered';
}

export interface TurnFacts { feature: Feature; outcome: TurnOutcome; model: boolean; made: Made }

/**
 * One turn as the `turn` event keeps it. `before`: the record when the turn began; `after`: when it ended; `text`: the person's text
 * (read here only, never kept); `sentTexts`: what Stash sent this turn.
 */
export function turnFacts(i: { before: UserState; after: UserState; text: string; sentTexts: readonly string[]; failed: boolean }): TurnFacts {
  const { before, after } = i;
  const made = i.failed ? 'none' : madeThisTurn(before, after);
  const answering = !!before.flow || !!before.onboarding || (before.questions ?? []).some((q) => q.status === 'asked');
  // A text inside an open flow ("yes" to a payment's read-back, "Jay" to "Who to?") is that flow's feature, unless its words name another.
  const inFlow = before.flow ? FLOW_FEATURE[before.flow.type] : undefined;
  const words = featureFromWords(i.text, false);
  const flowOwns = inFlow && (words === null || words === 'chat' || SHORT_ANSWER.test(norm(i.text)));
  const startedFlow = after.flow ? FLOW_FEATURE[after.flow.type] : undefined;
  const feature = MADE_FEATURE[made] ?? (flowOwns ? inFlow : undefined) ?? featureFromWords(i.text, answering) ?? startedFlow ?? (answering ? 'answer' : 'other');
  const model = JSON.stringify(before.modelUse ?? null) !== JSON.stringify(after.modelUse ?? null);
  return { feature, outcome: outcomeOf(i.sentTexts, i.failed), model, made };
}

// ---- the page's numbers -------------------------------------------------------------------------------------------------------------

const DAY_MS = 86_400_000;

export interface PersonRow {
  /** First name only. */
  name: string;
  channel: string;
  joinedAt: string;
  lastText?: string;
  bankLinked: boolean;
  stopped: boolean;
  texts7: number;
  textsAll: number;
  /** The features they used in the last 30 days, most used first. */
  features: { feature: Feature; n: number }[];
  notUnderstood30: number;
  payments: { made: number; sent: number; notSent: number; booked: number };
  requests: { made: number; paid: number };
  groups: { made: number; payers: number };
  goals: number;
}

export interface ActivityReport {
  asOf: string;
  people: { total: number; today: number; week: number; month: number };
  texts: { today: number; week: number; month: number };
  /** Of the last 7 days' texts: not understood, a "did you mean" menu, model trouble, a failed turn. */
  missed: { notUnderstood: number; didYouMean: number; modelTrouble: number; failed: number; of: number };
  /** Last 30 days, most used first: texts and different people. */
  features: { feature: Feature; texts: number; people: number; missed: number }[];
  /** The last 14 days, oldest first: texts and people (UTC days). */
  days: { day: string; texts: number; people: number }[];
  /** What the records hold now, everyone together. */
  totals: { payments: number; paymentsSent: number; requests: number; requestsPaid: number; groups: number; groupPayers: number; goals: number; banksLinked: number };
  rows: PersonRow[];
  /** The tracking began then (the first turn event), or null when there is none yet. */
  since: string | null;
}

const firstName = (name: string | undefined): string => (name ?? '').trim().split(/\s+/)[0] || 'No name';

/**
 * The page's report. `events`: every stored event; `users`: every record; `keyOf`: a record's analytics pseudonym (the store's own key),
 * so a person's turn events can be put beside their record. Pure.
 */
export function buildActivity(events: readonly AnalyticsEvent[], users: readonly UserState[], keyOf: (userId: string) => string, now: Date): ActivityReport {
  const t = now.getTime();
  const turns = events.filter((e) => e.name === 'turn' && Number.isFinite(Date.parse(e.at)));
  const within = (iso: string, days: number) => t - Date.parse(iso) < days * DAY_MS && Date.parse(iso) <= t;
  const todayKey = now.toISOString().slice(0, 10);

  const people = (list: readonly AnalyticsEvent[]) => new Set(list.map((e) => e.user)).size;
  const t1 = turns.filter((e) => e.at.slice(0, 10) === todayKey);
  const t7 = turns.filter((e) => within(e.at, 7));
  const t30 = turns.filter((e) => within(e.at, 30));

  const missedOf = (list: readonly AnalyticsEvent[], o: TurnOutcome) => list.filter((e) => e.props.outcome === o).length;
  const isMiss = (e: AnalyticsEvent) => e.props.outcome === 'not_understood' || e.props.outcome === 'did_you_mean' || e.props.outcome === 'failed' || e.props.outcome === 'model_trouble';

  const byFeature = new Map<Feature, { texts: number; users: Set<string>; missed: number }>();
  for (const e of t30) {
    const f = (FEATURES as readonly string[]).includes(String(e.props.feature)) ? (e.props.feature as Feature) : 'other';
    const row = byFeature.get(f) ?? { texts: 0, users: new Set<string>(), missed: 0 };
    row.texts += 1;
    row.users.add(e.user);
    if (isMiss(e)) row.missed += 1;
    byFeature.set(f, row);
  }

  const days: ActivityReport['days'] = [];
  for (let i = 13; i >= 0; i -= 1) {
    const day = new Date(t - i * DAY_MS).toISOString().slice(0, 10);
    const list = turns.filter((e) => e.at.slice(0, 10) === day);
    days.push({ day, texts: list.length, people: people(list) });
  }

  const turnsBy = new Map<string, AnalyticsEvent[]>();
  for (const e of turns) turnsBy.set(e.user, [...(turnsBy.get(e.user) ?? []), e]);

  const rows: PersonRow[] = users.map((u) => {
    const mine = turnsBy.get(keyOf(u.profile.userId)) ?? [];
    const mine30 = mine.filter((e) => within(e.at, 30));
    const counts = new Map<Feature, number>();
    for (const e of mine30) counts.set(e.props.feature as Feature, (counts.get(e.props.feature as Feature) ?? 0) + 1);
    const sends = u.sends ?? [];
    const reqs = (u.requests ?? []).filter((r) => !r.group);
    const groups = (u.requests ?? []).filter((r) => r.group);
    const inbox = u.inbox ?? [];
    return {
      name: firstName(u.profile.name),
      channel: u.flags?.channel ?? 'whatsapp',
      joinedAt: u.profile.joinedAt,
      ...(inbox.length ? { lastText: inbox[inbox.length - 1].at } : {}),
      bankLinked: !!u.bank,
      stopped: !!u.profile.stopped,
      texts7: mine.filter((e) => within(e.at, 7)).length,
      textsAll: inbox.length + (u.threadTrimmed?.inbox ?? 0),
      features: [...counts].map(([feature, n]) => ({ feature, n })).sort((a, b) => b.n - a.n),
      notUnderstood30: mine30.filter(isMiss).length,
      payments: {
        made: sends.length,
        sent: sends.filter((s) => s.status === 'sent' || s.status === 'initiated').length,
        notSent: sends.filter((s) => s.status === 'not_sent').length,
        booked: (u.scheduledSends ?? []).filter((s) => s.status !== 'cancelled').length,
      },
      requests: { made: reqs.length, paid: reqs.filter((r) => r.status === 'paid' || r.status === 'claimed').length },
      groups: { made: groups.length, payers: groups.reduce((n, g) => n + (g.payers?.length ?? 0), 0) },
      goals: (u.goals ?? []).filter((g) => g.status === 'active' || g.status === 'paused').length,
    };
  }).sort((a, b) => (b.lastText ?? '').localeCompare(a.lastText ?? ''));

  const sum = (f: (r: PersonRow) => number) => rows.reduce((n, r) => n + f(r), 0);
  return {
    asOf: now.toISOString(),
    people: { total: users.length, today: people(t1), week: people(t7), month: people(t30) },
    texts: { today: t1.length, week: t7.length, month: t30.length },
    missed: { notUnderstood: missedOf(t7, 'not_understood'), didYouMean: missedOf(t7, 'did_you_mean'), modelTrouble: missedOf(t7, 'model_trouble'), failed: missedOf(t7, 'failed'), of: t7.length },
    features: [...byFeature].map(([feature, r]) => ({ feature, texts: r.texts, people: r.users.size, missed: r.missed })).sort((a, b) => b.texts - a.texts),
    days,
    totals: {
      payments: sum((r) => r.payments.made), paymentsSent: sum((r) => r.payments.sent),
      requests: sum((r) => r.requests.made), requestsPaid: sum((r) => r.requests.paid),
      groups: sum((r) => r.groups.made), groupPayers: sum((r) => r.groups.payers),
      goals: sum((r) => r.goals), banksLinked: rows.filter((r) => r.bankLinked).length,
    },
    rows,
    since: turns.length ? turns.reduce((m, e) => (e.at < m ? e.at : m), turns[0].at) : null,
  };
}
