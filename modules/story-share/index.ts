// JS entry for the local story-share Expo module. Prefer the higher-level
// helpers in lib/storyShare.ts over calling this directly.

import { requireOptionalNativeModule } from 'expo-modules-core';

interface StoryShareNativeModule {
    canOpen(url: string): Promise<boolean>;
    shareToStory(
        url: string,
        imagePath: string,
        imageKey: string,
        extraItems: Record<string, string>,
    ): Promise<boolean>;
}

// Optional so JS never throws at import time (e.g. in Jest or on a build that
// predates the module) — callers treat null as "not available".
export const StoryShare = requireOptionalNativeModule<StoryShareNativeModule>('StoryShare');
