export interface MessageReceipt {
    messageId: string;
    readByCount: number;
    totalOthers: number;
    /** 'delivered' (none read), 'partial' (some), 'read' (all). */
    state: 'delivered' | 'partial' | 'read';
}

export interface OwnMessageForReceipt {
    id: string;
    created_at: string;
    sender_id: string;
}

interface ViewRow {
    user_id: string;
    last_viewed_at: string;
}

/** Normalize auth/DB ids so mixed-case UUID strings still match. */
export function normalizeUserId(id: string | null | undefined): string {
    return (id ?? '').trim().toLowerCase();
}

/** Build unique member ids for a goal (owner + contributors). */
export function buildAllGoalMemberIds(ownerId: string | null | undefined, contributorIds: string[]): string[] {
    const seen = new Set<string>();
    const ids: string[] = [];
    const add = (raw: string | null | undefined) => {
        const trimmed = (raw ?? '').trim();
        const norm = normalizeUserId(trimmed);
        if (!norm || seen.has(norm)) return;
        seen.add(norm);
        ids.push(trimmed);
    };
    add(ownerId);
    contributorIds.forEach(add);
    return ids;
}

/** Dedupe member ids from get_shared_goal_detail contributors JSON. */
export function extractUniqueMemberIdsFromGoalDetail(
    data: { contributors?: Array<{ user_id?: string | null }> } | null | undefined,
): string[] {
    const seen = new Set<string>();
    const ids: string[] = [];
    (data?.contributors ?? []).forEach((row) => {
        const trimmed = (row.user_id ?? '').trim();
        const norm = normalizeUserId(trimmed);
        if (!norm || seen.has(norm)) return;
        seen.add(norm);
        ids.push(trimmed);
    });
    return ids;
}

/** Unique normalized ids from a list. */
export function uniqueNormalizedIds(ids: string[]): string[] {
    const seen = new Set<string>();
    const out: string[] = [];
    ids.forEach((raw) => {
        const norm = normalizeUserId(raw);
        if (!norm || seen.has(norm)) return;
        seen.add(norm);
        out.push(norm);
    });
    return out;
}

/** Non-sender humans who have sent a message or opened the chat. */
export function countEngagedOthers(
    chatParticipantIds: string[],
    viewUserIds: string[],
    senderNorm: string,
): number {
    const engaged = new Set<string>();
    [...chatParticipantIds, ...viewUserIds].forEach((raw) => {
        const norm = normalizeUserId(raw);
        if (norm && norm !== senderNorm) engaged.add(norm);
    });
    return engaged.size;
}

/**
 * How many people (besides the sender) should eventually read this message?
 *
 * The sender is never counted. Silent ghost members — people who are in the
 * DB roster but have never sent a message in this chat — are also excluded:
 * the receipt should reflect the conversation the sender is actually having,
 * not every dormant account that joined and disappeared.
 *
 * Fallback: if nobody else has typed yet (brand-new chat, first message), use
 * the full DB roster so the denominator is right from the first send.
 */
/**
 * Same recipient-resolution logic as resolveTotalOthers, but returns the
 * actual set of recipient ids (not just the count) — D2 needs this so the
 * numerator (readByUserIds) and denominator (totalOthers) are always
 * filtered against the exact same current-member set. Without this, a
 * departed member's stale `last_viewed_at` row in `views` could still count
 * toward readByCount (built from ALL view rows) even though they're no
 * longer part of the totalOthers denominator — quietly faking a "Read".
 */
export function resolveRecipientIds(
    dbMemberIds: string[],
    chatParticipantIds: string[],
    viewUserIds: string[],
    senderId: string | null | undefined,
): string[] {
    const senderNorm = normalizeUserId(senderId);
    const dbRecipients = uniqueNormalizedIds(dbMemberIds).filter((id) => id !== senderNorm);
    if (dbRecipients.length === 0) return [];

    const dbSet = new Set(dbRecipients);
    // 1) Typers — members who have sent a message in this chat (excl. sender).
    //    These are the people the sender is actively conversing with; silent
    //    observers are filtered out so the receipt reflects that conversation.
    const typers = uniqueNormalizedIds(chatParticipantIds).filter(
        (id) => id !== senderNorm && dbSet.has(id),
    );
    if (typers.length > 0) return typers;

    // 2) Viewers — nobody else has typed, but some members have at least
    //    opened the chat. Use them as the recipient set.
    const viewers = uniqueNormalizedIds(viewUserIds).filter(
        (id) => id !== senderNorm && dbSet.has(id),
    );
    if (viewers.length > 0) return viewers;

    // 3) Brand-new chat — no engagement at all. Fall back to the full roster
    //    so the first message shows a real denominator.
    return dbRecipients;
}

export function resolveTotalOthers(
    dbMemberIds: string[],
    chatParticipantIds: string[],
    viewUserIds: string[],
    senderId: string | null | undefined,
): number {
    return resolveRecipientIds(dbMemberIds, chatParticipantIds, viewUserIds, senderId).length;
}

export function computeMessageReceipt(
    latestOwnMessage: OwnMessageForReceipt,
    dbMemberIds: string[],
    chatParticipantIds: string[],
    views: ViewRow[],
    viewerId: string | null | undefined,
): MessageReceipt {
    const senderNorm = normalizeUserId(viewerId ?? latestOwnMessage.sender_id);
    const viewUserIds = views.map((v) => v.user_id);
    const recipientIds = resolveRecipientIds(
        dbMemberIds,
        chatParticipantIds,
        viewUserIds,
        senderNorm,
    );
    const recipientSet = new Set(recipientIds);
    const totalOthers = recipientIds.length;

    const messageTime = new Date(latestOwnMessage.created_at).getTime();
    const readByUserIds = new Set<string>();
    views.forEach((v) => {
        const viewUser = normalizeUserId(v.user_id);
        if (!viewUser || viewUser === senderNorm) return;
        // D2 — a view row for someone outside the resolved recipient set
        // (e.g. a member who has since left the goal) can't count as a read.
        if (!recipientSet.has(viewUser)) return;
        if (new Date(v.last_viewed_at).getTime() >= messageTime) {
            readByUserIds.add(viewUser);
        }
    });
    const readByCount = readByUserIds.size;

    let state: MessageReceipt['state'] = 'delivered';
    if (totalOthers === 0) state = 'delivered';
    else if (readByCount >= totalOthers) state = 'read';
    else if (readByCount > 0) state = 'partial';

    return { messageId: latestOwnMessage.id, readByCount, totalOthers, state };
}

export function formatReceipt(receipt: MessageReceipt | null): string {
    if (!receipt) return '';
    if (receipt.totalOthers === 0) return 'Delivered';
    if (receipt.state === 'read') return 'Read';
    if (receipt.state === 'partial') {
        return `Read by ${receipt.readByCount} of ${receipt.totalOthers}`;
    }
    return 'Delivered';
}
