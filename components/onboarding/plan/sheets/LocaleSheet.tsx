// components/onboarding/plan/sheets/LocaleSheet.tsx
//
// Language and currency, reachable from the welcome chip. Both default to the
// device and are separate preferences — someone in Germany may want the app in
// English, and someone in the UK may want it in French.
//
// Currency here changes the SYMBOL the plan is written in. It does not convert
// anything: the student is typing amounts from their own bank, so re-labelling
// them is the correct and only behaviour.

import React from 'react';
import { View } from 'react-native';
import { CURRENCY_LIST } from '../../../../constants/Currencies';
import { LANGUAGES } from '../../../../constants/i18n/languages';
import { Text } from '../../../Text';
import { Chip } from '../ui/Chip';
import { PlanButton } from '../ui/PlanFooter';
import { PlanSheet } from '../ui/PlanSheet';
import { planStyles as p } from '../ui/planStyles';

export interface LocaleSheetProps {
    visible: boolean;
    onClose: () => void;
    currencyCode: string;
    languageCode: string;
    onPickCurrency: (code: string, symbol: string) => void;
    onPickLanguage: (code: string) => void;
}

export function LocaleSheet({
    visible,
    onClose,
    currencyCode,
    languageCode,
    onPickCurrency,
    onPickLanguage,
}: LocaleSheetProps) {
    return (
        // Fixed footer: on small phones the chip lists push a trailing button
        // below the fold.
        <PlanSheet visible={visible} onClose={onClose} title="Language and currency" footer={<PlanButton title="Save changes" onPress={onClose} />}>
            <Text style={p.label}>Follows your device settings. Change either here.</Text>

            <View style={p.stack8}>
                <Text style={p.labelPrimary}>Currency</Text>
                <View style={p.wrapRow}>
                    {CURRENCY_LIST.map((currency) => (
                        <Chip
                            key={currency.code}
                            label={`${currency.symbol} ${currency.code}`}
                            rawLabel
                            selected={currency.code === currencyCode}
                            onPress={() => onPickCurrency(currency.code, currency.symbol)}
                        />
                    ))}
                </View>
            </View>

            <View style={p.stack8}>
                <Text style={p.labelPrimary}>Language</Text>
                <View style={p.wrapRow}>
                    {LANGUAGES.filter(language => !language.rtl).map((language) => (
                        <Chip
                            key={language.code}
                            label={language.nativeName}
                            rawLabel
                            selected={language.code === languageCode}
                            onPress={() => onPickLanguage(language.code)}
                            accessibilityLabel={language.englishName}
                        />
                    ))}
                </View>
            </View>
        </PlanSheet>
    );
}

export default LocaleSheet;
