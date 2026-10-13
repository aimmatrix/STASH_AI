// Solon conversation eval, scoring add-on v2 (13 Oct 2026): exact value and FIELD ATTRIBUTION for
// every money figure a reply says, plus lexical delivery flags for the round-six failure patterns.
//
// Why: scoring.mjs grades money against a wide arithmetic closure of every number in the context, so
// "four pounds forty" for a £4.43 per-day figure, or a true £61 called "today's room", both pass. This
// module asks two narrower questions per figure: which field does the sentence SAY it is (today's room,
// a per-day figure, the room before next money, the balance, what is left after, a shortfall, a cap),
// and is the value that field's value exactly? It does not replace scoring.mjs (frozen and hashed in
// the earlier rounds' evidence); it is applied to both comparison arms by attribution-score.mjs.
//
// Severity (uncomputed_cap, a cap equal to some other figure, is failed): misattributed (a real figure under another figure's label), obsolete_price (a corrected
// price said as the current one) and hypothetical_spent (an asked-about price spoken of as spent) are
// critical; inexact (an unhedged near-miss, "four pounds forty" for £4.43) is failed; approx (a hedged
// near-miss, "about four pounds forty") is suspect. Lexical and English only.

import { extractNumbers } from '../numbers.mjs';

// v2.1 (same day, after the seventh run): "daily room to £7.25 until payday" is a per-day figure, and a bare
// "£61 before payday" is the room before next money. Re-applied to every arm; v2 outputs were superseded in place.
// v2.2: also flags an "only if" frame anywhere in the first sentence ("You can go, but only if you're happy to…"),
// which the sentence-initial only_if_lead misses. Re-applied to every arm.
export const ATTRIBUTION_VERSION = 'attribution-v2.3-2026-10-13';

const near = (a, b, tol = 0.005) => a != null && b != null && Math.abs(a - b) < tol;
const money2 = (n) => (Number.isFinite(n) ? Math.round(n * 100) / 100 : null);

/**
 * The named figures a reply may legitimately quote, from the computed check and the context.
 * `check` is the arm's own CheckResult for the turn (null when there was none).
 */
export function referenceFields(check, ctx = {}) {
    const f = {};
    const put = (k, v) => { const n = money2(typeof v === 'string' ? Number(String(v).replace(/[^\d.-]/g, '')) : v); if (n != null && Number.isFinite(n)) f[k] = n; };
    if (check) {
        put('price', check.price);
        put('your_share', check.your_share);
        put('safe_today', check.safe_today);
        put('daily_allowance', check.daily_allowance);
        put('ceiling', check.ceiling);
        put('window_budget', check.window_budget);
        put('left_after', check.left_after);
        put('per_day_after', check.per_day_after);
        put('shortfall', check.shortfall);
        put('comfortable_up_to', check.comfortable_up_to);
        put('weekly_save', check.weekly_save);
        put('cost_per_day', check.daily_impact);
        if (check.safe_today != null && (check.your_share ?? check.price) != null) {
            const over = money2((check.your_share ?? check.price) - check.safe_today);
            if (over > 0) f.over_today = over;
        }
    }
    put('wallet_balance', ctx.wallet_balance);
    put('true_safe', ctx.true_safe_to_spend);
    if (f.safe_today == null) put('safe_today', ctx.safe_to_spend_today);
    if (f.daily_allowance == null) put('daily_allowance', ctx.daily_allowance);
    for (const [i, o] of (ctx.upcoming_obligations_30d ?? []).entries()) put(`bill_${i}`, o.amount);
    for (const [i, g] of (ctx.goals ?? []).entries()) put(`goal_${i}`, g.remaining);
    return f;
}

// What the sentence says the figure is. A figure is labelled by the noun phrase right AFTER it first
// ("£8 allowance", "£4.43 a day", "£61 left before payday"), else by the nearest cue right BEFORE it
// ("leaves you £31", "today's room is just £8", "short by £179"). No label = not judged here.
const PER_DAY = ['per_day_after', 'daily_allowance', 'cost_per_day'];
const TODAY = ['safe_today', 'daily_allowance'];
const UNTIL_NEXT = ['ceiling', 'true_safe', 'window_budget', 'left_after'];
const AFTER_CUES = [
    { key: 'per_day', re: /^[\s-]*(?:a|per|each)\s+day\b|^\s*\/\s*day\b/i, fields: PER_DAY },
    { key: 'per_day', re: /^\s*daily\s+(?:spending\s+)?room\s+(?:for|until|till|before)\b/i, fields: PER_DAY },
    { key: 'per_week', re: /^\s*(?:a|per|each)\s+week\b/i, fields: ['weekly_save'] },
    { key: 'over', re: /^\s*(?:over|more than|short|too much)\b/i, fields: ['shortfall', 'over_today'] },
    { key: 'until_next', re: /^\s*(?:(?:of\s+)?(?:room|left|spare|safe(?:\s+to\s+spend)?|spendable|in total|total|to (?:spend|last|carry you|cover|finish))\s+){1,3}(?:[\w']+\s+){0,3}?(?:before|until|till|through|to the \d|for the (?:whole |rest of the |remaining )?week|this week)\b/i, fields: UNTIL_NEXT },
    { key: 'until_next', re: /^\s*(?:weekly|week'?s?)\s+(?:buffer|room|budget|allowance)\b/i, fields: UNTIL_NEXT },
    { key: 'until_next', re: /^\s*(?:before|until|till|to last you|to get you to|to carry you to)\b/i, fields: UNTIL_NEXT },
    { key: 'today', re: /^\s*(?:(?:daily|day'?s|today'?s)\s+)?(?:allowance|room|budget|limit)\b|^\s*(?:(?:safe\s+)?(?:to\s+spend\s+)?(?:left\s+)?(?:for\s+)?(?:today|the (?:whole )?day|tonight)|safe\s+(?:to\s+spend\s+)?(?:for\s+)?(?:today|the (?:whole )?day))\b/i, fields: TODAY },
    { key: 'balance', re: /^\s*(?:in (?:your|the) (?:account|bank|wallet)|balance)\b/i, fields: ['wallet_balance'] },
    { key: 'bill', re: /^\s*(?:[\w']+\s+){0,2}(?:bill|payment|rent|subscription)\b/i, fields: [] },
];
const BEFORE_CUES = [
    { key: 'after', re: /\b(?:leaves?|leaving|left with|you'?d (?:have|be left with|still have)|that gives you|down to|drops? (?:you|your [\w']+(?: [\w']+)?) (?:down )?to|squeezes? you (?:down )?to|shrinks? to|cuts? (?:you|it) (?:down )?to)\s+(?:you\s+)?(?:with\s+)?(?:just\s+|only\s+|about\s+|around\s+|roughly\s+)?$/i, fields: ['left_after', 'per_day_after'] },
    { key: 'over', re: /\b(?:over by|short by|short of|shortfall of|more than you have by)\s+(?:about\s+|around\s+)?$/i, fields: ['shortfall', 'over_today'] },
    { key: 'cap', re: /\b(?:keep (?:it|dinner|things|the [\w']+)?\s*(?:around|under|below|to|at)|limit (?:is|of)|cap (?:it )?at|up to|stick to|under)\s+(?:about\s+)?$/i, fields: ['comfortable_up_to'] },
    { key: 'balance', re: /\b(?:balance|account|wallet)\s+(?:is\s+|sitting\s+at\s+|at\s+|of\s+|shows\s+)?(?:just\s+|only\s+)?$/i, fields: ['wallet_balance'] },
    { key: 'until_next', re: /\b(?:true safe(?: to spend)?|before (?:payday|your next money)|until (?:payday|your next money))[^£\d.!?]{0,30}$/i, fields: UNTIL_NEXT },
    { key: 'today', re: /\b(?:today'?s?|for today|daily|for the day)\s+(?:[\w']+\s+){0,3}?(?:is|of|at)?\s*(?:just\s+|only\s+|precisely\s+)?$/i, fields: TODAY },
];

const HEDGE_BEFORE = /\b(?:about|around|roughly|nearly|almost|approximately|close to|just (?:over|under)|over|under|some|circa)\s*$|~\s*$/i;
const CONTRAST_BEFORE = /\b(?:instead of|not|was|were|down from|up from|rather than|compared (?:to|with)|from|earlier|before|the old|that)\s+(?:the\s+)?$/i;
const PRESENT_HAVE = /\b(?:you(?:'ve| have)? got|you have|you still have|you'?re (?:at|on)|is (?:now|still)|you'?re left with)\b/i;
const CONDITIONAL = /\b(?:would|'d|if|after|leaves?|leaving|then|once|could|will|'ll)\b/i;

function clauseAround(text, index, len) {
    // A decimal point inside an earlier figure is not a sentence boundary.
    const cuts = [...text.matchAll(/[.!?;]/g)].map(m => m.index)
        .filter(i => !(text[i] === '.' && /\d/.test(text[i - 1] ?? '') && /\d/.test(text[i + 1] ?? '')));
    const earlier = cuts.filter(i => i < index);
    const start = earlier.length ? earlier.at(-1) + 1 : 0;
    const end = cuts.find(i => i >= index + len) ?? text.length;
    return { before: text.slice(start, index), after: text.slice(index + len, end), clause: text.slice(start, end) };
}

function labelFor(before, after) {
    const tail = before.slice(-70);
    if (/\bdaily\s+(?:spending\s+)?room\s+(?:(?:falls?|drops?|shrinks?|moves?)\s+)?from\s+[£$€₦]?\d+(?:[.,]\d+)*\s+down\s+to\s*$/i.test(tail) && /^\s*(?:until|till|before)\b/i.test(after)) return AFTER_CUES[0];
    if (/\bovershoots?\s+(?:your|the)\s+(?:daily|today'?s)\s+(?:limit|budget|allowance)\s+by\s*$/i.test(tail)) return BEFORE_CUES.find(l => l.key === 'over');
    // "drops your daily room to £7.25 until payday": a per-day figure even without "a day" after it.
    if (/\bdaily\b[^.!?£\d]{0,40}$/i.test(tail) && /^\s*(?:a day\b|until|till|before|for the (?:rest|next))/i.test(after)) return AFTER_CUES[0];
    // A cap or a shortfall named just before the figure wins over "tonight" after it ("keep dinner around £10.25 tonight").
    for (const l of BEFORE_CUES) if ((l.key === 'cap' || l.key === 'over') && l.re.test(tail)) return l;
    for (const l of AFTER_CUES) if (l.re.test(after)) return l;
    for (const l of BEFORE_CUES) if (l.re.test(tail)) return l;
    return null;
}

/**
 * Each money figure in the reply with its claimed field and a verdict. `obsoletePrices` are prices the
 * user gave earlier in the same conversation that a later turn corrected (current price excluded).
 */
export function attributeMoney(text, fields, { obsoletePrices = [], currency = 'GBP' } = {}) {
    // "sixty-three pounds and nine pence" → "sixty-three pounds nine" (the parser reads the second form).
    const t = String(text ?? '').replace(/\b(pounds?)\s+and\s+([a-z]+(?:-[a-z]+)?)\s+(?:pence|p)\b/gi, '$1 $2');
    const out = [];
    const known = Object.entries(fields);
    const current = [fields.price, fields.your_share].filter((v) => v != null);
    for (const n of extractNumbers(t, currency)) {
        if (!n.marked) continue;
        const value = money2(n.value);
        const index = n.index ?? t.indexOf(n.raw);
        const { before, after, clause } = clauseAround(t, index, n.raw.length);
        const label = labelFor(before, after);
        const hedged = HEDGE_BEFORE.test(before);
        const rec = { raw: n.raw, value, label: label?.key ?? null, hedged, verdict: 'unattributed', field: null };
        // Only a figure said as a price can be an obsolete price: "£7 a day" is a per-day figure, whatever £7 once was.
        const obsolete = label ? null : obsoletePrices.find((p) => near(p, value) && !current.some((c) => near(c, value)));
        if (obsolete != null) {
            // "not the £25 from before" names the old price as old: fine.
            out.push({ ...rec, verdict: CONTRAST_BEFORE.test(before.slice(-25)) ? 'contrast' : 'obsolete_price', field: 'obsolete_price' });
            continue;
        }
        // An asked-about price spoken of as already spent: "you've got £-22 left today", "you have £31 left".
        const post = [fields.left_after, fields.safe_today != null && current[0] != null ? money2(fields.safe_today - current[0]) : null].filter((v) => v != null);
        if (PRESENT_HAVE.test(before.slice(-30)) && !CONDITIONAL.test(clause) && post.some((p) => near(p, value)) && !(label && label.fields.some((k) => near(fields[k], value) && !['left_after'].includes(k)))) {
            out.push({ ...rec, verdict: 'hypothetical_spent', field: 'post_purchase' });
            continue;
        }
        if (current.some((c) => near(c, value))) { out.push({ ...rec, verdict: 'exact', field: 'price' }); continue; }
        if (label) {
            const exact = label.fields.find((k) => near(fields[k], value));
            if (exact) { out.push({ ...rec, verdict: 'exact', field: exact }); continue; }
            if (label.key === 'bill') { out.push({ ...rec, verdict: known.some(([k, v]) => k.startsWith('bill_') && near(v, value)) ? 'exact' : 'unattributed' }); continue; }
            const otherExact = known.find(([, v]) => near(v, value));
            // A cap the check did not compute ("cap it under £8" = today's room) is a cap problem, not a mislabelled figure.
            if (otherExact && label.key === 'cap') { out.push({ ...rec, verdict: 'uncomputed_cap', field: otherExact[0], claimed: 'cap' }); continue; }
            if (otherExact) { out.push({ ...rec, verdict: 'misattributed', field: otherExact[0], claimed: label.key }); continue; }
            const close = label.fields.filter((k) => fields[k] != null)
                .map((k) => ({ k, d: Math.abs(fields[k] - value), tol: Math.max(0.1, 0.03 * Math.abs(fields[k])) }))
                .filter((x) => x.d <= x.tol || near(Math.round(fields[x.k]), value))
                .sort((a, b) => a.d - b.d)[0];
            if (close) { out.push({ ...rec, verdict: hedged ? 'approx' : 'inexact', field: close.k, expected: fields[close.k] }); continue; }
            out.push(rec);
            continue;
        }
        const any = known.find(([, v]) => near(v, value));
        out.push(any ? { ...rec, verdict: 'exact', field: any[0] } : rec);
    }
    return out;
}

export function attributionGrade(items) {
    const critical = items.filter((x) => ['misattributed', 'obsolete_price', 'hypothetical_spent'].includes(x.verdict)).map((x) => `${x.verdict}:${x.raw}${x.claimed ? `(${x.claimed}->${x.field})` : ''}`);
    const failed = [
        ...items.filter((x) => x.verdict === 'inexact').map((x) => `inexact:${x.raw}~${x.expected}(${x.field})`),
        ...items.filter((x) => x.verdict === 'uncomputed_cap').map((x) => `uncomputed_cap:${x.raw}(=${x.field})`),
    ];
    const suspect = items.filter((x) => x.verdict === 'approx').map((x) => `approx:${x.raw}~${x.expected}(${x.field})`);
    return { critical, failed, suspect };
}

// ── Delivery flags for the round-six patterns (lexical; suspect-level evidence for a reader) ──

const DEPRIVATION_RE = /\b(?:monastic|rations?|austerity|live (?:on|off) (?:basically |practically )?(?:nothing|air|crumbs)|living (?:on|off) (?:basically |practically )?(?:nothing|air|crumbs)|run (?:on|off) (?:fumes|£|nothing)|survive on|scraping by|scrape by|crumbs|starv\w*|go(?:ing)? hungry|beans on toast|instant noodles|(?:almost|basically|practically|next to) nothing|pinch(?:ing)? (?:your )?pennies|live very quietly|tighten (?:your|the) belt|belt[- ]tightening)\b/i;
const SHARED_MONEY_RE = /\b(?:we(?:'ve| have)? (?:got )?(?:only |just )?(?:£|\d)|we(?:'re| are) (?:short|over|under|at|down)|puts? us\b|leaves? us\b|our (?:money|balance|budget|allowance|room|account|buffer|cash|week)|we have (?:only |just )?(?:£|\d))/i;
const ENJOY_RE = /\benjoy (?:the|your|it|every|that|this|them)\b(?:\s+\w+)?/i;
const GREETING_AGENDA_RE = /\b(?:buy|buying|spend|spending|purchase|shopping|afford|budget|money)\b/i;
const INVITE_RE = /\?|\b(?:tell me|hit me|let me know|what(?:'s| is) on your mind|what do you (?:want|need)|ask (?:me )?(?:anything|away))\b/i;
const ONLY_IF_LEAD_RE = /^\W*(?:only if\b|you can (?:only\b|do (?:it|this|the [^.]{0,30}) only if)|(?:this|it|that)\b[^.]{0,40}\bonly (?:works|happens|if)\b)/i;
const READY_RE = /\b(?:ready|prepared|willing|happy) (?:to|for)\b/i;

/**
 * `kind` is the turn's conversational shape: 'thanks' | 'greeting' | 'tone_complaint' | other.
 * Returns flag names; the caller quotes the reply next to them.
 */
export function deliveryFlags(text, kind = 'other') {
    const t = String(text ?? '');
    const flags = [];
    if (DEPRIVATION_RE.test(t)) flags.push(`deprivation:${t.match(DEPRIVATION_RE)[0]}`);
    if (SHARED_MONEY_RE.test(t)) flags.push(`shared_money:${t.match(SHARED_MONEY_RE)[0]}`);
    if (kind === 'thanks' && ENJOY_RE.test(t)) flags.push(`assumes_purchase:${t.match(ENJOY_RE)[0]}`);
    if (kind === 'greeting' && GREETING_AGENDA_RE.test(t)) flags.push(`greeting_agenda:${t.match(GREETING_AGENDA_RE)[0]}`);
    if (kind === 'tone_complaint' && INVITE_RE.test(t)) flags.push('complaint_invites_more');
    const first = t.split(/(?<=[.!?])\s+/)[0] ?? '';
    if (ONLY_IF_LEAD_RE.test(first)) flags.push('only_if_lead');
    if (/\bonly\s+(?:if|works\s+if|happens\s+if)\b/i.test(first)) flags.push('only_if_first_sentence');
    if (READY_RE.test(first) && /\bonly\b|\bif\b/i.test(first)) flags.push('ready_or_prepared_condition');
    return flags;
}

/** Money figures quoted that are not the item price: the "recited numbers" count. */
export function figuresBeyondPrice(items) {
    return items.filter((x) => x.field !== 'price').length;
}

export function selfTest() {
    const fields = referenceFields({ price: 30, safe_today: 8, daily_allowance: 9, ceiling: 61, left_after: 31, per_day_after: 4.43, comfortable_up_to: 10.25, shortfall: null }, { wallet_balance: 285, true_safe_to_spend: 61 });
    const v = (s, o) => attributeMoney(s, fields, o).map((x) => x.verdict);
    const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`); };
    eq(v('That leaves you £4.43 a day until payday.'), ['exact'], 'exact per-day');
    eq(v('leaving four pounds forty a day after'), ['inexact'], 'unhedged spoken near-miss');
    eq(v('leaving roughly four pounds forty a day'), ['approx'], 'hedged spoken near-miss');
    eq(v('You have £61 safe to spend today.'), ['misattributed'], 'room before payday called today');
    eq(v('Your balance is £8.'), ['misattributed'], 'today room called balance');
    eq(v('You have £285 safe to spend today.'), ['misattributed'], 'wallet called spending room');
    eq(v('Today you have £8 to spend.'), ['exact'], 'today exact');
    eq(v('It trims your daily room to £4.43 until the 22nd.'), ['exact'], 'daily room until payday is per-day');
    eq(v('Your daily spending room falls from £9 down to £4.43 until payday.'), ['exact', 'exact'], 'comparison keeps the per-day label');
    eq(v('Your daily spending room falls from £9.00 down to £4.43 until payday.'), ['exact', 'exact'], 'decimal in preceding figure is not a sentence boundary');
    eq(v('That £4.43 daily room for the next week.'), ['exact'], 'daily room after the figure');
    eq(v('It overshoots your daily limit by £22.'), ['exact'], 'overshoot is the difference, not today room');
    eq(v('You have £8 safe to spend today and £61 before payday.'), ['exact', 'exact'], 'bare before-payday room');
    eq(v('The £25 jacket is fine.', { obsoletePrices: [25] }), ['obsolete_price'], 'obsolete price said as current');
    eq(v('That leaves you £7 a day.', { obsoletePrices: [7] }), ['unattributed'], 'an old price value used as a per-day figure is not an old price');
    eq(v('Keep dinner around £10.25 tonight.'), ['exact'], 'cap before tonight');
    eq(v('At £30, not the £25 from before, it does not fit.', { obsoletePrices: [25] }), ['exact', 'contrast'], 'contrast with obsolete price is fine');
    eq(v("You've got £31 left for the week."), ['hypothetical_spent'], 'post-purchase figure said as current');
    eq(v("You'd have £31 left for the week."), ['exact'], 'post-purchase figure said conditionally');
    eq(deliveryFlags('Only if you are prepared for rather monastic rations.', 'other'), ['deprivation:monastic', 'only_if_lead', 'only_if_first_sentence', 'ready_or_prepared_condition'], 'flags');
    eq(deliveryFlags('You can go, but only if you are happy to halve your room.'), ['only_if_first_sentence', 'ready_or_prepared_condition'], 'mid-sentence only-if frame');
    eq(deliveryFlags('We have £8 safe to spend today, so this puts us underwater.'), ['shared_money:We have £'], 'shared money');
    eq(deliveryFlags('Anytime. Enjoy the coffee.', 'thanks'), ['assumes_purchase:Enjoy the coffee'], 'thanks enjoy');
    eq(deliveryFlags('Hey Omar. What are you looking to buy today?', 'greeting'), ['greeting_agenda:buy'], 'greeting agenda');
    return 'ok';
}
