import { Alert } from 'react-native';
import type { LanguageCode } from '../../constants/i18n/languages';
import { setUserLanguageOverride } from '../languageService';

/** Shared picker feedback: never report a failed device save as a saved choice. */
export async function selectLanguage(code: LanguageCode): Promise<void> {
    try {
        await setUserLanguageOverride(code);
    } catch (error) {
        const localFailure = (error as Error)?.message === 'LANGUAGE_LOCAL_SAVE_FAILED';
        Alert.alert('Language changed', localFailure
            ? 'Your language changed for now, but could not be saved on this device. Try again before closing the app.'
            : 'Your language is saved on this device. We could not save it to your account yet. We will retry when you return to the app.');
    }
}
