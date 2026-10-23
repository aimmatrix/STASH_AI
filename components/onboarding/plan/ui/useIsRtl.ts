// components/onboarding/plan/ui/useIsRtl.ts
//
// Right-to-left for the active UI language, without LanguageContext (which
// loads the network context and its native module). Same subscription the
// shared Pressable uses, so a language change re-renders the caller.

import { useSyncExternalStore } from 'react';
import { isRtlLanguage } from '../../../../constants/i18n/languages';
import { getActiveTranslationLanguage, subscribeActiveLanguage } from '../../../../lib/i18n/translationStore';

export function useIsRtl(): boolean {
    const language = useSyncExternalStore(subscribeActiveLanguage, getActiveTranslationLanguage, getActiveTranslationLanguage);
    return isRtlLanguage(language);
}
