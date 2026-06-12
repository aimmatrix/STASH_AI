// Share-my-profile / invite-a-friend sheet. Used by the Profile header share
// button and the Friends empty-state invite button so the message and the
// "needs a username" guard never drift apart.

import { Alert, Share } from 'react-native';

export async function shareMyProfile(
    username: string | null | undefined,
    nickname?: string | null,
): Promise<void> {
    if (!username) {
        Alert.alert('Set a username first', "You need a username so people know who they're adding.");
        return;
    }
    const displayName = nickname || username;
    const deepLink = `stashai://add-friend/${encodeURIComponent(username)}`;
    const webLink = `https://stashai.app/u/${encodeURIComponent(username)}`;
    const message = `Add me on Stash AI 🤝\n${displayName} · @${username}\n${webLink}`;
    try {
        await Share.share({ message, url: deepLink, title: 'Add me on Stash AI' });
    } catch {
        /* user cancelled — silent */
    }
}
