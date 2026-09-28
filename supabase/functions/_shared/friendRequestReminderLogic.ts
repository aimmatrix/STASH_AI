// supabase/functions/_shared/friendRequestReminderLogic.ts
//
// Pure rules for notify-friend-request-reminder: which pending friend requests
// are due one reminder, the dedupe key, and the push copy in every app
// language. No Deno or network imports, so jest tests it directly
// (__tests__/friendRequestReminder.test.ts).
//
// One reminder per request, 48 hours after it was sent, by push and email.
// The request itself already went out by push and email
// (notify-friend-request); this is the second and last nudge. Requests older
// than 30 days are left alone: a month-old "is waiting for you" reads as spam.

export const REMIND_AFTER_HOURS = 48;
export const MAX_REQUEST_AGE_DAYS = 30;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/**
 * lifecycle_messages.touch_key for both channels; its unique key
 * (user_id, touch_key, channel) is what makes the reminder once-only.
 * It keeps the `friend_request:` prefix on purpose: that prefix is what
 * classifies the email as transactional, in emailPolicy.ts and in SQL
 * (public.lifecycle_message_email_class). Same correspondence as the request.
 */
export function friendRequestReminderTouchKey(requestId: string): string {
    return `friend_request:${requestId}:reminder`;
}

/** The created_at window that is due now: at least 48 hours old, at most 30 days. */
export function reminderWindow(nowMs: number): { oldestIso: string; newestIso: string } {
    return {
        oldestIso: new Date(nowMs - MAX_REQUEST_AGE_DAYS * DAY_MS).toISOString(),
        newestIso: new Date(nowMs - REMIND_AFTER_HOURS * HOUR_MS).toISOString(),
    };
}

export interface ReminderRequest {
    id: string;
    sender_id: string;
    recipient_id: string;
    status: string;
    created_at: string;
    /** Only status changes touch it (no triggers on friend_requests). */
    updated_at: string;
}

export interface ReminderPerson {
    id: string;
    username: string | null;
    nickname: string | null;
    full_name: string | null;
    language: string | null;
    is_internal: boolean | null;
}

/** Slack for created_at and updated_at being stamped a moment apart on insert. */
const RESENT_SLACK_MS = 60 * 1000;

/**
 * Is this request owed its reminder? Pending, inside the window, never
 * re-sent, and between two real people: internal and test accounts neither
 * send nor receive one.
 *
 * Re-sent: send_friend_request revives a REJECTED request by setting it back
 * to pending with a fresh updated_at and the ORIGINAL created_at. The
 * recipient has already said no once, and by created_at the revived request
 * would look days old and be "waiting for you" within hours of the re-send.
 */
export function isReminderDue(
    request: ReminderRequest,
    sender: ReminderPerson | undefined,
    recipient: ReminderPerson | undefined,
    nowMs: number,
): boolean {
    if (request.status !== 'pending') return false;
    if (!sender || !recipient) return false;
    if (sender.is_internal || recipient.is_internal) return false;
    const sent = Date.parse(request.created_at);
    if (!Number.isFinite(sent)) return false;
    const updated = Date.parse(request.updated_at);
    if (Number.isFinite(updated) && updated - sent > RESENT_SLACK_MS) return false;
    const age = nowMs - sent;
    return age >= REMIND_AFTER_HOURS * HOUR_MS && age <= MAX_REQUEST_AGE_DAYS * DAY_MS;
}

function firstWord(value: string | null | undefined): string {
    return (value ?? '').trim().split(/\s+/)[0] ?? '';
}

/** How the sender is named: @handle like the request push, else their name. */
export function senderDisplayName(sender: Pick<ReminderPerson, 'username' | 'nickname' | 'full_name'>): string {
    if (sender.username) return `@${sender.username}`;
    return firstWord(sender.nickname) || firstWord(sender.full_name) || 'Someone';
}

/** The recipient's first name for "Hi Sam,", or null for "Hi there,". */
export function recipientGreetingName(recipient: Pick<ReminderPerson, 'nickname' | 'full_name'>): string | null {
    return firstWord(recipient.nickname) || firstWord(recipient.full_name) || null;
}

/**
 * The one reminder email, as a plain service message (no product pitch: it
 * is classed transactional and goes out without an unsubscribe link).
 */
export function renderFriendRequestReminderEmail(senderName: string, greetingName: string | null) {
    const hi = greetingName ? `Hi ${greetingName},` : 'Hi there,';
    return {
        subject: `Reminder: ${senderName} sent you a friend request`,
        heading: 'A friend request is waiting for you.',
        paragraphs: [`${hi} ${senderName} wants to be friends with you on Stash, and the request is still open.`],
        cta: 'Open Stash to accept',
    };
}

export interface ReminderPushCopy { title: string; body: string }

// French uses tu, like the app. {name} is usually a Latin @handle, so the
// Arabic title opens with U+200F (right-to-left mark): without it the title's
// direction resolves left to right from its first character.
export const FRIEND_REQUEST_REMINDER_PUSH_COPY: Record<string, ReminderPushCopy> = {
    en: { title: '{name} is waiting for you', body: 'Tap to accept their friend request.' },
    ar: { title: '\u200F{name} بانتظار ردّك', body: 'اضغط لقبول طلب الصداقة.' },
    de: { title: '{name} wartet auf dich', body: 'Tippe, um die Freundschaftsanfrage anzunehmen.' },
    fr: { title: '{name} attend ta réponse', body: 'Appuie pour accepter sa demande d’ami.' },
    es: { title: '{name} está esperando tu respuesta', body: 'Toca para aceptar su solicitud de amistad.' },
    it: { title: '{name} aspetta la tua risposta', body: 'Tocca per accettare la sua richiesta di amicizia.' },
    nl: { title: '{name} wacht op je antwoord', body: 'Tik om het vriendschapsverzoek te accepteren.' },
    tr: { title: '{name} yanıtını bekliyor', body: 'Arkadaşlık isteğini kabul etmek için dokun.' },
};

/** Push copy in the recipient's language, English when unknown. */
export function renderFriendRequestReminderPush(
    language: string | null | undefined,
    senderName: string,
): ReminderPushCopy {
    const code = (language ?? '').toLowerCase().split(/[-_]/)[0];
    const copy = FRIEND_REQUEST_REMINDER_PUSH_COPY[code] ?? FRIEND_REQUEST_REMINDER_PUSH_COPY.en;
    return {
        title: copy.title.split('{name}').join(senderName),
        body: copy.body.split('{name}').join(senderName),
    };
}
