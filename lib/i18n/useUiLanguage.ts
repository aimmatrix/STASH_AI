import { useSyncExternalStore } from 'react';
import { getActiveTranslationLanguage, subscribeActiveLanguage } from './translationStore';

/** For presentational copy/date labels without subscribing to auth or financial state. */
export function useUiLanguage() {
    return useSyncExternalStore(subscribeActiveLanguage, getActiveTranslationLanguage, getActiveTranslationLanguage);
}
