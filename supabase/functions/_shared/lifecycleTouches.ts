// ============================================================================
// Lifecycle push/email touch catalog + scheduling logic (growth plan §6)
// ============================================================================
// PURE, dependency-free TypeScript — NO Deno globals, NO remote imports — so it
// can be imported by BOTH the `lifecycle-push` edge function (Deno) AND the jest
// unit suite (`__tests__/lifecyclePush.test.ts`). Keep it that way: anything
// that touches Deno.env / fetch / Supabase belongs in the edge function, not
// here.
//
// The lifecycle sequence is a server-driven D0–D14 onboarding + win-back drip
// layered on the EXISTING Expo-Push + pg_cron stack (the same pipeline the
// notify-* functions already use). Each "touch" is windowed by ACCOUNT AGE (not
// a fixed calendar instant) so that:
//   • new infra rollout does NOT backfill the whole sequence to existing users
//     — a user only ever matches touches whose [minAgeHours, maxAgeHours) window
//     currently contains their age, so a 10-day-old account only gets the D8–D14
//     win-back, never the first-days touches.
//   • there is no per-user timezone dependency (we don't store one). The edge
//     function additionally gates time-sensitive sends to a daytime UTC window
//     so nobody gets a 3am ping; the wide windows guarantee a daytime slot.
//
// DAYS 0–7 PUSH = HABIT ONLY, ZERO PROMO (per the growth plan). Trial /
// conversion messaging lives in the EMAIL arm (softer channel) and in WS3's
// paywall nudges — never in the push drip's first week.
//
// QUIET FIRST DAYS (UK activation, 2026-09): nothing is pushed in the first
// ~20 hours. The only first-days push is d1_log, sent in a morning slot so
// "yesterday" is true and it never stacks with the 8:30pm logging reminder.
// ============================================================================

export type LifecycleChannel = 'push' | 'email';

/**
 * A condition that must hold for a touch to be eligible for a given user.
 * no_expense / has_expense read CohortUser.has_expense with a strict
 * comparison, so both fail closed while the cohort does not return the column.
 */
export type TouchRequirement = 'not_activated' | 'not_pro' | 'has_email' | 'no_expense' | 'has_expense';

/**
 * Where a tapped push should land the user (mapped to routes client-side).
 * 'log' = the log-entry target (scanner or quick add); builds that predate it
 * fall through to the dashboard.
 */
export type LifecycleTarget = 'dashboard' | 'atlas' | 'solon' | 'audit' | 'weekly' | 'log';

export interface LifecycleTouch {
    /** Stable id — also the dedupe key in the lifecycle_messages table. */
    key: string;
    channel: LifecycleChannel;
    /** Inclusive lower bound (hours since signup). */
    minAgeHours: number;
    /** Exclusive upper bound (hours since signup). */
    maxAgeHours: number;
    /** All requirements must hold. Empty/omitted = unconditional. */
    requires?: TouchRequirement[];
    /** Push-only: deep-link target for the tap. */
    target?: LifecycleTarget;
    /**
     * Inactivity touches only — inclusive lower bound on days since last app
     * open. When set, the touch is ALSO gated on days_inactive ∈
     * [minInactiveDays, maxInactiveDays). Onboarding touches leave these unset.
     */
    minInactiveDays?: number;
    /** Exclusive upper bound on days_inactive (defaults to +∞). */
    maxInactiveDays?: number;
    /**
     * Optional UTC send slot, [start inclusive, end exclusive). When the caller
     * passes nowUtcHour, a touch whose slot does not contain it is not due.
     */
    sendHoursUtc?: [number, number];
}

/** Cohort row returned by the get_lifecycle_cohort() SQL function. */
export interface CohortUser {
    user_id: string;
    email: string | null;
    language: string | null;
    full_name: string | null;
    nickname: string | null;
    currency_symbol: string | null;
    is_pro: boolean;
    has_push: boolean;
    activated: boolean;
    account_age_hours: number;
    /**
     * Whole + fractional days since the user last opened the app (from
     * profiles.last_active_at only — NULL reads as 0, not dormant). Drives the
     * inactivity win-back ladder. Onboarding drip uses account_age_hours instead.
     */
    days_inactive: number;
    /**
     * True when the user has logged at least one real expense
     * (public.is_real_expense). Optional: the cohort only returns it once
     * migration 20260923100300 is applied; until then it is undefined and every
     * no_expense / has_expense touch stays off.
     */
    has_expense?: boolean;
}

// ─── Touch catalog ──────────────────────────────────────────────────────────
// Ordered earliest→latest. The edge function sends at most ONE push per user per
// run (the first eligible, unsent touch), so the ordering here IS the priority.
//
// Hxx in comments = approximate day. Windows are deliberately wide (≥24h) so the
// hourly cron + daytime gate always finds a slot inside the window.

export const PUSH_TOUCHES: LifecycleTouch[] = [
    // D1 morning — nothing logged yet: ask for yesterday's spending. 08:00–10:59
    // UTC only, so "yesterday" is true for a UK user and it never lands next to
    // the 8:30pm logging reminder. The 24h window always contains that slot.
    { key: 'd1_log', channel: 'push', minAgeHours: 20, maxAgeHours: 44, requires: ['no_expense'], target: 'log', sendHoursUtc: [8, 11] },
    // D1 — the Strategic Audit is ready (only once there is spending to audit).
    { key: 'd1_audit', channel: 'push', minAgeHours: 24, maxAgeHours: 48, requires: ['has_expense'], target: 'audit' },
    // D6–7 — the weekly money check-in (strongest week-1 habit hook).
    { key: 'd6_checkin', channel: 'push', minAgeHours: 132, maxAgeHours: 168, target: 'weekly' },
    // D8–D14 — dormant win-back.
    { key: 'd8_winback', channel: 'push', minAgeHours: 192, maxAgeHours: 360, target: 'atlas' },
];

// ─── Inactivity win-back ladder (days_inactive-keyed) ────────────────────────
// "Don't give up on your budget" re-engagement nudges for ESTABLISHED users who
// have gone quiet. Unlike PUSH_TOUCHES (keyed on account age), these key on
// days_inactive. They are GATED: selectDueTouches only considers them when
// opts.includeInactivity is true (the edge fn passes its INACTIVITY_PUSH_ENABLED
// env), and the cohort SQL only returns dormant users when p_include_dormant.
//
//   • Account-age FLOOR of 18 days (432h) — the onboarding drip covers age < 18d,
//     so the two never overlap and a still-onboarding user is never double-served.
//   • Bands are mutually EXCLUSIVE, so at most one rung is ever due for a user.
//   • The 21d rung stops at 120 days (matches the cohort's dormancy ceiling) so
//     long-churned accounts aren't pinged forever.
//   • Re-arms PER EPISODE: the trg_clear_inactivity_claims trigger wipes these
//     claims when the user re-opens the app, so a later lapse fires the ladder
//     again (lifecycle_messages dedupe alone would fire it once per lifetime).
const INACTIVITY_AGE_FLOOR_HOURS = 18 * 24; // 432 — strictly after onboarding
const INACTIVITY_AGE_CEILING_HOURS = 100 * 365 * 24; // effectively +∞ on age

export const INACTIVITY_TOUCHES: LifecycleTouch[] = [
    { key: 'inactive_2d', channel: 'push', minAgeHours: INACTIVITY_AGE_FLOOR_HOURS, maxAgeHours: INACTIVITY_AGE_CEILING_HOURS, minInactiveDays: 2, maxInactiveDays: 7, target: 'dashboard' },
    { key: 'inactive_7d', channel: 'push', minAgeHours: INACTIVITY_AGE_FLOOR_HOURS, maxAgeHours: INACTIVITY_AGE_CEILING_HOURS, minInactiveDays: 7, maxInactiveDays: 21, target: 'dashboard' },
    { key: 'inactive_21d', channel: 'push', minAgeHours: INACTIVITY_AGE_FLOOR_HOURS, maxAgeHours: INACTIVITY_AGE_CEILING_HOURS, minInactiveDays: 21, maxInactiveDays: 120, target: 'audit' },
];

// The welcome is NOT here: send-account-email's trigger welcome
// (`email:welcome`) is the only one, and it is exempt from the marketing cap.
export const EMAIL_TOUCHES: LifecycleTouch[] = [
    // D3 — nothing logged yet: the one ask that matters.
    { key: 'email_d3_no_log', channel: 'email', minAgeHours: 68, maxAgeHours: 96, requires: ['has_email', 'no_expense'] },
    // D3 trial conversion (the ONE promo in the first week — email only, free
    // users who are already logging).
    { key: 'email_d3_trial', channel: 'email', minAgeHours: 68, maxAgeHours: 96, requires: ['has_email', 'not_pro', 'has_expense'] },
    // D7 habit + invite-a-friend.
    { key: 'email_d7_invite', channel: 'email', minAgeHours: 168, maxAgeHours: 216, requires: ['has_email'] },
    // D14 win-back (still not activated).
    { key: 'email_d14_winback', channel: 'email', minAgeHours: 336, maxAgeHours: 420, requires: ['has_email', 'not_activated'] },
];

export const ALL_TOUCHES: LifecycleTouch[] = [...PUSH_TOUCHES, ...EMAIL_TOUCHES];

// ─── Eligibility ─────────────────────────────────────────────────────────────

function meetsRequirements(touch: LifecycleTouch, user: CohortUser): boolean {
    for (const req of touch.requires ?? []) {
        if (req === 'not_activated' && user.activated) return false;
        if (req === 'not_pro' && user.is_pro) return false;
        if (req === 'has_email' && !user.email) return false;
        // Strict comparisons: undefined (column not yet returned) fails both.
        if (req === 'no_expense' && user.has_expense !== false) return false;
        if (req === 'has_expense' && user.has_expense !== true) return false;
    }
    return true;
}

function inSendSlot(touch: LifecycleTouch, nowUtcHour: number | undefined): boolean {
    if (!touch.sendHoursUtc || typeof nowUtcHour !== 'number') return true;
    const [start, end] = touch.sendHoursUtc;
    return nowUtcHour >= start && nowUtcHour < end;
}

function inWindow(touch: LifecycleTouch, ageHours: number): boolean {
    return ageHours >= touch.minAgeHours && ageHours < touch.maxAgeHours;
}

/**
 * Inactivity gate. Onboarding touches (no minInactiveDays) always pass; an
 * inactivity touch passes only when days_inactive is inside its exclusive band.
 */
function inInactivityBand(touch: LifecycleTouch, daysInactive: number): boolean {
    if (touch.minInactiveDays === undefined) return true;
    const max = touch.maxInactiveDays ?? Infinity;
    return daysInactive >= touch.minInactiveDays && daysInactive < max;
}

export interface SelectOptions {
    channel: LifecycleChannel;
    /** Touch keys already recorded as sent for this user+channel. */
    sentKeys?: ReadonlySet<string> | string[];
    /**
     * Current UTC hour (0–23). Push is gated to a daytime window so we never
     * fire at an antisocial hour for the UK/EU-heavy base. Pass for push;
     * email callers omit it (email is hour-insensitive). When given, it also
     * drops any touch whose sendHoursUtc slot does not contain it.
     */
    nowUtcHour?: number;
    /**
     * Push only — include the inactivity win-back ladder (INACTIVITY_TOUCHES) in
     * the candidate set. The edge fn passes its INACTIVITY_PUSH_ENABLED flag.
     * Default false keeps the onboarding-only behaviour unchanged.
     */
    includeInactivity?: boolean;
}

/** Daytime gate for push: 08:00–20:59 UTC covers UK/EU daytime. */
export const PUSH_SEND_HOUR_START = 8;
export const PUSH_SEND_HOUR_END = 21; // exclusive

export function isPushSendableHour(utcHour: number): boolean {
    return utcHour >= PUSH_SEND_HOUR_START && utcHour < PUSH_SEND_HOUR_END;
}

/**
 * Returns the ordered list of touches that are DUE for `user` on `channel` right
 * now: age inside the touch window, all requirements met, and not already sent.
 * Push callers should send only the FIRST element (one push per run); email
 * callers may send all returned (windows make multi-email-per-run rare).
 *
 * Pure + deterministic — the unit suite pins this contract.
 */
export function selectDueTouches(user: CohortUser, opts: SelectOptions): LifecycleTouch[] {
    const sent = opts.sentKeys instanceof Set
        ? opts.sentKeys
        : new Set(opts.sentKeys ?? []);

    // Push respects the daytime gate; email does not.
    if (opts.channel === 'push' && typeof opts.nowUtcHour === 'number' && !isPushSendableHour(opts.nowUtcHour)) {
        return [];
    }

    const catalog = opts.channel === 'push'
        ? (opts.includeInactivity ? [...PUSH_TOUCHES, ...INACTIVITY_TOUCHES] : PUSH_TOUCHES)
        : EMAIL_TOUCHES;
    return catalog.filter((touch) =>
        !sent.has(touch.key) &&
        inWindow(touch, user.account_age_hours) &&
        inInactivityBand(touch, user.days_inactive) &&
        inSendSlot(touch, opts.nowUtcHour) &&
        meetsRequirements(touch, user)
    );
}

// ─── Copy ────────────────────────────────────────────────────────────────────
// English is authoritative. Other locales fall back to English per-key until the
// localized catalog is filled (see the localization pass). Keep brand names
// "Atlas" / "Stash" / "Solon" untranslated.

export interface PushCopy {
    title: string;
    body: string;
}

export interface EmailCopy {
    subject: string;
    heading: string;
    /** Body paragraphs (plain text; the edge function wraps them in HTML). */
    body: string[];
    cta: string;
}

/** Substitution vars available to copy. `{name}` resolves to the friendly name. */
export interface CopyVars {
    name: string;
}

type PushCatalog = Record<string, Record<string, PushCopy>>;
type EmailCatalog = Record<string, Record<string, EmailCopy>>;

// English copy. `{name}` is interpolated at render time.
const PUSH_COPY_EN: Record<string, PushCopy> = {
    d1_log: {
        title: 'Takes 10 seconds',
        body: "Log yesterday's spending.",
    },
    d1_audit: {
        title: 'Your Strategic Audit is ready',
        body: 'Atlas crunched your numbers into a money health score. See what stood out.',
    },
    d6_checkin: {
        title: 'Your weekly money check-in is ready',
        body: 'See how this week went and plan the next in under a minute.',
    },
    d8_winback: {
        title: 'Atlas spotted a couple of things',
        body: "It's been a few days. Atlas looked over your spending — come see what it found.",
    },
    // Inactivity win-back ladder (gated behind INACTIVITY_PUSH_ENABLED).
    inactive_2d: {
        title: "Don't give up on your budget",
        body: "You've got this. A 30-second check-in keeps your money on track — pick up right where you left off.",
    },
    inactive_7d: {
        title: 'Your money team is still here',
        body: "It's been a week — no judgement. One tap and Atlas helps you pick things back up.",
    },
    inactive_21d: {
        title: "Your budget's waiting for you",
        body: "It's been a few weeks. Atlas looked over your spending — come see where you stand and start fresh.",
    },
};

const EMAIL_COPY_EN: Record<string, EmailCopy> = {
    email_d3_no_log: {
        subject: "We noticed you haven't logged anything yet",
        heading: 'Your first log takes 10 seconds',
        body: [
            'Type what you spent, or screenshot your banking app. Stash turns it into how much you have a day.',
        ],
        cta: "Log today's spending",
    },
    email_d3_trial: {
        subject: 'Your Stash Pro trial — here\'s what you\'d unlock',
        heading: '{name}, here\'s what Pro adds',
        body: [
            'Your free Strategic Audit gave you a money health score. Stash Pro turns that into an everyday team: unlimited Atlas chats, Solon voice calls whenever you want, and deeper audits.',
            'Start your free trial and keep your AI money team on call.',
        ],
        cta: 'Start free trial',
    },
    email_d7_invite: {
        subject: 'One week in — keep the momentum (and bring a friend)',
        heading: 'Nice work this week, {name}',
        body: [
            "You've started building a money habit — the hardest part. Keep your weekly check-in going and you'll see the difference within a month.",
            'Saving is more fun with someone. Invite a friend to a shared goal and you both get two weeks of Pro.',
        ],
        cta: 'Invite a friend',
    },
    email_d14_winback: {
        subject: 'Atlas noticed a few things in your spending',
        heading: 'Still here for you, {name}',
        body: [
            "It's been a couple of weeks. Atlas looked over your spending and flagged a few things worth a glance.",
            'It only takes a minute to catch back up — your money team is ready when you are.',
        ],
        cta: 'See what Atlas found',
    },
};

// ─── Localized catalogs (added 2026-06-15) ─────────────────────────────────
// es/fr/de/it/nl/tr/ar, produced by per-language native localizers. English
// stays authoritative — getPushCopy/getEmailCopy fall back to `en` for any
// locale or key not present here. Embedded as raw JSON (String.raw preserves
// the \" escapes) so the translated strings live verbatim with no TS
// re-escaping. Brand names Atlas/Stash/Solon kept Latin (Solon → سولون in
// Arabic); the {name} placeholder and emoji are preserved.
const LOCALIZED = JSON.parse(String.raw`{
"es": {
"push": {
"d1_audit": {"title":"Tu Strategic Audit ya está listo","body":"Atlas analizó tus números y los convirtió en una puntuación de salud financiera. Mira lo que destacó."},
"d6_checkin": {"title":"Tu repaso semanal de finanzas está listo","body":"Mira cómo fue esta semana y planifica la próxima en menos de un minuto."},
"d8_winback": {"title":"Atlas detectó un par de cosas","body":"Han pasado unos días. Atlas revisó tus gastos: ven a ver lo que encontró."}
},
"email": {
"email_d3_trial": {"subject":"Tu prueba de Stash Pro: esto es lo que desbloquearías","heading":"{name}, esto es lo que añade Pro","body":["Tu Strategic Audit gratuito te dio una puntuación de salud financiera. Stash Pro lo convierte en un equipo para el día a día: chats ilimitados con Atlas, llamadas de voz con Solon cuando quieras y auditorías más profundas.","Empieza tu prueba gratis y mantén a tu equipo de finanzas con IA siempre disponible."],"cta":"Empezar prueba gratis"},
"email_d7_invite": {"subject":"Una semana ya: mantén el ritmo (y trae a alguien)","heading":"Buen trabajo esta semana, {name}","body":["Has empezado a crear un hábito con tu dinero, que es lo más difícil. Sigue con tu repaso semanal y verás la diferencia en menos de un mes.","Ahorrar es más divertido en compañía. Invita a alguien a una meta compartida y ambos conseguís 14 días de Pro."],"cta":"Invitar a alguien"},
"email_d14_winback": {"subject":"Atlas notó algunas cosas en tus gastos","heading":"Seguimos aquí para ti, {name}","body":["Han pasado un par de semanas. Atlas revisó tus gastos y marcó algunas cosas que vale la pena mirar.","Solo te lleva un minuto ponerte al día: tu equipo de finanzas está listo cuando tú lo estés."],"cta":"Ver lo que encontró Atlas"}
}
},
"fr": {
"push": {
"d1_audit": {"title":"Ton Strategic Audit est prêt","body":"Atlas a passé tes chiffres au crible pour en tirer un score de santé financière. Découvre ce qui ressort."},
"d6_checkin": {"title":"Ton point argent de la semaine est prêt","body":"Vois comment s'est passée la semaine et prépare la suivante en moins d'une minute."},
"d8_winback": {"title":"Atlas a repéré deux ou trois choses","body":"Ça fait quelques jours. Atlas a jeté un œil à tes dépenses — viens voir ce qu'il a trouvé."}
},
"email": {
"email_d3_trial": {"subject":"Ton essai Stash Pro — voici ce que tu débloquerais","heading":"{name}, voici ce que Pro ajoute","body":["Ton Strategic Audit gratuit t'a donné un score de santé financière. Stash Pro en fait une équipe du quotidien : discussions illimitées avec Atlas, appels vocaux avec Solon quand tu veux, et des audits plus poussés.","Lance ton essai gratuit et garde ton équipe argent IA à portée de main."],"cta":"Démarrer l'essai gratuit"},
"email_d7_invite": {"subject":"Une semaine déjà — garde le rythme (et amène un ami)","heading":"Beau travail cette semaine, {name}","body":["Tu as commencé à prendre une bonne habitude avec ton argent — le plus dur. Continue ton point hebdo et tu verras la différence en moins d'un mois.","Économiser, c'est plus sympa à deux. Invite un ami sur un objectif commun et vous gagnez chacun deux semaines de Pro."],"cta":"Inviter un ami"},
"email_d14_winback": {"subject":"Atlas a remarqué quelques détails dans tes dépenses","heading":"Toujours là pour toi, {name}","body":["Ça fait deux ou trois semaines. Atlas a jeté un œil à tes dépenses et a signalé quelques points qui méritent un coup d'œil.","Ça ne prend qu'une minute pour te remettre à jour — ton équipe argent est prête dès que tu l'es."],"cta":"Voir ce qu'Atlas a trouvé"}
}
},
"de": {
"push": {
"d1_audit": {"title":"Dein Strategic Audit ist fertig","body":"Atlas hat deine Zahlen zu einem Score für deine finanzielle Gesundheit verarbeitet. Schau, was aufgefallen ist."},
"d6_checkin": {"title":"Dein wöchentlicher Geld-Check-in ist da","body":"Schau, wie deine Woche lief, und plan die nächste in unter einer Minute."},
"d8_winback": {"title":"Atlas ist ein paar Sachen aufgefallen","body":"Es ist ein paar Tage her. Atlas hat sich deine Ausgaben angeschaut — komm vorbei und sieh, was dabei rauskam."}
},
"email": {
"email_d3_trial": {"subject":"Deine Stash Pro-Testphase — das schaltest du frei","heading":"{name}, das bringt dir Pro","body":["Dein kostenloses Strategic Audit hat dir einen Score für deine finanzielle Gesundheit gegeben. Stash Pro macht daraus ein Team für jeden Tag: unbegrenzte Atlas-Chats, Solon-Anrufe, wann immer du willst, und tiefere Audits.","Starte deine kostenlose Testphase und halt dein KI-Geldteam in Bereitschaft."],"cta":"Kostenlose Testphase starten"},
"email_d7_invite": {"subject":"Eine Woche geschafft — bleib dran (und bring jemanden mit)","heading":"Stark gemacht diese Woche, {name}","body":["Du hast angefangen, eine Geld-Gewohnheit aufzubauen — der schwerste Teil. Bleib bei deinem wöchentlichen Check-in dran, und du siehst den Unterschied schon innerhalb eines Monats.","Sparen macht zu zweit mehr Spaß. Lad jemanden zu einem gemeinsamen Ziel ein, und ihr bekommt beide 14 Tage Pro."],"cta":"Jemanden einladen"},
"email_d14_winback": {"subject":"Atlas ist bei deinen Ausgaben einiges aufgefallen","heading":"Immer noch für dich da, {name}","body":["Es sind ein paar Wochen vergangen. Atlas hat sich deine Ausgaben angeschaut und ein paar Dinge markiert, die einen Blick wert sind.","Es dauert nur eine Minute, um wieder aufzuholen — dein Geldteam ist bereit, sobald du es bist."],"cta":"Ansehen, was Atlas gefunden hat"}
}
},
"it": {
"push": {
"d1_audit": {"title":"Il tuo Strategic Audit è pronto","body":"Atlas ha analizzato i tuoi numeri e li ha trasformati in un punteggio di salute finanziaria. Scopri cosa è saltato all'occhio."},
"d6_checkin": {"title":"Il tuo check-in settimanale è pronto","body":"Guarda com'è andata questa settimana e pianifica la prossima in meno di un minuto."},
"d8_winback": {"title":"Atlas ha notato un paio di cose","body":"Sono passati alcuni giorni. Atlas ha dato un'occhiata alle tue spese: vieni a vedere cosa ha trovato."}
},
"email": {
"email_d3_trial": {"subject":"La tua prova di Stash Pro: ecco cosa sbloccheresti","heading":"{name}, ecco cosa aggiunge Pro","body":["Il tuo Strategic Audit gratuito ti ha dato un punteggio di salute finanziaria. Stash Pro lo trasforma in un team di tutti i giorni: chat illimitate con Atlas, chiamate vocali con Solon quando vuoi e audit più approfonditi.","Inizia la tua prova gratuita e tieni il tuo team AI per i soldi sempre a disposizione."],"cta":"Inizia la prova gratuita"},
"email_d7_invite": {"subject":"Una settimana insieme: non mollare (e porta un amico)","heading":"Ottimo lavoro questa settimana, {name}","body":["Hai iniziato a costruire un'abitudine con i soldi, cioè la parte più difficile. Continua con il tuo check-in settimanale e vedrai la differenza nel giro di un mese.","Risparmiare è più divertente in compagnia. Invita un amico a un obiettivo condiviso e ricevete entrambi 14 giorni di Pro."],"cta":"Invita un amico"},
"email_d14_winback": {"subject":"Atlas ha notato alcune cose nelle tue spese","heading":"Siamo ancora qui per te, {name}","body":["Sono passate un paio di settimane. Atlas ha dato un'occhiata alle tue spese e ha segnalato alcune cose che vale la pena guardare.","Basta un minuto per rimetterti in pari: il tuo team per i soldi è pronto quando lo sei tu."],"cta":"Vedi cosa ha trovato Atlas"}
}
},
"nl": {
"push": {
"d1_audit": {"title":"Je Strategic Audit staat klaar","body":"Atlas heeft je cijfers omgezet in een money health score. Bekijk wat eruit sprong."},
"d6_checkin": {"title":"Je wekelijkse geldmoment staat klaar","body":"Bekijk hoe deze week ging en plan de volgende in minder dan een minuut."},
"d8_winback": {"title":"Atlas zag een paar dingen","body":"Het is een paar dagen geleden. Atlas heeft naar je uitgaven gekeken — kom kijken wat het vond."}
},
"email": {
"email_d3_trial": {"subject":"Je Stash Pro-proefperiode — dit zou je ontgrendelen","heading":"{name}, dit voegt Pro toe","body":["Je gratis Strategic Audit gaf je een money health score. Stash Pro maakt daar een dagelijks team van: onbeperkt chatten met Atlas, Solon-belgesprekken wanneer je wilt, en diepere audits.","Start je gratis proefperiode en houd je AI-geldteam paraat."],"cta":"Start gratis proefperiode"},
"email_d7_invite": {"subject":"Eén week onderweg — houd de vaart erin (en neem een vriend mee)","heading":"Goed bezig deze week, {name}","body":["Je bent begonnen met een geldgewoonte op te bouwen — het moeilijkste deel. Houd je wekelijkse geldmoment vol en je ziet binnen een maand het verschil.","Sparen is leuker samen. Nodig een vriend uit voor een gedeeld doel en jullie krijgen allebei 14 dagen Pro."],"cta":"Nodig een vriend uit"},
"email_d14_winback": {"subject":"Atlas zag een paar dingen in je uitgaven","heading":"Nog steeds voor je klaar, {name}","body":["Het is een paar weken geleden. Atlas heeft naar je uitgaven gekeken en een paar dingen aangestipt die een blik waard zijn.","Het kost maar een minuut om weer bij te zijn — je geldteam staat klaar wanneer jij dat bent."],"cta":"Bekijk wat Atlas vond"}
}
},
"tr": {
"push": {
"d1_audit": {"title":"Strategic Audit raporun hazır","body":"Atlas rakamlarını bir para sağlığı puanına dönüştürdü. Öne çıkanlara bak."},
"d6_checkin": {"title":"Haftalık para kontrolün hazır","body":"Bu haftanın nasıl geçtiğini gör ve bir dakikadan kısa sürede sonrakini planla."},
"d8_winback": {"title":"Atlas birkaç şey fark etti","body":"Birkaç gün oldu. Atlas harcamalarına göz attı — ne bulduğuna gel bak."}
},
"email": {
"email_d3_trial": {"subject":"Stash Pro denemen — neleri açacağın burada","heading":"{name}, Pro'nun eklediği şeyler burada","body":["Ücretsiz Strategic Audit'in sana bir para sağlığı puanı verdi. Stash Pro bunu her güne yayılan bir ekibe dönüştürür: sınırsız Atlas sohbeti, istediğin zaman Solon sesli aramaları ve daha derin denetimler.","Ücretsiz denemeni başlat ve AI para ekibini her an yanında tut."],"cta":"Ücretsiz denemeyi başlat"},
"email_d7_invite": {"subject":"Bir hafta doldu — ivmeni koru (ve bir arkadaşını getir)","heading":"Bu hafta harika iş, {name}","body":["Bir para alışkanlığı kurmaya başladın — en zor kısmı. Haftalık kontrolünü sürdür, bir ay içinde farkı göreceksin.","Biriyle birikim yapmak daha keyifli. Bir arkadaşını ortak bir hedefe davet et, ikiniz de 14 gün Pro kazanın."],"cta":"Bir arkadaşını davet et"},
"email_d14_winback": {"subject":"Atlas harcamalarında birkaç şey fark etti","heading":"Hâlâ senin için buradayız, {name}","body":["Birkaç hafta oldu. Atlas harcamalarına göz attı ve göz atmaya değer birkaç şeyi işaretledi.","Tekrar yakalanman sadece bir dakika sürer — para ekibin sen hazır olunca hazır."],"cta":"Atlas'ın bulduklarını gör"}
}
},
"ar": {
"push": {
"d1_audit": {"title":"تدقيقك الاستراتيجي جاهز","body":"حلّل Atlas أرقامك وحوّلها إلى درجة لصحتك المالية. شاهد أبرز ما لفت الانتباه."},
"d6_checkin": {"title":"مراجعتك المالية الأسبوعية جاهزة","body":"اطّلع على نتائج هذا الأسبوع وخطّط للأسبوع القادم في أقل من دقيقة."},
"d8_winback": {"title":"لاحظ Atlas بعض الأمور","body":"مرّت بضعة أيام. راجع Atlas مصروفاتك — تعال لترى ما وجده."}
},
"email": {
"email_d3_trial": {"subject":"تجربتك المجانية لـ Stash Pro — إليك ما ستحصل عليه","heading":"يا {name}، إليك ما يضيفه Pro","body":["منحك تدقيقك الاستراتيجي المجاني درجة لصحتك المالية. ويحوّل Stash Pro ذلك إلى فريق يرافقك كل يوم: محادثات غير محدودة مع Atlas، ومكالمات صوتية مع سولون متى شئت، وعمليات تدقيق أعمق.","ابدأ تجربتك المجانية وأبقِ فريقك المالي الذكي رهن إشارتك."],"cta":"ابدأ التجربة المجانية"},
"email_d7_invite": {"subject":"مرّ أسبوع — حافظ على الزخم (وادعُ صديقًا)","heading":"عمل رائع هذا الأسبوع يا {name}","body":["لقد بدأت بناء عادة مالية — وهذا أصعب جزء. واظب على مراجعتك الأسبوعية وسترى الفرق خلال شهر.","الادخار أمتع مع رفيق. ادعُ صديقًا إلى هدف مشترك وسيحصل كلاكما على 14 يومًا من Pro."],"cta":"ادعُ صديقًا"},
"email_d14_winback": {"subject":"لاحظ Atlas بعض الأمور في مصروفاتك","heading":"ما زلنا هنا من أجلك يا {name}","body":["مرّ أسبوعان. راجع Atlas مصروفاتك ولفت انتباهه عدد من الأمور التي تستحق نظرة.","لا يلزمك سوى دقيقة لتلحق بآخر المستجدات — فريقك المالي جاهز متى كنت مستعدًا."],"cta":"شاهد ما وجده Atlas"}
}
}
}`) as Record<string, { push: Record<string, PushCopy>; email: Record<string, EmailCopy> }>;

const PUSH_COPY: PushCatalog = { en: PUSH_COPY_EN };
const EMAIL_COPY: EmailCatalog = { en: EMAIL_COPY_EN };
for (const [lang, cat] of Object.entries(LOCALIZED)) {
    PUSH_COPY[lang] = cat.push;
    EMAIL_COPY[lang] = cat.email;
}

// ─── Localized inactivity win-back copy (added 2026-06-22) ───────────────────
// Kept in a separate blob (rather than editing the 2026-06-15 LOCALIZED JSON) so
// the original onboarding translations stay untouched. Merged onto each locale's
// push catalog below. English (PUSH_COPY_EN above) stays authoritative; any
// locale/key missing here falls back to English per-key. "Atlas" stays Latin in
// every locale (matching the existing catalog, incl. Arabic).
const INACTIVITY_LOCALIZED = JSON.parse(String.raw`{
"es": {
"inactive_2d": {"title":"No te rindas con tu presupuesto","body":"Tú puedes. Un repaso de 30 segundos mantiene tu dinero bajo control: retoma justo donde lo dejaste."},
"inactive_7d": {"title":"Tu equipo de finanzas sigue aquí","body":"Ha pasado una semana, sin reproches. Un toque y Atlas te ayuda a retomarlo."},
"inactive_21d": {"title":"Tu presupuesto te espera","body":"Han pasado unas semanas. Atlas revisó tus gastos: ven a ver cómo estás y empieza de nuevo."}
},
"fr": {
"inactive_2d": {"title":"N'abandonne pas ton budget","body":"Tu vas y arriver. Un point de 30 secondes garde ton argent sur les rails — reprends là où tu t'es arrêté."},
"inactive_7d": {"title":"Ton équipe argent est toujours là","body":"Ça fait une semaine, sans jugement. Un geste et Atlas t'aide à reprendre le fil."},
"inactive_21d": {"title":"Ton budget t'attend","body":"Ça fait quelques semaines. Atlas a jeté un œil à tes dépenses — viens voir où tu en es et repars du bon pied."}
},
"de": {
"inactive_2d": {"title":"Gib dein Budget nicht auf","body":"Du schaffst das. Ein 30-Sekunden-Check-in hält dein Geld auf Kurs — mach genau da weiter, wo du aufgehört hast."},
"inactive_7d": {"title":"Dein Geldteam ist immer noch da","body":"Eine Woche ist um — ganz ohne Vorwürfe. Ein Tipp und Atlas hilft dir, wieder reinzukommen."},
"inactive_21d": {"title":"Dein Budget wartet auf dich","body":"Ein paar Wochen sind vergangen. Atlas hat sich deine Ausgaben angeschaut — schau, wo du stehst, und starte neu."}
},
"it": {
"inactive_2d": {"title":"Non mollare il tuo budget","body":"Ce la fai. Un check-in di 30 secondi tiene i tuoi soldi in carreggiata: riprendi da dove avevi lasciato."},
"inactive_7d": {"title":"Il tuo team per i soldi è ancora qui","body":"È passata una settimana, nessun giudizio. Un tocco e Atlas ti aiuta a riprendere."},
"inactive_21d": {"title":"Il tuo budget ti aspetta","body":"Sono passate alcune settimane. Atlas ha dato un'occhiata alle tue spese: vieni a vedere come stai e riparti."}
},
"nl": {
"inactive_2d": {"title":"Geef je budget niet op","body":"Je kunt dit. Een check-in van 30 seconden houdt je geld op koers — pak het op waar je gebleven was."},
"inactive_7d": {"title":"Je geldteam is er nog steeds","body":"Het is een week geleden — geen oordeel. Eén tik en Atlas helpt je weer op weg."},
"inactive_21d": {"title":"Je budget wacht op je","body":"Het is een paar weken geleden. Atlas heeft naar je uitgaven gekeken — kom kijken hoe je ervoor staat en begin fris."}
},
"tr": {
"inactive_2d": {"title":"Bütçenden vazgeçme","body":"Yaparsın. 30 saniyelik bir kontrol paranı yolunda tutar — kaldığın yerden devam et."},
"inactive_7d": {"title":"Para ekibin hâlâ burada","body":"Bir hafta oldu — yargılamak yok. Tek dokunuşla Atlas toparlamana yardım eder."},
"inactive_21d": {"title":"Bütçen seni bekliyor","body":"Birkaç hafta oldu. Atlas harcamalarına göz attı — durumunu gör ve yeniden başla."}
},
"ar": {
"inactive_2d": {"title":"لا تتخلَّ عن ميزانيتك","body":"أنت قادر على ذلك. مراجعة سريعة من 30 ثانية تُبقي أموالك في المسار الصحيح — تابع من حيث توقفت."},
"inactive_7d": {"title":"فريقك المالي ما زال هنا","body":"مرّ أسبوع — دون أي لوم. نقرة واحدة و Atlas يساعدك على العودة."},
"inactive_21d": {"title":"ميزانيتك في انتظارك","body":"مرّت بضعة أسابيع. راجع Atlas مصروفاتك — تعال لترى أين أنت وابدأ من جديد."}
}
}`) as Record<string, Record<string, PushCopy>>;

for (const [lang, copy] of Object.entries(INACTIVITY_LOCALIZED)) {
    PUSH_COPY[lang] = { ...(PUSH_COPY[lang] ?? {}), ...copy };
}

/** Normalise a profiles.language value (e.g. "en-GB", "AR") to a catalog key. */
export function normaliseLang(language: string | null | undefined): string {
    if (!language) return 'en';
    return language.toLowerCase().split('-')[0];
}

function friendlyName(user: Pick<CohortUser, 'nickname' | 'full_name'>): string {
    const raw = (user.nickname || user.full_name || '').trim();
    if (!raw) return 'there';
    // First token only, and never echo an email-looking value.
    const first = raw.split(/\s+/)[0];
    return first.includes('@') ? 'there' : first;
}

function interpolate(template: string, vars: CopyVars): string {
    return template.replace(/\{name\}/g, vars.name);
}

/** Localized push copy for a touch, falling back to English per-key. */
export function getPushCopy(touchKey: string, language: string | null | undefined, user: CohortUser): PushCopy {
    const lang = normaliseLang(language);
    const entry = PUSH_COPY[lang]?.[touchKey] ?? PUSH_COPY.en[touchKey];
    if (!entry) return { title: 'Stash', body: '' };
    const vars: CopyVars = { name: friendlyName(user) };
    return { title: interpolate(entry.title, vars), body: interpolate(entry.body, vars) };
}

/**
 * Localized email copy for a touch, falling back to English per-key. Returns
 * null for a key with no English copy (the caller skips the send). Never throws.
 */
export function getEmailCopy(touchKey: string, language: string | null | undefined, user: CohortUser): EmailCopy | null {
    try {
        const lang = normaliseLang(language);
        const entry = EMAIL_COPY[lang]?.[touchKey] ?? EMAIL_COPY.en[touchKey];
        if (!entry) return null;
        const vars: CopyVars = { name: friendlyName(user) };
        return {
            subject: interpolate(entry.subject, vars),
            heading: interpolate(entry.heading, vars),
            body: entry.body.map((p) => interpolate(p, vars)),
            cta: entry.cta,
        };
    } catch {
        return null;
    }
}

/**
 * Register a localized catalog (used by the localization pass to add es/fr/de/…
 * without editing the English source). Exposed so the locale files can augment
 * the in-memory catalog at import time if we later split them out.
 */
export function registerPushLocale(lang: string, copy: Record<string, PushCopy>): void {
    PUSH_COPY[normaliseLang(lang)] = copy;
}
export function registerEmailLocale(lang: string, copy: Record<string, EmailCopy>): void {
    EMAIL_COPY[normaliseLang(lang)] = copy;
}
