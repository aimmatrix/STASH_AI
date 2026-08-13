export interface ChatListItem {
    id: string;
}

export interface ChatListActivity {
    lastActivityAt: string | null;
}

function activityTime(activity: ChatListActivity | undefined): number {
    if (!activity?.lastActivityAt) return Number.NEGATIVE_INFINITY;
    const timestamp = Date.parse(activity.lastActivityAt);
    return Number.isNaN(timestamp) ? Number.NEGATIVE_INFINITY : timestamp;
}

/**
 * Orders group chats like a messaging inbox: the conversation with the latest
 * message appears first. Chats without messages retain their existing order at
 * the bottom of the list.
 */
export function orderChatsByRecentActivity<T extends ChatListItem>(
    items: readonly T[],
    activityById: Readonly<Record<string, ChatListActivity | undefined>>,
): T[] {
    return items
        .map((item, index) => ({
            item,
            index,
            activityAt: activityTime(activityById[item.id]),
        }))
        .sort((left, right) => {
            if (left.activityAt === right.activityAt) return left.index - right.index;
            if (left.activityAt === Number.NEGATIVE_INFINITY) return 1;
            if (right.activityAt === Number.NEGATIVE_INFINITY) return -1;
            return right.activityAt - left.activityAt;
        })
        .map(({ item }) => item);
}
