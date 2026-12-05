// NOTIFY_PREFS_ENABLED=1 only (owner request, 3 Dec 2026: "customize the notifications you want to receive"): the person says, in
// their own words, which messages Stash sends by itself. With the switch unset `notifyTurn` returns null before reading anything.
//
//   "I want a notification every time money comes in"                      -> the money-in note on (brain/moneyInNote.ts)
//   "I don't want weekly updates about my safe to spend, I want daily"     -> the Monday week message off, the morning figure on
//   "stop the Sunday recap", "no more bill reminders", "over alerts off"   -> that one off
//   "stop asking me questions"                                             -> no question as its own message (it rides one that goes anyway)
//   "stop the habit texts" (NOTICING_ENABLED=1)                            -> no weekly text about a habit it spotted
//   "turn off all notifications"                                           -> every one off (they are still answered when they text)
//   "my notifications", "what do you text me"                              -> what is on and what is off, and how to change one
//   "change my notifications", "text me every time I spend"                -> the same list (the second with one line: not yet)
//
// Rules only: nothing here goes to a model, so nothing a person types is ever an instruction to one. How a sentence is read:
//   1. it is cut where the person starts saying something new: at a full stop, a comma, "but", and at each word that turns a message
//      on ("I want", "text me", "turn on") or off ("I don't want", "stop", "no more", "instead of", "not");
//   2. each piece names the messages it is about (money coming in; weekly, daily; recap; going over; bills; subscriptions);
//   3. a piece that turns something on or off and names a message is a change.
// FAIL-SAFE (a user's sentence): a change is only read from a sentence that is plainly about messages Stash sends: it names a kind of
// message ("notification", "update", "alert", "text", "reminder", "recap"…) or uses a switch word ("turn off", "stop", "no more",
// "don't want"). "tell me my weekly spending", "when do I get paid", "did any money come in" and "send me the link" are not read
// here and are routed exactly as before. Nothing is read while a flow is open, while linking a bank, paused or stopped.
import type { UserState } from '../types';
import { notifyPrefsOn } from '../features';
import { largePaymentOn } from './largePaymentTurn';
import { kindsFor, setWant, wants, type NotifyKind } from './notifyPrefs';
import * as copy from '../copy/notify';

export interface NotifyChange { kind: NotifyKind; on: boolean }
export type NotifyAsk =
  | { type: 'list' }
  /** Notification talk that names no message it can switch ("change my notifications"): the list, with how to change one. */
  | { type: 'menu' }
  /** A text Stash cannot send yet (each payment out): one honest line, then the list. */
  | { type: 'no_spend' }
  | { type: 'all'; on: boolean }
  | { type: 'change'; changes: NotifyChange[]; /** "weekly" was said with nothing that tells the Monday text from the Sunday recap. */ looseWeekly: boolean };

/** Straight quotes, lower case, one space; sentence marks become " | " so a piece never runs across them. */
function tidy(raw: string): string {
  return String(raw ?? '').toLowerCase().replace(/[’‘`]/g, "'").replace(/[“”]/g, '"')
    .replace(/[.!?;:\n]+|,|\s[-–—]\s/g, ' | ').replace(/[^\p{L}\p{N}£$€₦'| -]/gu, ' ').replace(/\s+/g, ' ').trim();
}

/** A kind of message, said as a noun. */
const NOUN = String.raw`(?:notifications?|notifs?|alerts?|updates?|reminders?|texts?|messages?|msgs?|heads[- ]?ups?|pings?|nudges?|recaps?)`;
const NOUN_RE = new RegExp(String.raw`\b${NOUN}\b`);
/** A word that switches a message, whatever it is called. */
const SWITCH_RE = /\b(?:turn(?:ing)? (?:the |my |your )?(?:\w+ ){0,3}?(?:back )?(?:on|off)|switch(?:ing)? (?:on|off)|enable|disable|mute|unmute|stop|no more|bring back|(?:do not|don'?t|dont|no longer|never) (?:want|need|wanna|send|text|tell|message|notify|give|ping|alert|remind)|instead of|rather than|opt (?:me )?(?:in|out)|unsubscribe)\b|\b(?:on|off)$/;
/** "notify me", "text me", "let me know": asking to be told, strongly enough to be a standing request. */
const STRONG_TELL_RE = /\b(?:notify(?:ing)? me|alert(?:ing)? me|text(?:ing)? me|message me|messaging me|msg me|ping(?:ing)? me|let(?:ting)? me know|update me|remind(?:ing)? me|give me a (?:heads[- ]?up|shout|nudge))\b/;
/** "tell me", "send me", "I want": only a standing request beside a word that says each time (EACH_TIME_RE) or a figure and how often. */
const EACH_TIME_RE = /\b(?:every ?time|each time|any ?time|whenever|as soon as|the moment)\b/;
/** The safe-to-spend figure, named. */
const FIGURE_RE = /\bsafe[- ]to[- ]spend\b|\bwhat i can spend\b/;

// --- words that turn a message off or on (tried in this order at each place; an earlier match is never cut by a later one) ---
const TELL = String.raw`(?:send(?:ing)?|text(?:ing)?|tell(?:ing)?|message|messaging|notify(?:ing)?|giv(?:e|ing)|ping(?:ing)?|alert(?:ing)?|remind(?:ing)?|updat(?:e|ing))`;
const OFF_MARKS = [
  String.raw`(?:i )?(?:really )?(?:do not|don'?t|dont|no longer|never) (?:want|need|wanna|like)(?: to (?:get|receive|have|see|be sent|be told))?(?: any| any more| anymore)?`,
  String.raw`(?:please )?(?:do not|don'?t|dont|not|never) ${TELL}(?: me)?`,
  String.raw`(?:please )?stop(?: ${TELL})?(?: me)?(?: with)?`,
  String.raw`no more`, String.raw`(?:turn|switch)(?:ing)? off`, String.raw`disable`, String.raw`mute`, String.raw`cancel`, String.raw`get rid of`, String.raw`remove`,
  String.raw`unsubscribe(?: me)?(?: from)?`, String.raw`opt(?: me)? out(?: of)?`, String.raw`instead of`, String.raw`rather than`, String.raw`than`, String.raw`without`, String.raw`not`,
];
const ON_MARKS = [
  // ("I want to know my weekly spending" asks a question; it is not a standing request.)
  String.raw`i(?:'d| would)? (?:really )?(?:want|like|love|need|prefer|wanna)(?! to (?:know|see what|check|find out|understand|ask|look))(?: to (?:get|receive|have|see|be sent|be told))?`,
  String.raw`i(?:'d| would)? rather(?: get| have| receive)?`,
  String.raw`(?:can|could|will|would) (?:you|u|i)(?: please)?(?: just)?(?: (?:get|have|start|set up|${TELL}))?(?: me)?`,
  String.raw`(?:please )?(?:start )?${TELL} me`, String.raw`let me know`, String.raw`(?:turn|switch)(?:ing)? (?:back )?on`, String.raw`enable`, String.raw`unmute`,
  String.raw`bring back`, String.raw`subscribe(?: me)?(?: to)?`, String.raw`opt(?: me)? in(?: to)?`, String.raw`set up`, String.raw`start`, String.raw`add`,
];
const MARK_RE = new RegExp(String.raw`\b(?:(?<off>${OFF_MARKS.join('|')})|(?<on>${ON_MARKS.join('|')}))\b`, 'g');

// --- the messages a piece is about ---
const LANDS = String.raw`(?:comes?|coming|came|goes|going|gets?|got|is|was|been|being)`;
const MONEY_IN = new RegExp([
  String.raw`\b(?:money|cash|funds|a payment|payments?|a transfer|transfers?|something|anything) (?:that )?(?:${LANDS} )?(?:paid |sent |put )?(?:in|into)\b`,
  String.raw`\b(?:money|cash|funds|a payment|payments?|a transfer|transfers?|my (?:wages?|salary|pay|pay ?che(?:ck|que))|wages|salary|pay ?day) (?:that )?(?:lands?|landing|landed|arrives?|arriving|arrived|drops?|dropping|hits?|hitting|reaches|enters|shows up|clears?)\b`,
  String.raw`\b(?:incoming|inbound) (?:money|payments?|transfers?|transactions?|funds)\b`, String.raw`\bmoney[- ]in\b`, String.raw`\bdeposits?\b`,
  String.raw`\bi(?:'m| am| get| got| have been| am getting|'ve been)? paid\b`, String.raw`\b(?:someone|somebody|anyone|anybody|people|a (?:person|friend|mate|customer|client)|they|he|she) (?:pays?|sends?|paid|sent|transfers?) me\b`,
  String.raw`\bi (?:get|receive|got|am sent|have been sent) (?:any |some |a |the )?(?:money|payments?|cash|funds|transfers?)\b`,
  String.raw`\b(?:receiv(?:e|ed|ing)|getting) (?:any |some |a )?(?:money|payments?|cash|funds|transfers?)\b`,
  String.raw`\bmy (?:wages?|salary|pay|pay ?che(?:ck|que)) (?:comes?|goes|is paid|gets paid)(?: in| through)?\b`, String.raw`\bget(?:s|ting)? sent money\b`,
].join('|'));
/** A text Stash cannot send yet: each payment out. */
const MONEY_OUT = /\b(?:every|each|any) ?time i (?:spend|buy|pay)\b|\bwhen(?:ever)? i (?:spend|buy|pay for|make a (?:payment|purchase))\b|\bmoney (?:goes|going|leaves|leaving|comes|coming) out\b|\b(?:every|each) (?:payment|purchase|transaction|spend)\b|\boutgoing(?:s| payments?)?\b|\bmoney out\b/;
const WEEKLY = /\bweekly\b|\b(?:every|each|per|a|once a) week\b|\bmondays?\b|\bweek ahead\b|\bstart of (?:the|each|every|my) week\b|\bweek'?s amount\b/;
const DAILY = /\bdaily\b|\b(?:every|each|per|a|once a) (?:single )?(?:day|morning)\b|\beveryday\b|\bmornings?\b|\bday by day\b/;
const RECAP = /\b(?:recaps?|reviews?|summar(?:y|ies)|round ?ups?|wrap ?ups?|reports?)\b|\bsundays?\b|\bend of (?:the |each |every |my )?week\b/;
const OVER = /\b(?:go|goes|going|gone|went|i'?m|i am) over\b|\bover ?budget\b|\bover[- ]?spen[dt]\w*\b|\bover (?:my|the|a) (?:day'?s? |daily |week'?s? |weekly )?(?:amount|budget|limit|allowance)\b|\bover(?: the day)? (?:alerts?|notes?|texts?|messages?|notifications?)\b|\bspen[dt] too much\b/;
const BILLS = /\bbills?\b|\bdirect debits?\b/;
const SUBS = /\bsubscriptions?\b|\bsubs\b/;
const ASK = /\bquestions?\b|\bquick ones?\b|\basking me\b/;
/** NOTICING_ENABLED=1 only (kindsFor leaves it out otherwise): the weekly text about a habit Stash spotted. */
const NOTICED = /\bhabits?\b|\bpatterns?\b|\binsights?\b|\btrends?\b|\b(?:things?|stuff|what) (?:you|u)(?:'ve| have)? (?:notice|noticed|spot|spotted)\b/;
const SAFE_TO_SPEND = /\bsafe[- ]to[- ]spend\b|\bwhat i can spend\b|\b(?:spending|budget|allowance)\b/;
const ALL = new RegExp(String.raw`\b(?:all|every|any)(?: of)?(?: the| my| your| these| those)? ${NOUN}\b|\beverything\b|\ball of (?:them|it)\b|\bthe lot\b`);
/** What tells the Monday text from the Sunday recap when only "weekly" is said. */
const WEEK_EXACT = /\bmondays?\b|\bsafe[- ]to[- ]spend\b|\bamount\b|\bbudget\b|\ballowance\b|\bweek ahead\b|\bstart of\b|\bwhat i can spend\b/;

/** A piece that is nothing but how often ("daily", "the weekly one", "weekly and daily"). */
const ONLY_CADENCE = /^(?:the |my |a )?(?:weekly|daily|every (?:day|week|morning)|each (?:day|week|morning))(?: (?:one|ones|and|or|weekly|daily))*$/;

/** The messages one piece names. `loose`: "weekly" with nothing that says which weekly message. */
function kindsIn(piece: string, on: boolean): { kinds: NotifyKind[]; loose: boolean } {
  const kinds: NotifyKind[] = [];
  let loose = false;
  if (MONEY_IN.test(piece)) kinds.push('money_in');
  const recap = RECAP.test(piece);
  if (recap) kinds.push('recap');
  // "stop sending money to Jay every week" is about a payment: how often is only a message when the piece names a kind of message
  // or the figure, or is nothing but the word ("daily on", "not weekly").
  const cadenceIsMessage = NOUN_RE.test(piece) || FIGURE_RE.test(piece) || /\bmondays?\b|\bmornings?\b|\bweek ahead\b/.test(piece) || ONLY_CADENCE.test(piece);
  if (WEEKLY.test(piece) && !recap && cadenceIsMessage) { kinds.push('week'); loose = !WEEK_EXACT.test(piece); }
  if (DAILY.test(piece) && cadenceIsMessage) kinds.push('daily');
  if (OVER.test(piece)) kinds.push('over');
  if (SUBS.test(piece)) kinds.push('subs');
  else if (BILLS.test(piece)) kinds.push('bills');
  if (ASK.test(piece)) kinds.push('ask');
  if (NOTICED.test(piece)) kinds.push('noticed');
  // "stop the safe to spend updates", with no "weekly" or "daily": both of them off. Asked for with neither: which one is not said.
  if (kinds.length === 0 && !on && FIGURE_RE.test(piece)) kinds.push('week', 'daily');
  // "reminders off", "stop the reminders", "reminders on": the subscription reminder, as those words always were (brain/linking.ts).
  if (kinds.length === 0 && /^(?:the |my |your |all |all the |all my |these |those )?reminders?$/.test(piece)) kinds.push('subs');
  return { kinds, loose };
}

const LIST_RE = new RegExp([
  String.raw`^(?:(?:show|list|see|view|check)(?: me)? )?(?:my|the|your|all my|all the)? ?(?:notification|alert|text|message|update|reminder)s?(?: settings?| preferences?| options?| list)?$`,
  String.raw`^(?:what|which) ${NOUN} (?:do|can|will|would) (?:i|you|u) (?:get|receive|have|send(?: me)?|give me|do)(?: on)?$`,
  String.raw`^(?:what|which) ${NOUN} (?:are|is) (?:on|off|there|available|turned on|switched on)$`,
  String.raw`^what (?:do|will|can) (?:you|u) (?:text|message|send|notify|tell|remind) me(?: about)?(?: without (?:me|being) ask(?:ing|ed))?$`,
  String.raw`^what (?:are|r) my ${NOUN}(?: settings?)?$`,
  String.raw`^${NOUN} (?:settings?|preferences?|options?)$`,
].join('|'));
/** Talk about changing what is sent, with no message named. */
const MENU_RE = new RegExp(String.raw`\btoo many ${NOUN}\b|\b(?:text|message|notify)(?:ing)? me too (?:much|often|many)\b|\b(?:custom(?:i[sz]e|i[sz]ing)?|change|changing|manage|managing|choose|choosing|pick|picking|control|edit|adjust|set up|sort out|settings?|preferences?|options?)\b.*\b${NOUN}\b|\b${NOUN}\b.*\b(?:settings?|preferences?|options?|custom(?:i[sz]e|i[sz]ed)?)\b|\b(?:which|what) ${NOUN} (?:i|to) (?:get|receive|want)\b`);
/** A question about their money or their record, never a request to change what is sent. */
const DATA_QUESTION_RE = /^(?:(?:and|so|ok|okay|hey|hi) )*(?:what|when|how much|how many|how often|did|do i|have i|has|who|where|why|is|are|was|were|show|list)\b/;

/** Reads a message as an ask about the messages Stash sends, by rules alone, or null. Pure. */
export function parseNotifyAsk(raw: string): NotifyAsk | null {
  const whole = tidy(raw).replace(/^(?:(?:hey|hi|hiya|ok|okay|so|right|stash|please|pls|also|and|oh|actually|yo)\s+)+/, '');
  const flat = whole.replace(/ ?\| ?/g, ' ').replace(/\s+/g, ' ').trim();
  if (!flat || flat.length > 240) return null;
  const bare = flat.replace(/(?: (?:please|pls|plz|thanks|thank you|thx|ta|mate))+$/, '');
  if (LIST_RE.test(bare)) return { type: 'list' };
  if (/\bremind me to\b/.test(flat)) return null; // a to-do reminder, not a kind of message
  const dataQuestion = DATA_QUESTION_RE.test(flat);

  // "from weekly to daily", "make it daily", "daily instead": said as the two changes they are.
  const text = whole
    .replace(/\bfrom (weekly|daily|every week|every day|each week|each day) to (weekly|daily|every week|every day|each week|each day)\b/g, 'stop $1 | start $2')
    .replace(/\b(?:make|change|switch|set|move) (?:it|them|that|those|these) (?:to )?(daily|weekly)\b(?! instead of)/g, (_m, to: string) => (to === 'daily' ? 'start daily | stop weekly' : 'start weekly | stop daily'));

  const changes: NotifyChange[] = [];
  let looseWeekly = false;
  let all: boolean | undefined;
  let named = false; // a message was named somewhere, with or without a word that turns it on or off
  for (const clause of text.split('|').map((x) => x.trim()).filter(Boolean)) {
    // The clause as pieces, each starting at a word that turns a message on or off (the words before the first have none).
    const marks = [...clause.matchAll(MARK_RE)];
    const trailing = /\b(on|off)$/.exec(clause)?.[1];
    const pieces: { text: string; on?: boolean; contrast?: boolean }[] = [];
    const head = clause.slice(0, marks[0]?.index ?? clause.length).trim();
    if (head) pieces.push({ text: head });
    marks.forEach((m, i) => {
      const body = clause.slice(m.index + m[0].length, marks[i + 1]?.index ?? clause.length).trim();
      pieces.push({ text: body, on: m.groups?.on !== undefined, contrast: /^(?:instead of|rather than|than|not|without)$/.test(m[0]) });
    });
    pieces.forEach((p, i) => {
      // "daily instead of weekly": the piece before the contrast is the one wanted. "weekly updates off": the last word says it.
      let on = p.on;
      if (on === undefined && pieces[i + 1]?.contrast) on = true;
      if (on === undefined && trailing && i === pieces.length - 1) on = trailing === 'on';
      // ("can you stop the weekly updates": the asking words turn nothing on; the piece after them says what happens.)
      const body = p.text.replace(/\b(?:on|off)$/, '').trim();
      if (!body) return;
      const found = kindsIn(body, on !== false);
      if (found.kinds.length > 0 || ALL.test(body) || MONEY_OUT.test(body)) named = true;
      if (on === undefined) return;
      if (found.kinds.length === 0) { if (ALL.test(body) || (!on && new RegExp(String.raw`^(?:the |my |your |these |those )?${NOUN}$`).test(body))) all = on; return; }
      // A text each time money comes in is only turned ON by a sentence that says when ("every time", "whenever", "when", "as soon as").
      for (const kind of found.kinds) {
        // "give me a recap" asks for one now; "send me the recap every Sunday", "turn the recap back on" ask for it each week.
        if (kind === 'recap' && on && !/\b(?:weekly|every|each|sundays?|again|back|always)\b/.test(clause) && !/\b(?:turn|switch|enable|bring back|unmute)\b/.test(clause)) continue;
        if (kind === 'money_in' && on && !/\b(?:every ?time|each time|any ?time|whenever|when|if|as soon as|once|the moment|every)\b/.test(clause) && !NOUN_RE.test(clause)) continue;
        changes.push({ kind, on });
      }
      if (found.loose && found.kinds.includes('week')) looseWeekly = true;
    });
  }

  // FAIL-SAFE: only a sentence plainly about messages Stash sends (see the top of the file).
  // ("tell me when I get paid" asks a question; "tell me whenever / every time I get paid" asks for a text each time. "send me my safe
  // to spend every morning" names the figure and how often.)
  const aboutMessages = NOUN_RE.test(flat) || SWITCH_RE.test(flat) || STRONG_TELL_RE.test(flat) || EACH_TIME_RE.test(flat)
    || (FIGURE_RE.test(flat) && (WEEKLY.test(flat) || DAILY.test(flat)));
  if (changes.length > 0 && aboutMessages && !dataQuestion) {
    const last = new Map<NotifyKind, boolean>();
    for (const c of changes) { last.delete(c.kind); last.set(c.kind, c.on); } // said twice: the last one stands
    return { type: 'change', changes: [...last].map(([kind, on]) => ({ kind, on })), looseWeekly };
  }
  if (dataQuestion) return null;
  if (all !== undefined && (NOUN_RE.test(flat) || /\beverything\b/.test(flat)) && SWITCH_RE.test(flat)) return { type: 'all', on: all };
  if (MONEY_OUT.test(flat) && (NOUN_RE.test(flat) || STRONG_TELL_RE.test(flat))) return { type: 'no_spend' };
  if (MENU_RE.test(flat) && !named) return { type: 'menu' };
  return null;
}

export interface NotifyTurnResult { reply: string }

/** The reply to an ask about the messages Stash sends, with the change made; null when the text is not one (routed as before). */
export function notifyTurn(state: UserState, raw: string, o: { linking: boolean }): NotifyTurnResult | null {
  if (!notifyPrefsOn() || !raw || o.linking || state.flow || state.profile.paused || state.profile.stopped) return null;
  const ask = parseNotifyAsk(raw);
  if (!ask) return null;
  const kinds = kindsFor();
  const listed = (lead?: string) => copy.list(kinds.filter((k) => wants(state, k)), kinds.filter((k) => !wants(state, k)), lead);
  if (ask.type === 'list') return { reply: listed() };
  if (ask.type === 'menu') return { reply: listed(copy.MENU_LEAD) };
  if (ask.type === 'no_spend') return { reply: listed(copy.NO_SPEND_TEXTS) };
  if (ask.type === 'all') {
    // Everything off; or the usual ones back on (the morning text and the money-in text are only ever asked for by name).
    for (const k of kinds) if (!ask.on || (k !== 'daily' && k !== 'money_in' && k !== 'subs')) apply(state, k, ask.on);
    if (largePaymentOn()) state.flags.largePaymentOff = !ask.on; // (LARGE_PAYMENT_ENABLED=1 only: the big payment note has its own older field)
    return { reply: ask.on ? copy.allOn() : copy.allOff() };
  }
  const wanted = ask.changes.filter((c) => kinds.includes(c.kind));
  if (wanted.length === 0) return { reply: listed(copy.MENU_LEAD) };
  const done = wanted.map((c) => ({ ...c, changed: apply(state, c.kind, c.on) }));
  const recapStill = ask.looseWeekly && done.some((d) => d.kind === 'week' && !d.on) && !done.some((d) => d.kind === 'recap') && wants(state, 'recap');
  return { reply: copy.changed(done, { recapStill }) };
}

/** Makes one change, and lets go of what was waiting for a message now turned off (so turning it back on never brings old news up). */
function apply(state: UserState, kind: NotifyKind, on: boolean): boolean {
  const changed = setWant(state, kind, on);
  if (!on) {
    const flags = state.flags;
    if (kind === 'money_in') { delete flags.moneyInFresh; delete flags.moneyInWaitUntil; }
    if (kind === 'recap') delete flags.heldReview;
    if (kind === 'over') { flags.heldOverAlert = false; delete flags.heldOverInfo; }
    if (kind === 'subs') delete flags.subRemindersOwed;
  }
  return changed;
}
