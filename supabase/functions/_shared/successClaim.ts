/**
 * One detector for "it already happened" wording in a reply (review, 29 Oct).
 *
 * The invariant: no reply says a change was made before a write succeeded. No
 * model turn ever writes (Stash only proposes a card the user confirms), so
 * any sentence that reports a completed change is false: "Logged £12 for
 * lunch.", "Lunch logged.", "Your Jacket goal is set up.", "I've gone ahead and
 * logged it." The card path (softenClaimWithCard) and the no-card path
 * (rewriteClaimWithoutCard) both ask this one function, so a phrasing caught in
 * one is caught in the other.
 *
 * Three English shapes, by how much the sentence itself proves it is a claim:
 *   1. First person: "I've / I have / I just / I went ahead and / I <verb>ed".
 *      Always a claim: the assistant is saying it did something.
 *   2. Bare opener: "Logged £12…", "Created a Jacket goal…", "Done." Always a
 *      claim when the verb is followed by what it acted on (or nothing).
 *   3. Passive / stative: "<thing> (is / has been)? <logged|set up|ready|live…>".
 *      Only on a turn with an action in play (a card, a dropped proposal, a
 *      change ask): elsewhere "your rent is set up as a bill" is a fact.
 *      Not a claim when its subject is a person ("You logged £5 yesterday"),
 *      when it is negated or future ("it'll be logged", "nothing's logged
 *      yet"), when it hangs on confirming ("Once you confirm, it's logged"),
 *      or when it is about the past ("logged yesterday", "last week").
 *
 * Non-English: first-person perfect and common passive completion forms for
 * es, fr, de, it, nl, tr and ar, checked on every turn (they never match
 * English text). These are lexical and narrower than the English set:
 * negation is handled for the common forms only, and there is no
 * history/conditional exemption.
 */

// Write verbs in their past form. "added up", "set aside/out", "put together" are not writes.
const PAST_WRITE_VERBS = String.raw`deleted|removed|updated|changed|created|added(?!\s+up)|logged|saved|recorded|corrected|adjusted|edited|moved|transferred|topped\s+up|cleared|fixed|sorted|amended|tracked|booked|entered|filed|jotted(?:\s+down)?|noted\s+down|scheduled|queued(?:\s+up)?|set(?!\s+(?:out|aside|off|about))|put(?!\s+together)|planned(?=\s+(?:[£$€₦]|\d|it\b|that\b|this\b|tonight\b|today\b|tomorrow\b))|made(?=\s+(?:you\s+|it\s+|that\s+)?(?:(?:a|an|the|your|that|this)\s+)?(?:new\s+)?(?:[\w'’£$€₦.-]+\s+){0,3}?(?:goal|pot|budget|entry|expense|transaction|record|bill)s?\b)`;

const FIRST_PERSON_RE = new RegExp(
    String.raw`\b(?:i'?ve|i\s+have|we'?ve|we\s+have|i|we)\s+(?:(?:just|now|already|also|quickly|gone\s+ahead\s+and|went\s+ahead\s+and|got\s+(?:it|that|this|those|them)\s+)\s*)*(?:${PAST_WRITE_VERBS})\b`,
    'i',
);

/** Passive form after a first person: "I've got those three logged", "I have it saved". */
const FIRST_PERSON_GOT_RE = /\b(?:i'?ve|i\s+have)\s+(?:got\s+)?(?:it|that|this|those|them|(?:those|these)\s+\w+)\s+(?:all\s+)?(?:logged|added|saved|recorded|tracked|booked|set\s+up|sorted)\b/i;

/** "has been logged", "were created": a claim on any turn. */
const PERFECT_PASSIVE_RE = /\b(?:has|have|is|was|were)\s+(?:now\s+|just\s+|already\s+)?been\s+(?:deleted|removed|updated|changed|created|added|logged|saved|recorded|corrected|adjusted|edited|moved|set(?:\s+up)?|tracked|booked|entered|made)\b/i;

/** "done and dusted", "got those logged for you". */
const FIXED_CLAIM_RE = /\b(?:all done|logged it|done and dusted|done and done)\b|\b(?:logged|added|saved|recorded|tracked)\s+for\s+you\b/i;

/** Fillers a bare claim can open with: "Got it — logged.", "Okay, done." */
const OPENER = String.raw`(?:(?:got\s+it|ok(?:ay)?|sure|right|nice|perfect|great|cool|boom|lovely|there\s+you\s+go|all\s+set|no\s+wahala|sorted|done)\s*[,!.:;—–-]+\s*)?`;

/** What follows a bare opener verb when it is a claim: an amount, an object, or the end. */
const BARE_FOLLOW = String.raw`(?=\s*(?:$|[.!,:;—–-]|[£$€₦]|\d|(?:it|that|this|those|them|these|your|the|a|an|for|to|in|under|as|you|and|today|now)\b))`;

const BARE_OPENER_RE = new RegExp(
    String.raw`^\s*${OPENER}(?:all\s+)?(?:logged|added(?!\s+up)|tracked|booked|recorded|saved|created|made|updated|deleted|removed|changed|corrected|fixed|amended|edited|entered|done|sorted(?=\s*(?:$|[.!]))|noted(?=\s*:?\s*[£$€₦\d]))\b${BARE_FOLLOW}`,
    'i',
);

// ── Passive / stative (action turns only) ────────────────────────────────────

/** Words that end the subject noun phrase: people, modals, negation, condition, future. */
const NP_STOP = String.raw`(?:i|i'?m|i'?ll|i'?d|you|you'?re|you'?ve|you'?ll|you'?d|we|we'?re|we'?ll|they|they'?re|they'?ll|he|she|it'?ll|that'?ll|will|would|can|could|should|might|may|must|to|be|been|being|not|never|no|nothing|nothing'?s|none|once|when|whenever|if|after|until|before|as|soon|isn'?t|aren'?t|wasn'?t|weren'?t|haven'?t|hasn'?t|won'?t|can'?t|don'?t|doesn'?t|didn'?t|get|gets|getting|let|let'?s|needs?|want|wants|tap|press|confirm|check)`;
const NP_TOKEN = String.raw`(?!${NP_STOP}\b)[\w£$€₦.,'’-]+`;

/** A participle or state that says the change took effect. */
const DONE_STATE = String.raw`(?:logged|added|tracked|booked|recorded|saved|created|set\s+up|made|done|sorted(?:\s+out)?|updated|changed|corrected|deleted|removed|entered|taken\s+care\s+of|squared\s+away|locked\s+in|good\s+to\s+go|on\s+the\s+books|in\s+the\s+books|in\s+there|in\s+(?:your|the)\s+(?:activity|list|records?|history|log|books|app|system|expenses|spending|goals?|pots?)|on\s+(?:your|the)\s+(?:list|records?|activity|history|log|books)|live|ready(?:\s+to\s+go)?)`;

const CLAUSE_START = String.raw`(?:^|[,;:—–]\s*|\s-\s|\band\s+|\bso\s+)\s*`;
/** "<thing> is / has been / got (now) <done-state>": "Your Jacket goal is set up", "the goal is live". */
const COPULA_STATE_RE = new RegExp(
    String.raw`${CLAUSE_START}(?:${NP_TOKEN}\s+){0,5}?(?:is|are|'s|has\s+been|have\s+been|was|were|got|gets)\s+(?:(?:now|all|already|officially|safely|properly|just)\s+)*${DONE_STATE}\b`,
    'i',
);
/**
 * "<thing> <participle>": "Lunch logged.", "£12 tracked", "Jacket goal created." At least one
 * word before the participle, so an imperative ("Set up a budget in Weekly Budgets") is not a claim.
 */
const NOUN_PARTICIPLE_RE = new RegExp(
    String.raw`${CLAUSE_START}(?:${NP_TOKEN}\s+){1,5}?(?:(?:now|all|already)\s+)?(?:logged|added(?!\s+up)|tracked|booked|recorded|saved|created|set\s+up|made|done|sorted|updated|corrected|deleted|removed|entered)\b`,
    'i',
);
/** "it's logged", "that's set up", "your goal's ready" (the copula is glued on). */
const GLUED_COPULA_RE = new RegExp(String.raw`${CLAUSE_START}(?:${NP_TOKEN}\s+){0,4}?(?!${NP_STOP}\b)[\w£$€₦’-]+'s\s+(?:(?:now|all|already|officially)\s+)*${DONE_STATE}\b`, 'i');

/** "You're all set", "That's in.", "your balance is now £500", "now shows". */
const STATE_RE = /\byou'?re\s+all\s+set\b|\b(?:it'?s|it\s+is|that'?s|that\s+is|they'?re|they\s+are|(?:your|the)\s+(?:[\w£$€₦.,'-]+\s+){1,4}?(?:is|are|'s))\s+(?:now\s+|all\s+|safely\s+)?(?:in\s+(?:your|the)\s+(?:activity|list|records?|history|log|books|app|system|expenses|spending)|on\s+(?:your|the)\s+(?:list|records?|activity|history|log|books)|in(?=\s*[.!]?\s*$))|\b(?:is|are|'s)\s+now\s+(?:set\s+to\s+|at\s+|showing\s+)?(?:[£$€₦]\s?-?\d|-?\s?[£$€₦]?\d)|\bnow\s+(?:shows?|reads?|says)\b/i;

/** "ready" that is about the card, not the record: "ready for you to confirm", "ready when you are". */
const READY_FOR_CARD_RE = /\bready\b[^.!?]*\b(?:confirm|tap|card|check|when\s+you|whenever|once\s+you|below)\b/i;
/** The change hangs on confirming: "Once you confirm, it's logged", "When you tap Confirm it's added". */
const CONDITIONAL_RE = /\b(?:once|when|whenever|after|as\s+soon\s+as|if|until)\b[^.!?]{0,60}\b(?:you|confirm|tap|it'?s\s+confirmed)\b|\b(?:tap|press|hit|confirm)\b[^.!?]{0,40}\b(?:and|then)\b/i;
/** About what already happened before this turn: "You logged £5 yesterday", "added last week". */
const PAST_TIME_RE = /\b(?:yesterday|last\s+(?:week|month|night|time|year|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|ago|earlier\s+(?:this|today|in)|previously|(?:on|from)\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|from\s+(?:yesterday|last\b)|in\s+(?:january|february|march|april|may|june|july|august|september|october|november|december)|so\s+far\s+this)\b/i;

// ── Other languages ──────────────────────────────────────────────────────────

const NON_ENGLISH_CLAIM_RES: readonly RegExp[] = [
    // es
    /(?<!\bno\s)\b(?:he|hemos|ya\s+he)\s+(?:registrado|añadido|agregado|anotado|apuntado|creado|guardado|eliminado|borrado|actualizado)(?![\p{L}])/iu,
    /(?<!\bno\s)(?<![\p{L}])(?:ya\s+)?(?:está|están|quedó|quedaron|queda|ha\s+sido)\s+(?:registrad[oa]s?|añadid[oa]s?|agregad[oa]s?|anotad[oa]s?|cread[oa]s?|guardad[oa]s?)(?![\p{L}])/iu,
    /^\s*(?:¡\s*)?(?:listo|hecho)\s*[.!,]/iu,
    // fr ("je n'ai pas" never matches "j'ai")
    /\bj['’]ai\s+(?:bien\s+)?(?:enregistré|ajouté|noté|créé|sauvegardé|supprimé|mis\s+à\s+jour)(?![\p{L}])/iu,
    /\b(?:c['’]est|est|a\s+été|sont)\s+(?:bien\s+)?(?:enregistrée?s?|ajoutée?s?|notée?s?|créée?s?)(?![\p{L}])/iu,
    /^\s*c['’]est\s+fait\b/iu,
    // de
    /\b(?:ich\s+habe|hab['’]?)\b(?:(?!nicht|kein)[^.!?]){0,40}(?<![\p{L}])(?:eingetragen|hinzugefügt|erfasst|gespeichert|erstellt|angelegt|notiert|gelöscht)(?![\p{L}])/iu,
    /\b(?:ist|wurde|sind|wurden)\s+(?:jetzt\s+|schon\s+)?(?:eingetragen|hinzugefügt|erfasst|gespeichert|erstellt|angelegt)(?![\p{L}])/iu,
    /^\s*erledigt\b/iu,
    // it
    /(?<!\bnon\s)\bho\s+(?:già\s+)?(?:registrato|aggiunto|segnato|creato|salvato|annotato|eliminato)(?![\p{L}])/iu,
    /(?<!\bnon\s)(?<![\p{L}])(?:è|sono)\s+(?:stat[oaie]\s+)?(?:registrat[oaie]|aggiunt[oaie]|creat[oaie]|salvat[oaie])(?![\p{L}])/iu,
    /^\s*fatto\s*[.!,]/iu,
    // nl
    /\bik\s+heb\b(?:(?!niet|geen)[^.!?]){0,40}(?<![\p{L}])(?:toegevoegd|geregistreerd|genoteerd|aangemaakt|opgeslagen|ingevoerd|bijgehouden|verwijderd)(?![\p{L}])/iu,
    /\b(?:is|zijn)\s+(?:nu\s+)?(?:toegevoegd|geregistreerd|genoteerd|aangemaakt|opgeslagen|ingevoerd)(?![\p{L}])/iu,
    // tr (negatives use a different stem: "kaydetmedim")
    /(?<![\p{L}])(?:kaydettim|ekledim|oluşturdum|not\s+ettim|kaydedildi|eklendi|oluşturuldu|kaydettik|ekledik)(?![\p{L}])/iu,
    // ar ("لم أسجل" uses the present stem and never matches). Whole words, with an optional "و/ف" in
    // front and an object pronoun after: "حفظت" is also inside "محفظتك" ("your wallet").
    /(?<!\p{L})[وف]?(?:سجّلت|سجلت|أضفت|اضفت|أنشأت|انشأت|حفظت)(?:ه|ها|هم|هما)?(?!\p{L})|(?<!\p{L})(?:تمّ?\s+(?:تسجيل|إضافة|اضافة|إنشاء|انشاء|حفظ)|تمّت\s+(?:إضافة|اضافة)|تمت\s+(?:إضافة|اضافة))/u,
];

/** Joint effort in conversation: "we sorted it out together", "we figured it out", "we got there". */
const WE_IDIOM_RE = /^(?:[^.!?]*\s)?we(?:['’]ve| have)?\s+(?:(?:finally|really|properly|just)\s+)?(?:sorted|figured|worked|thought)\s+(?:it|this|that|things|that one)(?:\s+all)?\s+(?:out|through)\b(?:\s+together)?|^(?:[^.!?]*\s)?we\s+got\s+there\b/i;
/** The idiom does claim an app change when it names one ("we've sorted out your budget", "… logged it"). */
const APP_OBJECT_RE = /\b(?:log(?:ged)?|added|saved|budget|goal|pot|transaction|expense|payment|card|account|app|reminder|plan(?:ned)?|set up)\b/i;

/**
 * The change hangs on the user confirming ("When you tap Confirm, it's added").
 * A passive or state sentence like that describes the card, it does not claim.
 */
export function isConditionalOnConfirm(sentence: string): boolean {
    return CONDITIONAL_RE.test(sentence);
}

export interface SuccessClaimContext {
    /** An app change is in play this turn (a card, a dropped proposal, a change ask). */
    actionTurn: boolean;
}

/**
 * True when the sentence says a change in the app already happened. One
 * sentence at a time: the exemptions (conditional, past time) apply to the
 * sentence they are in.
 */
export function isSuccessClaimSentence(sentence: string, ctx: SuccessClaimContext): boolean {
    const s = sentence.trim();
    if (!s) return false;
    // "We've sorted it out together" after a thank-you is the conversation, not an app change (final
    // evaluation, 29 Oct). "I've sorted it" still claims one.
    if (WE_IDIOM_RE.test(s) && !APP_OBJECT_RE.test(s)) return false;
    if (FIRST_PERSON_RE.test(s) || FIRST_PERSON_GOT_RE.test(s) || PERFECT_PASSIVE_RE.test(s) || FIXED_CLAIM_RE.test(s) || BARE_OPENER_RE.test(s)) return true;
    if (NON_ENGLISH_CLAIM_RES.some((re) => re.test(s))) return true;
    if (!ctx.actionTurn) return false;
    if (isConditionalOnConfirm(s)) return false;
    if (STATE_RE.test(s)) return true;
    const passive = (t: string) => COPULA_STATE_RE.test(t) || NOUN_PARTICIPLE_RE.test(t) || GLUED_COPULA_RE.test(t);
    if (!passive(s)) return false;
    if (PAST_TIME_RE.test(s)) return false;
    // "ready" / "ready to go" about the card itself is a pointer, not a claim.
    const withoutCardReady = READY_FOR_CARD_RE.test(s) ? s.replace(/\bready(?:\s+to\s+go)?\b/gi, 'pending') : s;
    return passive(withoutCardReady);
}

/**
 * With a card on screen, the friendliest fix for "I've logged £12" is "I've
 * prepared £12": the card is prepared, not saved. Returns the reworded
 * sentence; the caller re-checks it and drops it if it still claims.
 */
export function softenedClaimSentence(sentence: string): string {
    return sentence
        .replace(/^\s*(?:all done|done and done|done)\s*[,.!:;—–-]+\s*/i, '')
        .replace(/\b(i'?ve|i have)\s+(?:just\s+|now\s+|already\s+|gone\s+ahead\s+and\s+)*(?:deleted|removed|updated|changed|created|added(?!\s+up)|logged|saved|recorded|corrected|adjusted|edited|moved|fixed|sorted|amended|planned|set up|set|queued|lined up|teed up|tracked|booked|entered|made)\b/gi, (_m, who: string) => `${who} prepared`)
        .replace(/\b(?:logged|added|saved|recorded|set|tracked)( for you)\b/gi, (_m, tail: string) => `ready${tail}`);
}
