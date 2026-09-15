// ============================================================================
// Split-bill reminder cadence + who-to-nudge planning.
// ============================================================================
// PURE, dependency-free TypeScript — NO Deno globals, NO remote imports — so
// the `notify-split-reminder` edge function and the jest suite can share it.
// Keep it that way.
//
// Cadence matches lib/splitReminders.ts (3 days from bill creation, 7 days
// between nudges, cap of 3). Those constants are re-exported here rather than
// imported from lib/ because Deno deploy only bundles this folder. A test
// pins the two files to the same numbers so they cannot silently drift.
//
// Two audiences, two clocks:
//   • debtor  — the participant who owes, IF they have a user_id (claimed
//     the row / are an app user). Clock is split_reminder_log kind='debtor'.
//     Never writes last_reminded_at: that column is the CREATOR's chase clock,
//     and a push to the debtor must not silence the creator's "worth a nudge"
//     badge.
//   • creator — "Sam still owes you". Clock is max(share-sheet
//     last_reminded_at/reminder_count, log kind='creator') so a WhatsApp chase
//     and a push share the cap.

export const FIRST_REMINDER_AFTER_DAYS = 3;
export const REPEAT_REMINDER_AFTER_DAYS = 7;
export const MAX_REMINDERS = 3;

export const DAY_MS = 24 * 60 * 60 * 1000;

/** Same formula as lib/splitBill.remainingOwedLocal. */
export function remainingFromAmounts(
    owedLocal: number | null | undefined,
    owed: number | null | undefined,
    paidLocal: number | null | undefined,
): number {
    const owedN = Number(owedLocal || owed || 0);
    const paidN = Number(paidLocal || 0);
    if (!Number.isFinite(owedN) || !Number.isFinite(paidN)) return 0;
    return Math.max(0, owedN - paidN);
}

export function isNudgeDue(input: {
    now: number;
    createdAt: string;
    lastSentAt: string | null | undefined;
    sentCount: number;
}): boolean {
    if (input.sentCount >= MAX_REMINDERS) return false;
    const last = input.lastSentAt ? Date.parse(input.lastSentAt) : NaN;
    if (Number.isFinite(last)) {
        return input.now - last >= REPEAT_REMINDER_AFTER_DAYS * DAY_MS;
    }
    const created = Date.parse(input.createdAt);
    if (!Number.isFinite(created)) return false;
    return input.now - created >= FIRST_REMINDER_AFTER_DAYS * DAY_MS;
}

/**
 * Can this row be nudged at all (push or share sheet)? Matches
 * lib/splitReminders.canSendReminder minus the isCreator check — the cron
 * decides the audience separately.
 *
 * Pending proof (`submitted`) is skipped for AUTOMATED pushes only: the
 * debtor has already acted and the creator needs to confirm, not chase.
 * The in-app button stays available; this flag is the push-only gate.
 */
export function isParticipantNudgeable(input: {
    isSelf: boolean;
    billStatus: string;
    participantStatus: string;
    remaining: number;
    proofStatus?: string | null;
    skipPendingProof?: boolean;
}): boolean {
    if (input.isSelf) return false;
    if (input.billStatus !== 'open') return false;
    if (input.participantStatus === 'declined') return false;
    if (input.participantStatus === 'paid') return false;
    if (input.skipPendingProof && input.proofStatus === 'submitted') return false;
    return input.remaining > 0.009;
}

export function formatMoney(amount: number, currency: string): string {
    const code = (currency || 'GBP').trim().toUpperCase() || 'GBP';
    try {
        return new Intl.NumberFormat('en-GB', { style: 'currency', currency: code }).format(amount);
    } catch {
        return `${code} ${amount.toFixed(2)}`;
    }
}

export function interpolate(template: string, vars: Record<string, string>): string {
    return template.replace(/\{(\w+)\}/g, (whole, key: string) => vars[key] ?? whole);
}

export function pickLang(language: string | null | undefined, available: Record<string, unknown>): string {
    const lang = (language || 'en').trim().toLowerCase().slice(0, 2);
    return lang && lang in available ? lang : 'en';
}

export type ReminderKind = 'debtor' | 'creator';

export interface ReminderCandidate {
    participantId: string;
    billId: string;
    billTitle: string;
    billStatus: string;
    billCreatedAt: string;
    billCurrency: string;
    creatorId: string;
    userId: string | null;
    contactName: string;
    isSelf: boolean;
    participantStatus: string;
    proofStatus: string | null;
    remaining: number;
    remainingCurrency: string;
    lastRemindedAt: string | null;
    reminderCount: number;
}

export interface ReminderLogRow {
    participantId: string;
    recipientUserId: string;
    kind: ReminderKind;
    sentAt: string;
}

export interface PlannedSend {
    kind: ReminderKind;
    recipientUserId: string;
    participantId: string;
    billId: string;
    billCreatedAt: string;
    wave: number;
    amount: string;
    name: string;
    title: string;
}

function laterIso(a: string | null | undefined, b: string | null | undefined): string | null {
    const ams = a ? Date.parse(a) : NaN;
    const bms = b ? Date.parse(b) : NaN;
    const aOk = Number.isFinite(ams);
    const bOk = Number.isFinite(bms);
    if (aOk && bOk) return ams >= bms ? (a as string) : (b as string);
    if (aOk) return a as string;
    if (bOk) return b as string;
    return null;
}

function logsFor(
    logs: ReminderLogRow[],
    participantId: string,
    recipientUserId: string,
    kind: ReminderKind,
): ReminderLogRow[] {
    return logs.filter(
        (l) => l.participantId === participantId && l.recipientUserId === recipientUserId && l.kind === kind,
    );
}

/**
 * Who should be pushed this run. At most one send per recipient so a creator
 * with three unsettled friends is not hit with three banners at once — the
 * oldest due row wins, the rest wait for the next run.
 */
export function planSends(input: {
    now: number;
    candidates: ReminderCandidate[];
    logs: ReminderLogRow[];
    optedOut: Set<string>;
    tokenUserIds: Set<string>;
}): PlannedSend[] {
    const due: PlannedSend[] = [];

    for (const c of input.candidates) {
        if (!isParticipantNudgeable({
            isSelf: c.isSelf,
            billStatus: c.billStatus,
            participantStatus: c.participantStatus,
            remaining: c.remaining,
            proofStatus: c.proofStatus,
            skipPendingProof: true,
        })) continue;

        const amount = formatMoney(c.remaining, c.remainingCurrency);
        const name = (c.contactName || '').trim() || 'a friend';

        if (c.userId && input.tokenUserIds.has(c.userId) && !input.optedOut.has(c.userId)) {
            const debtorLogs = logsFor(input.logs, c.participantId, c.userId, 'debtor');
            const sentCount = debtorLogs.length;
            const lastSentAt = debtorLogs.reduce<string | null>(
                (acc, row) => laterIso(acc, row.sentAt),
                null,
            );
            if (isNudgeDue({ now: input.now, createdAt: c.billCreatedAt, lastSentAt, sentCount })) {
                due.push({
                    kind: 'debtor',
                    recipientUserId: c.userId,
                    participantId: c.participantId,
                    billId: c.billId,
                    billCreatedAt: c.billCreatedAt,
                    wave: sentCount + 1,
                    amount,
                    name,
                    title: c.billTitle,
                });
            }
        }

        if (
            c.creatorId
            && input.tokenUserIds.has(c.creatorId)
            && !input.optedOut.has(c.creatorId)
            && c.creatorId !== c.userId
        ) {
            const creatorLogs = logsFor(input.logs, c.participantId, c.creatorId, 'creator');
            const sentCount = Math.max(c.reminderCount, creatorLogs.length);
            const lastSentAt = laterIso(
                c.lastRemindedAt,
                creatorLogs.reduce<string | null>((acc, row) => laterIso(acc, row.sentAt), null),
            );
            if (isNudgeDue({ now: input.now, createdAt: c.billCreatedAt, lastSentAt, sentCount })) {
                due.push({
                    kind: 'creator',
                    recipientUserId: c.creatorId,
                    participantId: c.participantId,
                    billId: c.billId,
                    billCreatedAt: c.billCreatedAt,
                    wave: sentCount + 1,
                    amount,
                    name,
                    title: c.billTitle,
                });
            }
        }
    }

    // Oldest bill first so a long-unsettled row isn't starved by a newer one.
    due.sort((a, b) => Date.parse(a.billCreatedAt) - Date.parse(b.billCreatedAt));

    const seen = new Set<string>();
    const out: PlannedSend[] = [];
    for (const send of due) {
        if (seen.has(send.recipientUserId)) continue;
        seen.add(send.recipientUserId);
        out.push(send);
    }
    return out;
}

export interface SplitPushCopy { title: string; body: string }

export const DEBTOR_PUSH_COPY: Record<string, SplitPushCopy> = {
    en: { title: 'You still owe {amount}', body: '{title} is still outstanding. Open Stash to settle up.' },
    ar: { title: 'لا يزال عليك {amount}', body: '{title} لا يزال مستحقًا. افتح Stash للتسوية.' },
    de: { title: 'Du schuldest noch {amount}', body: '{title} ist noch offen. Öffne Stash, um auszugleichen.' },
    es: { title: 'Aún debes {amount}', body: '{title} sigue pendiente. Abre Stash para saldarlo.' },
    fr: { title: 'Tu dois encore {amount}', body: '{title} est encore en attente. Ouvre Stash pour régler.' },
    it: { title: 'Devi ancora {amount}', body: '{title} è ancora da saldare. Apri Stash per pagare.' },
    nl: { title: 'Je bent {amount} nog verschuldigd', body: '{title} staat nog open. Open Stash om af te rekenen.' },
    tr: { title: 'Hâlâ {amount} borcun var', body: '{title} hâlâ ödenmedi. Ödemek için Stash’i aç.' },
};

export const CREATOR_PUSH_COPY: Record<string, SplitPushCopy> = {
    en: { title: '{name} still owes you {amount}', body: 'A reminder on {title} might help them settle up.' },
    ar: { title: 'لا يزال {name} مدينًا لك بـ {amount}', body: 'تذكير بخصوص {title} قد يساعدهم على التسوية.' },
    de: { title: '{name} schuldet dir noch {amount}', body: 'Eine Erinnerung zu {title} könnte helfen.' },
    es: { title: '{name} aún te debe {amount}', body: 'Un recordatorio sobre {title} podría ayudar a saldarlo.' },
    fr: { title: '{name} te doit encore {amount}', body: 'Un rappel pour {title} pourrait aider à régler.' },
    it: { title: '{name} ti deve ancora {amount}', body: 'Un promemoria su {title} potrebbe aiutare a saldare.' },
    nl: { title: '{name} is je nog {amount} verschuldigd', body: 'Een herinnering over {title} kan helpen.' },
    tr: { title: '{name} sana hâlâ {amount} borçlu', body: '{title} için bir hatırlatma ödemeyi hızlandırabilir.' },
};

export function renderSplitPush(
    kind: ReminderKind,
    language: string | null | undefined,
    vars: { amount: string; name: string; title: string },
): SplitPushCopy {
    const table = kind === 'debtor' ? DEBTOR_PUSH_COPY : CREATOR_PUSH_COPY;
    const lang = pickLang(language, table);
    const copy = table[lang] ?? table.en;
    return {
        title: interpolate(copy.title, vars),
        body: interpolate(copy.body, vars),
    };
}
