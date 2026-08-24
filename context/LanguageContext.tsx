import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { I18nManager } from 'react-native';
import { DEFAULT_LANGUAGE, isRtlLanguage, type LanguageCode } from '../constants/i18n/languages';
import { STRINGS, EN_STRINGS, hasStringKey, type StringKey } from '../constants/i18n/strings';
import { useIncomeMode } from '../hooks/useIncomeMode';
import {
    getCachedLanguage,
    onLanguageChange,
    resolveLanguage,
    setUserLanguageOverride,
} from '../lib/languageService';
import { supabase } from '../lib/supabase';
import { setActiveTranslationLanguage } from '../lib/i18n/translationStore';
import { refreshWidgetSnapshot } from '../lib/widgetSnapshot';

// Mirrors context/CurrencyContext.tsx. Holds the active UI language, persists the
// user's choice to profiles.language + AsyncStorage, and exposes a bound translate
// helper. Keep this provider near RegionProvider/CurrencyProvider in app/_layout.

interface LanguageContextType {
    language: LanguageCode;
    setLanguage: (code: LanguageCode) => Promise<void>;
    /** Bound translate: t(key) in the current language with English fallback. */
    t: (key: StringKey) => string;
    /** True when the active language is right-to-left (Arabic). */
    isRtl: boolean;
    loading: boolean;
}

const LanguageContext = createContext<LanguageContextType>({
    language: DEFAULT_LANGUAGE,
    setLanguage: async () => { },
    t: (key) => EN_STRINGS[key] ?? key,
    isRtl: false,
    loading: true,
});

export const useLanguage = () => useContext(LanguageContext);

/**
 * Convenience hook for components that only need the translate function + language.
 *
 * `tm` is the mode-aware variant: for a key `k` it returns `t('k__nosalary')` when the
 * user's income mode is non-salary AND that variant exists, otherwise plain `t(k)`.
 * Deliberately boring — one naming convention, no nested dictionaries — so a key only
 * needs a variant when the neutral rewrite genuinely can't serve both audiences.
 */
export const useTranslation = () => {
    const { t, language, isRtl } = useContext(LanguageContext);
    const { isNonSalary } = useIncomeMode();

    const tm = useCallback(
        (key: StringKey) => {
            if (!isNonSalary) return t(key);
            const variant = `${key}__nosalary`;
            return hasStringKey(variant) ? t(variant) : t(key);
        },
        [t, isNonSalary],
    );

    return { t, tm, language, isRtl };
};

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [language, setLanguageState] = useState<LanguageCode>(() => {
        const initial = getCachedLanguage()?.code ?? DEFAULT_LANGUAGE;
        // Sync the global auto-translator on first render so the very first paint
        // is already in the right language (no English flash when one is cached).
        setActiveTranslationLanguage(initial);
        return initial;
    });
    const [loading, setLoading] = useState(true);

    // Resolve on mount (override → profile → device → default) and subscribe to
    // changes published by languageService (e.g. after sign-in re-resolution).
    useEffect(() => {
        let active = true;
        resolveLanguage()
            .then((r) => { if (active) { setActiveTranslationLanguage(r.code); setLanguageState(r.code); } })
            .catch(() => { /* resolveLanguage never throws; defensive */ })
            .finally(() => { if (active) setLoading(false); });

        const unsub = onLanguageChange((r) => {
            if (active) { setActiveTranslationLanguage(r.code); setLanguageState(r.code); }
        });
        return () => { active = false; unsub(); };
    }, []);

    // Re-resolve whenever auth state changes so a signed-in user's saved language
    // takes over from the device default (mirrors CurrencyContext.fetchCurrency).
    useEffect(() => {
        const { data: sub } = supabase.auth.onAuthStateChange(() => {
            resolveLanguage().catch(() => { /* best-effort */ });
        });
        return () => sub.subscription.unsubscribe();
    }, []);

    // Stable identity: reads only its argument + stable setters.
    const setLanguage = useCallback(async (code: LanguageCode) => {
        // Optimistic local update so the UI re-renders immediately. Set the global
        // auto-translator's active language BEFORE the state update so the re-render
        // already paints in the new language.
        setActiveTranslationLanguage(code);
        setLanguageState(code);
        // The home-screen widget's labels/values are pre-translated at write
        // time — re-write NOW so the widget switches language with the app
        // instead of on the next dashboard derivation.
        void refreshWidgetSnapshot();
        try {
            await setUserLanguageOverride(code);

            const { data: { user } } = await supabase.auth.getUser();
            if (user) {
                const { error } = await supabase
                    .from('profiles')
                    .update({ language: code })
                    .eq('id', user.id);
                if (error) console.error('Error updating language in Supabase:', error);
            }

            // Note: full RTL layout flip (I18nManager.forceRTL) requires an app
            // reload to take effect on native, so we do NOT force it live here —
            // text still renders correctly LTR. Apply forceRTL at startup based on
            // the resolved language if/when full RTL layout is rolled out.
            void I18nManager;
        } catch (error) {
            console.error('Error setting language:', error);
        }
    }, []);

    const t = useCallback(
        (key: StringKey) => STRINGS[language]?.[key] ?? EN_STRINGS[key] ?? key,
        [language],
    );

    const isRtl = isRtlLanguage(language);

    const value = useMemo(
        () => ({ language, setLanguage, t, isRtl, loading }),
        [language, setLanguage, t, isRtl, loading],
    );

    return (
        <LanguageContext.Provider value={value}>
            {children}
        </LanguageContext.Provider>
    );
};
