// Translates native Alert dialogs to the user's selected language.
//
// Alert.alert/Alert.prompt render native dialogs, not <Text>, so the global
// Text auto-translator (components/Text.tsx) never sees them. Instead we wrap
// the Alert statics ONCE at startup (imported for its side effect from
// app/_layout.tsx) and run title, message, and button labels through the same
// exact source-string lookup (lib/i18n/translationStore.translateUiString).
//
// Same semantics as <Text>: English is a no-op, unknown strings (including
// interpolated messages like `err.message`) pass through unchanged, and the
// active language is read synchronously at call time.

import { Alert, type AlertButton, type AlertOptions } from 'react-native';
import { translateUiString } from './translationStore';

type AlertType = 'default' | 'plain-text' | 'secure-text' | 'login-password';

const tr = (s: string | undefined): string | undefined =>
    typeof s === 'string' ? translateUiString(s) : s;

const trButtons = (buttons?: AlertButton[]): AlertButton[] | undefined =>
    buttons?.map((b) => (typeof b?.text === 'string' ? { ...b, text: translateUiString(b.text) } : b));

let patched = false;

export function installAlertTranslator(): void {
    if (patched) return;
    patched = true;

    const origAlert = Alert.alert.bind(Alert);
    Alert.alert = (title: string, message?: string, buttons?: AlertButton[], options?: AlertOptions) =>
        origAlert(tr(title) ?? title, tr(message), trButtons(buttons), options);

    // iOS-only; on Android RN's Alert.prompt throws, so only wrap when present.
    if (typeof Alert.prompt === 'function') {
        const origPrompt = Alert.prompt.bind(Alert);
        Alert.prompt = (
            title: string,
            message?: string,
            callbackOrButtons?: ((text: string) => void) | AlertButton[],
            type?: AlertType,
            defaultValue?: string,
            keyboardType?: string,
        ) =>
            origPrompt(
                tr(title) ?? title,
                tr(message),
                Array.isArray(callbackOrButtons) ? trButtons(callbackOrButtons) : callbackOrButtons,
                type,
                defaultValue,
                keyboardType,
            );
    }
}

installAlertTranslator();
