// Direct story sharing to Instagram and Snapchat via their App-to-App
// pasteboard flows (see modules/story-share). Availability checks gate the
// buttons in ShareProfileSheet — both return false on the simulator, on
// Android, and when the target app isn't installed, in which case the sheet
// falls back to the generic OS share sheet.
//
// Registration notes (founder action, optional but recommended):
//   - Instagram officially wants a Facebook App ID passed as
//     `source_application`. Sharing works without one on current IG builds,
//     but registering at developers.facebook.com future-proofs it.
//   - Snapchat Creative Kit officially wants a Snap Kit client ID
//     (kit.snapchat.com). The pasteboard flow works without one on current
//     Snapchat builds; register to be safe.
// Drop the IDs into the constants below when available — no other change.

import { Platform } from 'react-native';
import { StoryShare } from '../modules/story-share';

const FACEBOOK_APP_ID = '4457284611266529'; // developers.facebook.com — passed to IG as source_application
const SNAPCHAT_CLIENT_ID = '2ae66549-3cf9-4c64-b8a9-093f281bec9e'; // kit.snapchat.com — Creative Kit client ID

const INSTAGRAM_SCHEME = 'instagram-stories://share';
const SNAPCHAT_SCHEME = 'snapchat://creativekit/preview/1';

function instagramShareUrl(): string {
    return FACEBOOK_APP_ID
        ? `${INSTAGRAM_SCHEME}?source_application=${encodeURIComponent(FACEBOOK_APP_ID)}`
        : INSTAGRAM_SCHEME;
}

export async function isInstagramStoriesAvailable(): Promise<boolean> {
    if (Platform.OS !== 'ios' || !StoryShare) return false;
    try {
        return await StoryShare.canOpen(INSTAGRAM_SCHEME);
    } catch {
        return false;
    }
}

export async function isSnapchatAvailable(): Promise<boolean> {
    if (Platform.OS !== 'ios' || !StoryShare) return false;
    try {
        return await StoryShare.canOpen(SNAPCHAT_SCHEME);
    } catch {
        return false;
    }
}

/** Hand a captured story PNG to Instagram Stories. Resolves false if IG can't be opened. */
export async function shareToInstagramStory(imageUri: string): Promise<boolean> {
    if (Platform.OS !== 'ios' || !StoryShare) return false;
    return StoryShare.shareToStory(
        instagramShareUrl(),
        imageUri,
        'com.instagram.sharedSticker.backgroundImage',
        {},
    );
}

/** Hand a captured story PNG to Snapchat's Creative Kit preview. Resolves false if Snapchat can't be opened. */
export async function shareToSnapchat(imageUri: string): Promise<boolean> {
    if (Platform.OS !== 'ios' || !StoryShare) return false;
    const extra: Record<string, string> = {};
    if (SNAPCHAT_CLIENT_ID) {
        extra['com.snapchat.creativekit.clientID'] = SNAPCHAT_CLIENT_ID;
    }
    return StoryShare.shareToStory(
        SNAPCHAT_SCHEME,
        imageUri,
        'com.snapchat.creativekit.backgroundImage',
        extra,
    );
}
