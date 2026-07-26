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
//     win-back, never the D0 intro burst.
//   • there is no per-user timezone dependency (we don't store one). The edge
//     function additionally gates time-sensitive sends to a daytime UTC window
//     so nobody gets a 3am ping; the wide windows guarantee a daytime slot.
//
// DAYS 0–7 PUSH = HABIT ONLY, ZERO PROMO (per the growth plan). Trial /
// conversion messaging lives in the EMAIL arm (softer channel) and in WS3's
// paywall nudges — never in the push drip's first week.
// ============================================================================

export type LifecycleChannel = 'push' | 'email';

/** A condition that must hold for a touch to be eligible for a given user. */
export type TouchRequirement = 'not_activated' | 'not_pro' | 'has_email';

/** Where a tapped push should land the user (mapped to routes client-side). */
export type LifecycleTarget = 'dashboard' | 'atlas' | 'solon' | 'audit' | 'weekly';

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
}

// ─── Touch catalog ──────────────────────────────────────────────────────────
// Ordered earliest→latest. The edge function sends at most ONE push per user per
// run (the first eligible, unsent touch), so the ordering here IS the priority.
//
// Hxx in comments = approximate day. Windows are deliberately wide (≥24h) so the
// hourly cron + daytime gate always finds a slot inside the window.

export const PUSH_TOUCHES: LifecycleTouch[] = [
    // D0 +30min — first-value nudge. Unconditional.
    { key: 'd0_intro', channel: 'push', minAgeHours: 0.5, maxAgeHours: 24, target: 'dashboard' },
    // D0 evening — the headline differentiator. Unconditional (habit framing).
    { key: 'd0_solon', channel: 'push', minAgeHours: 8, maxAgeHours: 30, target: 'solon' },
    // D1 — the Strategic Audit is ready.
    { key: 'd1_audit', channel: 'push', minAgeHours: 24, maxAgeHours: 48, target: 'audit' },
    // D2 — only if they still haven't reached their first AI insight.
    { key: 'd2_no_aha', channel: 'push', minAgeHours: 44, maxAgeHours: 72, requires: ['not_activated'], target: 'atlas' },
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

export const EMAIL_TOUCHES: LifecycleTouch[] = [
    // Welcome → aha.
    { key: 'email_welcome', channel: 'email', minAgeHours: 0.25, maxAgeHours: 24, requires: ['has_email'] },
    // D1 setup.
    { key: 'email_d1_setup', channel: 'email', minAgeHours: 24, maxAgeHours: 48, requires: ['has_email'] },
    // D3 trial conversion (the ONE promo in the first week — email only, free users only).
    { key: 'email_d3_trial', channel: 'email', minAgeHours: 68, maxAgeHours: 96, requires: ['has_email', 'not_pro'] },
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
    }
    return true;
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
     * ignored for email (email is hour-insensitive).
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
    d0_intro: {
        title: 'Your AI money team is ready',
        body: 'Want Atlas and Solon to keep an eye on your money for you? Open the app and meet your team.',
    },
    d0_solon: {
        title: 'Solon is ready to call you',
        body: 'Talk through your money out loud — Solon listens and helps. Tap to start your first call.',
    },
    d1_audit: {
        title: 'Your Strategic Audit is ready',
        body: 'Atlas crunched your numbers into a money health score. See what stood out.',
    },
    d2_no_aha: {
        title: "You're 1 step from your first AI insight",
        body: 'Add one expense or ask Atlas a question — your first insight is waiting.',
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
    email_welcome: {
        subject: 'Welcome to Stash — meet your AI money team',
        heading: 'Welcome, {name} 👋',
        body: [
            'Stash gives you a personal AI money team: Atlas reads your spending and finds insights, and Solon will actually call you to talk it through.',
            'The fastest way to your first "aha": add one expense or ask Atlas a question. It takes about 30 seconds.',
        ],
        cta: 'Open Stash',
    },
    email_d1_setup: {
        subject: 'Get the most out of Stash in 2 minutes',
        heading: 'A quick head start, {name}',
        body: [
            'Two things make Stash click: set your payday so your safe-to-spend is accurate, and snap a screenshot of your bank app so Atlas can read a whole month in seconds.',
            'Do those and your Strategic Audit gets a lot sharper.',
        ],
        cta: 'Finish setup',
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
            'Saving is more fun with someone. Invite a friend to a shared goal — your first invite earns you two weeks of Pro, and three friends earn you a whole month.',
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
"d0_intro": {"title":"Tu equipo de finanzas con IA ya está listo","body":"¿Quieres que Atlas y Solon vigilen tu dinero por ti? Abre la app y conoce a tu equipo."},
"d0_solon": {"title":"Solon está listo para llamarte","body":"Habla de tu dinero en voz alta: Solon te escucha y te ayuda. Toca para empezar tu primera llamada."},
"d1_audit": {"title":"Tu Strategic Audit ya está listo","body":"Atlas analizó tus números y los convirtió en una puntuación de salud financiera. Mira lo que destacó."},
"d2_no_aha": {"title":"Estás a 1 paso de tu primer insight con IA","body":"Añade un gasto o hazle una pregunta a Atlas: tu primer insight te está esperando."},
"d6_checkin": {"title":"Tu repaso semanal de finanzas está listo","body":"Mira cómo fue esta semana y planifica la próxima en menos de un minuto."},
"d8_winback": {"title":"Atlas detectó un par de cosas","body":"Han pasado unos días. Atlas revisó tus gastos: ven a ver lo que encontró."}
},
"email": {
"email_welcome": {"subject":"Te damos la bienvenida a Stash: conoce a tu equipo de finanzas con IA","heading":"Hola, {name} 👋","body":["Stash te da un equipo personal de finanzas con IA: Atlas lee tus gastos y encuentra insights, y Solon te llamará de verdad para hablarlo contigo.","La forma más rápida de tu primer momento \"ajá\": añade un gasto o hazle una pregunta a Atlas. Te lleva unos 30 segundos."],"cta":"Abrir Stash"},
"email_d1_setup": {"subject":"Saca el máximo partido a Stash en 2 minutos","heading":"Un empujón rápido, {name}","body":["Dos cosas hacen que Stash encaje del todo: configura tu día de pago para que tu safe-to-spend sea preciso, y haz una captura de pantalla de tu app del banco para que Atlas pueda leer todo un mes en segundos.","Haz eso y tu Strategic Audit será mucho más certero."],"cta":"Terminar la configuración"},
"email_d3_trial": {"subject":"Tu prueba de Stash Pro: esto es lo que desbloquearías","heading":"{name}, esto es lo que añade Pro","body":["Tu Strategic Audit gratuito te dio una puntuación de salud financiera. Stash Pro lo convierte en un equipo para el día a día: chats ilimitados con Atlas, llamadas de voz con Solon cuando quieras y auditorías más profundas.","Empieza tu prueba gratis y mantén a tu equipo de finanzas con IA siempre disponible."],"cta":"Empezar prueba gratis"},
"email_d7_invite": {"subject":"Una semana ya: mantén el ritmo (y trae a alguien)","heading":"Buen trabajo esta semana, {name}","body":["Has empezado a crear un hábito con tu dinero, que es lo más difícil. Sigue con tu repaso semanal y verás la diferencia en menos de un mes.","Ahorrar es más divertido en compañía. Invita a alguien a una meta compartida: tu primera invitación te da 14 días de Pro y con tres amigos consigues un mes entero."],"cta":"Invitar a alguien"},
"email_d14_winback": {"subject":"Atlas notó algunas cosas en tus gastos","heading":"Seguimos aquí para ti, {name}","body":["Han pasado un par de semanas. Atlas revisó tus gastos y marcó algunas cosas que vale la pena mirar.","Solo te lleva un minuto ponerte al día: tu equipo de finanzas está listo cuando tú lo estés."],"cta":"Ver lo que encontró Atlas"}
}
},
"fr": {
"push": {
"d0_intro": {"title":"Ton équipe argent IA est prête","body":"Tu veux qu'Atlas et Solon gardent un œil sur ton argent ? Ouvre l'app et fais connaissance avec ton équipe."},
"d0_solon": {"title":"Solon est prêt à t'appeler","body":"Parle de ton argent à voix haute — Solon t'écoute et t'aide. Touche pour lancer ton premier appel."},
"d1_audit": {"title":"Ton Strategic Audit est prêt","body":"Atlas a passé tes chiffres au crible pour en tirer un score de santé financière. Découvre ce qui ressort."},
"d2_no_aha": {"title":"Plus qu'1 étape avant ta 1re analyse IA","body":"Ajoute une dépense ou pose une question à Atlas — ta première analyse t'attend."},
"d6_checkin": {"title":"Ton point argent de la semaine est prêt","body":"Vois comment s'est passée la semaine et prépare la suivante en moins d'une minute."},
"d8_winback": {"title":"Atlas a repéré deux ou trois choses","body":"Ça fait quelques jours. Atlas a jeté un œil à tes dépenses — viens voir ce qu'il a trouvé."}
},
"email": {
"email_welcome": {"subject":"Bienvenue sur Stash — voici ton équipe argent IA","heading":"Bienvenue, {name} 👋","body":["Stash te donne une équipe argent IA rien qu'à toi : Atlas lit tes dépenses et en tire des analyses, et Solon va carrément t'appeler pour en discuter de vive voix.","Le chemin le plus rapide vers ton premier déclic : ajoute une dépense ou pose une question à Atlas. Ça prend environ 30 secondes."],"cta":"Ouvrir Stash"},
"email_d1_setup": {"subject":"Tire le meilleur de Stash en 2 minutes","heading":"Un coup d'avance, {name}","body":["Deux choses font toute la différence avec Stash : règle ton jour de paie pour que ton montant disponible soit juste, et prends une capture d'écran de ton app bancaire pour qu'Atlas puisse lire tout un mois en quelques secondes.","Fais ces deux choses et ton Strategic Audit devient bien plus précis."],"cta":"Terminer la configuration"},
"email_d3_trial": {"subject":"Ton essai Stash Pro — voici ce que tu débloquerais","heading":"{name}, voici ce que Pro ajoute","body":["Ton Strategic Audit gratuit t'a donné un score de santé financière. Stash Pro en fait une équipe du quotidien : discussions illimitées avec Atlas, appels vocaux avec Solon quand tu veux, et des audits plus poussés.","Lance ton essai gratuit et garde ton équipe argent IA à portée de main."],"cta":"Démarrer l'essai gratuit"},
"email_d7_invite": {"subject":"Une semaine déjà — garde le rythme (et amène un ami)","heading":"Beau travail cette semaine, {name}","body":["Tu as commencé à prendre une bonne habitude avec ton argent — le plus dur. Continue ton point hebdo et tu verras la différence en moins d'un mois.","Économiser, c'est plus sympa à deux. Invite un ami sur un objectif commun : ta première invitation te rapporte deux semaines de Pro, et trois amis un mois entier."],"cta":"Inviter un ami"},
"email_d14_winback": {"subject":"Atlas a remarqué quelques détails dans tes dépenses","heading":"Toujours là pour toi, {name}","body":["Ça fait deux ou trois semaines. Atlas a jeté un œil à tes dépenses et a signalé quelques points qui méritent un coup d'œil.","Ça ne prend qu'une minute pour te remettre à jour — ton équipe argent est prête dès que tu l'es."],"cta":"Voir ce qu'Atlas a trouvé"}
}
},
"de": {
"push": {
"d0_intro": {"title":"Dein KI-Geldteam ist startklar","body":"Sollen Atlas und Solon dein Geld für dich im Blick behalten? Öffne die App und lern dein Team kennen."},
"d0_solon": {"title":"Solon ruft dich gleich an","body":"Sprich offen über dein Geld — Solon hört zu und hilft dir. Tipp drauf und starte deinen ersten Call."},
"d1_audit": {"title":"Dein Strategic Audit ist fertig","body":"Atlas hat deine Zahlen zu einem Score für deine finanzielle Gesundheit verarbeitet. Schau, was aufgefallen ist."},
"d2_no_aha": {"title":"Nur 1 Schritt bis zu deinem ersten KI-Insight","body":"Trag eine Ausgabe ein oder stell Atlas eine Frage — dein erster Insight wartet schon."},
"d6_checkin": {"title":"Dein wöchentlicher Geld-Check-in ist da","body":"Schau, wie deine Woche lief, und plan die nächste in unter einer Minute."},
"d8_winback": {"title":"Atlas ist ein paar Sachen aufgefallen","body":"Es ist ein paar Tage her. Atlas hat sich deine Ausgaben angeschaut — komm vorbei und sieh, was dabei rauskam."}
},
"email": {
"email_welcome": {"subject":"Willkommen bei Stash — dein KI-Geldteam wartet","heading":"Willkommen, {name} 👋","body":["Stash gibt dir ein persönliches KI-Geldteam: Atlas liest deine Ausgaben und findet Insights, und Solon ruft dich tatsächlich an, um alles mit dir durchzusprechen.","Der schnellste Weg zu deinem ersten Aha-Moment: trag eine Ausgabe ein oder stell Atlas eine Frage. Das dauert nur etwa 30 Sekunden."],"cta":"Stash öffnen"},
"email_d1_setup": {"subject":"Hol in 2 Minuten das Beste aus Stash raus","heading":"Ein schneller Vorsprung, {name}","body":["Zwei Dinge bringen Stash zum Laufen: leg deinen Zahltag fest, damit dein verfügbares Budget stimmt, und mach einen Screenshot deiner Banking-App, damit Atlas einen ganzen Monat in Sekunden auslesen kann.","Mach das, und dein Strategic Audit wird gleich viel präziser."],"cta":"Einrichtung abschließen"},
"email_d3_trial": {"subject":"Deine Stash Pro-Testphase — das schaltest du frei","heading":"{name}, das bringt dir Pro","body":["Dein kostenloses Strategic Audit hat dir einen Score für deine finanzielle Gesundheit gegeben. Stash Pro macht daraus ein Team für jeden Tag: unbegrenzte Atlas-Chats, Solon-Anrufe, wann immer du willst, und tiefere Audits.","Starte deine kostenlose Testphase und halt dein KI-Geldteam in Bereitschaft."],"cta":"Kostenlose Testphase starten"},
"email_d7_invite": {"subject":"Eine Woche geschafft — bleib dran (und bring jemanden mit)","heading":"Stark gemacht diese Woche, {name}","body":["Du hast angefangen, eine Geld-Gewohnheit aufzubauen — der schwerste Teil. Bleib bei deinem wöchentlichen Check-in dran, und du siehst den Unterschied schon innerhalb eines Monats.","Sparen macht zu zweit mehr Spaß. Lad jemanden zu einem gemeinsamen Ziel ein — die erste Einladung bringt dir 14 Tage Pro, mit drei Freunden einen ganzen Monat."],"cta":"Jemanden einladen"},
"email_d14_winback": {"subject":"Atlas ist bei deinen Ausgaben einiges aufgefallen","heading":"Immer noch für dich da, {name}","body":["Es sind ein paar Wochen vergangen. Atlas hat sich deine Ausgaben angeschaut und ein paar Dinge markiert, die einen Blick wert sind.","Es dauert nur eine Minute, um wieder aufzuholen — dein Geldteam ist bereit, sobald du es bist."],"cta":"Ansehen, was Atlas gefunden hat"}
}
},
"it": {
"push": {
"d0_intro": {"title":"Il tuo team AI per i soldi è pronto","body":"Vuoi che Atlas e Solon tengano d'occhio i tuoi soldi al posto tuo? Apri l'app e conosci il tuo team."},
"d0_solon": {"title":"Solon è pronto a chiamarti","body":"Parla dei tuoi soldi ad alta voce: Solon ti ascolta e ti dà una mano. Tocca per iniziare la tua prima chiamata."},
"d1_audit": {"title":"Il tuo Strategic Audit è pronto","body":"Atlas ha analizzato i tuoi numeri e li ha trasformati in un punteggio di salute finanziaria. Scopri cosa è saltato all'occhio."},
"d2_no_aha": {"title":"Ti manca 1 passo al primo insight AI","body":"Aggiungi una spesa o fai una domanda ad Atlas: il tuo primo insight ti aspetta."},
"d6_checkin": {"title":"Il tuo check-in settimanale è pronto","body":"Guarda com'è andata questa settimana e pianifica la prossima in meno di un minuto."},
"d8_winback": {"title":"Atlas ha notato un paio di cose","body":"Sono passati alcuni giorni. Atlas ha dato un'occhiata alle tue spese: vieni a vedere cosa ha trovato."}
},
"email": {
"email_welcome": {"subject":"Benvenuto in Stash: ecco il tuo team AI per i soldi","heading":"Ti diamo il benvenuto, {name} 👋","body":["Stash ti mette a disposizione un team AI personale per i tuoi soldi: Atlas legge le tue spese e trova insight utili, mentre Solon ti chiama davvero per parlarne insieme.","Il modo più veloce per arrivare al primo \"aha\": aggiungi una spesa o fai una domanda ad Atlas. Bastano circa 30 secondi."],"cta":"Apri Stash"},
"email_d1_setup": {"subject":"Sfrutta Stash al massimo in 2 minuti","heading":"Un avvio veloce, {name}","body":["Due cose fanno la differenza con Stash: imposta il giorno di paga, così il tuo importo disponibile da spendere è preciso, e fai uno screenshot della tua app bancaria, così Atlas può leggere un intero mese in pochi secondi.","Fai entrambe le cose e il tuo Strategic Audit diventerà molto più preciso."],"cta":"Completa la configurazione"},
"email_d3_trial": {"subject":"La tua prova di Stash Pro: ecco cosa sbloccheresti","heading":"{name}, ecco cosa aggiunge Pro","body":["Il tuo Strategic Audit gratuito ti ha dato un punteggio di salute finanziaria. Stash Pro lo trasforma in un team di tutti i giorni: chat illimitate con Atlas, chiamate vocali con Solon quando vuoi e audit più approfonditi.","Inizia la tua prova gratuita e tieni il tuo team AI per i soldi sempre a disposizione."],"cta":"Inizia la prova gratuita"},
"email_d7_invite": {"subject":"Una settimana insieme: non mollare (e porta un amico)","heading":"Ottimo lavoro questa settimana, {name}","body":["Hai iniziato a costruire un'abitudine con i soldi, cioè la parte più difficile. Continua con il tuo check-in settimanale e vedrai la differenza nel giro di un mese.","Risparmiare è più divertente in compagnia. Invita un amico a un obiettivo condiviso: il primo invito ti dà 14 giorni di Pro e con tre amici arrivi a un mese intero."],"cta":"Invita un amico"},
"email_d14_winback": {"subject":"Atlas ha notato alcune cose nelle tue spese","heading":"Siamo ancora qui per te, {name}","body":["Sono passate un paio di settimane. Atlas ha dato un'occhiata alle tue spese e ha segnalato alcune cose che vale la pena guardare.","Basta un minuto per rimetterti in pari: il tuo team per i soldi è pronto quando lo sei tu."],"cta":"Vedi cosa ha trovato Atlas"}
}
},
"nl": {
"push": {
"d0_intro": {"title":"Je AI-geldteam staat klaar","body":"Wil je dat Atlas en Solon je geld voor je in de gaten houden? Open de app en maak kennis met je team."},
"d0_solon": {"title":"Solon staat klaar om je te bellen","body":"Praat hardop over je geld — Solon luistert en helpt. Tik om je eerste gesprek te starten."},
"d1_audit": {"title":"Je Strategic Audit staat klaar","body":"Atlas heeft je cijfers omgezet in een money health score. Bekijk wat eruit sprong."},
"d2_no_aha": {"title":"Nog 1 stap tot je eerste AI-inzicht","body":"Voeg één uitgave toe of stel Atlas een vraag — je eerste inzicht wacht op je."},
"d6_checkin": {"title":"Je wekelijkse geldmoment staat klaar","body":"Bekijk hoe deze week ging en plan de volgende in minder dan een minuut."},
"d8_winback": {"title":"Atlas zag een paar dingen","body":"Het is een paar dagen geleden. Atlas heeft naar je uitgaven gekeken — kom kijken wat het vond."}
},
"email": {
"email_welcome": {"subject":"Welkom bij Stash — maak kennis met je AI-geldteam","heading":"Welkom, {name} 👋","body":["Stash geeft je een persoonlijk AI-geldteam: Atlas leest je uitgaven en vindt inzichten, en Solon belt je zelfs om alles door te nemen.","De snelste weg naar je eerste 'aha': voeg één uitgave toe of stel Atlas een vraag. Het kost zo'n 30 seconden."],"cta":"Open Stash"},
"email_d1_setup": {"subject":"Haal in 2 minuten meer uit Stash","heading":"Een snelle voorsprong, {name}","body":["Twee dingen laten Stash echt werken: stel je salarisdag in zodat je safe-to-spend klopt, en maak een screenshot van je bank-app zodat Atlas in seconden een hele maand kan inlezen.","Doe die twee en je Strategic Audit wordt een stuk scherper."],"cta":"Setup afronden"},
"email_d3_trial": {"subject":"Je Stash Pro-proefperiode — dit zou je ontgrendelen","heading":"{name}, dit voegt Pro toe","body":["Je gratis Strategic Audit gaf je een money health score. Stash Pro maakt daar een dagelijks team van: onbeperkt chatten met Atlas, Solon-belgesprekken wanneer je wilt, en diepere audits.","Start je gratis proefperiode en houd je AI-geldteam paraat."],"cta":"Start gratis proefperiode"},
"email_d7_invite": {"subject":"Eén week onderweg — houd de vaart erin (en neem een vriend mee)","heading":"Goed bezig deze week, {name}","body":["Je bent begonnen met een geldgewoonte op te bouwen — het moeilijkste deel. Houd je wekelijkse geldmoment vol en je ziet binnen een maand het verschil.","Sparen is leuker samen. Nodig een vriend uit voor een gedeeld doel — je eerste uitnodiging geeft je 14 dagen Pro, en met drie vrienden een hele maand."],"cta":"Nodig een vriend uit"},
"email_d14_winback": {"subject":"Atlas zag een paar dingen in je uitgaven","heading":"Nog steeds voor je klaar, {name}","body":["Het is een paar weken geleden. Atlas heeft naar je uitgaven gekeken en een paar dingen aangestipt die een blik waard zijn.","Het kost maar een minuut om weer bij te zijn — je geldteam staat klaar wanneer jij dat bent."],"cta":"Bekijk wat Atlas vond"}
}
},
"tr": {
"push": {
"d0_intro": {"title":"AI para ekibin hazır","body":"Atlas ve Solon senin için paranı takip etsin ister misin? Uygulamayı aç ve ekibinle tanış."},
"d0_solon": {"title":"Solon seni aramaya hazır","body":"Paranı sesli konuş — Solon dinler ve yardım eder. İlk aramanı başlatmak için dokun."},
"d1_audit": {"title":"Strategic Audit raporun hazır","body":"Atlas rakamlarını bir para sağlığı puanına dönüştürdü. Öne çıkanlara bak."},
"d2_no_aha": {"title":"İlk AI içgörüne 1 adım kaldı","body":"Bir harcama ekle ya da Atlas'a bir soru sor — ilk içgörün seni bekliyor."},
"d6_checkin": {"title":"Haftalık para kontrolün hazır","body":"Bu haftanın nasıl geçtiğini gör ve bir dakikadan kısa sürede sonrakini planla."},
"d8_winback": {"title":"Atlas birkaç şey fark etti","body":"Birkaç gün oldu. Atlas harcamalarına göz attı — ne bulduğuna gel bak."}
},
"email": {
"email_welcome": {"subject":"Stash'e hoş geldin — AI para ekibinle tanış","heading":"Hoş geldin, {name} 👋","body":["Stash sana kişisel bir AI para ekibi sunar: Atlas harcamalarını okur ve içgörüler bulur, Solon ise konuyu konuşmak için seni gerçekten arar.","İlk \"aha\" anına en hızlı yol: bir harcama ekle ya da Atlas'a bir soru sor. Yaklaşık 30 saniye sürer."],"cta":"Stash'i aç"},
"email_d1_setup": {"subject":"Stash'ten 2 dakikada en iyi şekilde yararlan","heading":"Hızlı bir başlangıç, {name}","body":["İki şey Stash'i tam oturtur: maaş gününü ayarla ki harcanabilir tutarın doğru olsun, ve banka uygulamandan bir ekran görüntüsü al ki Atlas koca bir ayı saniyeler içinde okusun.","Bunları yap, Strategic Audit'in çok daha keskinleşsin."],"cta":"Kurulumu tamamla"},
"email_d3_trial": {"subject":"Stash Pro denemen — neleri açacağın burada","heading":"{name}, Pro'nun eklediği şeyler burada","body":["Ücretsiz Strategic Audit'in sana bir para sağlığı puanı verdi. Stash Pro bunu her güne yayılan bir ekibe dönüştürür: sınırsız Atlas sohbeti, istediğin zaman Solon sesli aramaları ve daha derin denetimler.","Ücretsiz denemeni başlat ve AI para ekibini her an yanında tut."],"cta":"Ücretsiz denemeyi başlat"},
"email_d7_invite": {"subject":"Bir hafta doldu — ivmeni koru (ve bir arkadaşını getir)","heading":"Bu hafta harika iş, {name}","body":["Bir para alışkanlığı kurmaya başladın — en zor kısmı. Haftalık kontrolünü sürdür, bir ay içinde farkı göreceksin.","Biriyle birikim yapmak daha keyifli. Bir arkadaşını ortak bir hedefe davet et — ilk davetin sana 14 gün Pro kazandırır, üç arkadaşla koca bir ay."],"cta":"Bir arkadaşını davet et"},
"email_d14_winback": {"subject":"Atlas harcamalarında birkaç şey fark etti","heading":"Hâlâ senin için buradayız, {name}","body":["Birkaç hafta oldu. Atlas harcamalarına göz attı ve göz atmaya değer birkaç şeyi işaretledi.","Tekrar yakalanman sadece bir dakika sürer — para ekibin sen hazır olunca hazır."],"cta":"Atlas'ın bulduklarını gör"}
}
},
"ar": {
"push": {
"d0_intro": {"title":"فريقك المالي الذكي جاهز","body":"هل تريد أن يراقب Atlas وسولون أموالك نيابةً عنك؟ افتح التطبيق وتعرّف على فريقك."},
"d0_solon": {"title":"سولون جاهز للاتصال بك","body":"تحدّث عن أموالك بصوتك — سولون يستمع إليك ويساعدك. انقر لبدء مكالمتك الأولى."},
"d1_audit": {"title":"تدقيقك الاستراتيجي جاهز","body":"حلّل Atlas أرقامك وحوّلها إلى درجة لصحتك المالية. شاهد أبرز ما لفت الانتباه."},
"d2_no_aha": {"title":"تفصلك خطوة واحدة عن أول رؤية ذكية","body":"أضف مصروفًا واحدًا أو اطرح سؤالًا على Atlas — أول رؤية لك في انتظارك."},
"d6_checkin": {"title":"مراجعتك المالية الأسبوعية جاهزة","body":"اطّلع على نتائج هذا الأسبوع وخطّط للأسبوع القادم في أقل من دقيقة."},
"d8_winback": {"title":"لاحظ Atlas بعض الأمور","body":"مرّت بضعة أيام. راجع Atlas مصروفاتك — تعال لترى ما وجده."}
},
"email": {
"email_welcome": {"subject":"أهلًا بك في Stash — تعرّف على فريقك المالي الذكي","heading":"أهلًا بك يا {name} 👋","body":["يمنحك Stash فريقًا ماليًا ذكيًا خاصًا بك: يقرأ Atlas مصروفاتك ويستخلص الرؤى، وسيتصل بك سولون فعليًا ليتحدث معك عنها.","أسرع طريق إلى لحظة \"آها\" الأولى: أضف مصروفًا واحدًا أو اطرح سؤالًا على Atlas. لا يستغرق الأمر سوى 30 ثانية تقريبًا."],"cta":"افتح Stash"},
"email_d1_setup": {"subject":"استفد من Stash إلى أقصى حد في دقيقتين","heading":"انطلاقة سريعة يا {name}","body":["أمران يجعلان Stash يعمل بأفضل صورة: حدّد يوم راتبك ليكون مبلغك الآمن للإنفاق دقيقًا، والتقط صورة لشاشة تطبيق بنكك ليتمكّن Atlas من قراءة شهر كامل في ثوانٍ.","افعل ذلك وسيصبح تدقيقك الاستراتيجي أكثر دقة بكثير."],"cta":"أكمل الإعداد"},
"email_d3_trial": {"subject":"تجربتك المجانية لـ Stash Pro — إليك ما ستحصل عليه","heading":"يا {name}، إليك ما يضيفه Pro","body":["منحك تدقيقك الاستراتيجي المجاني درجة لصحتك المالية. ويحوّل Stash Pro ذلك إلى فريق يرافقك كل يوم: محادثات غير محدودة مع Atlas، ومكالمات صوتية مع سولون متى شئت، وعمليات تدقيق أعمق.","ابدأ تجربتك المجانية وأبقِ فريقك المالي الذكي رهن إشارتك."],"cta":"ابدأ التجربة المجانية"},
"email_d7_invite": {"subject":"مرّ أسبوع — حافظ على الزخم (وادعُ صديقًا)","heading":"عمل رائع هذا الأسبوع يا {name}","body":["لقد بدأت بناء عادة مالية — وهذا أصعب جزء. واظب على مراجعتك الأسبوعية وسترى الفرق خلال شهر.","الادخار أمتع مع رفيق. ادعُ صديقًا إلى هدف مشترك — أول دعوة تمنحك 14 يومًا من Pro، وبثلاثة أصدقاء تحصل على شهر كامل."],"cta":"ادعُ صديقًا"},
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

/** Localized email copy for a touch, falling back to English per-key. */
export function getEmailCopy(touchKey: string, language: string | null | undefined, user: CohortUser): EmailCopy {
    const lang = normaliseLang(language);
    const entry = EMAIL_COPY[lang]?.[touchKey] ?? EMAIL_COPY.en[touchKey];
    const vars: CopyVars = { name: friendlyName(user) };
    const base = entry ?? EMAIL_COPY.en[touchKey];
    return {
        subject: interpolate(base.subject, vars),
        heading: interpolate(base.heading, vars),
        body: base.body.map((p) => interpolate(p, vars)),
        cta: base.cta,
    };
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
