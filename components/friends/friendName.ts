/**
 * components/friends/friendName.ts
 *
 * Best short name for toasts and dialog titles: a first name where we have
 * one, otherwise the @handle. Shared by the Friends screen and the Home
 * friend-request card so both say "You're now friends with Sam" the same way.
 */

import type { FriendRow } from '../../hooks/useFriends';

export function friendShortName(row: Pick<FriendRow, 'nickname' | 'full_name' | 'username'>): string {
    const nickname = row.nickname?.trim();
    if (nickname) return nickname.split(' ')[0];
    const full = row.full_name?.trim();
    if (full) return full.split(' ')[0];
    return `@${row.username}`;
}
