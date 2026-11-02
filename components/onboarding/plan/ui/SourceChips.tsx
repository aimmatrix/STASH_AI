// components/onboarding/plan/ui/SourceChips.tsx
//
// "How did you hear about Stash?" on the account step: one optional, single-choice chip row
// under the sign-in choices. Tapping a chip only selects it (tap it again to clear it); the
// answer is recorded when a sign-up button is pressed (lib/plan/firstUseSource.ts
// recordAccountStepSource), so the person can still change it. Nothing here is required:
// signing up without a chip works exactly as before.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { text as textToken, type as typeToken } from '../../../../constants/designTokens';
import {
    ACQUISITION_OPTIONS,
    PREFER_NOT_TO_SAY_OPTION,
    type AcquisitionSource,
} from '../../../../lib/plan/firstUseSource';
import { translateUiString } from '../../../../lib/i18n/translationStore';
import { Text } from '../../../Text';
import { Chip } from './Chip';

const OPTIONS = [...ACQUISITION_OPTIONS, PREFER_NOT_TO_SAY_OPTION];

export interface SourceChipsProps {
    value: AcquisitionSource | null;
    onChange: (next: AcquisitionSource | null) => void;
}

export function SourceChips({ value, onChange }: SourceChipsProps) {
    return (
        <View style={styles.wrap} testID="save-source">
            <Text style={styles.question} accessibilityRole="header" maxFontSizeMultiplier={1.6}>
                How did you hear about Stash?
            </Text>
            <View style={styles.chips} testID="save-source-chips" accessibilityRole="radiogroup">
                {OPTIONS.map((option) => {
                    const brand = 'brand' in option && option.brand === true;
                    const label = brand ? option.label : translateUiString(option.label);
                    return (
                        <Chip
                            key={option.source}
                            label={label}
                            rawLabel
                            selected={value === option.source}
                            onPress={() => onChange(value === option.source ? null : option.source)}
                            accessibilityLabel={label}
                        />
                    );
                })}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: { gap: 10 },
    question: { ...typeToken.label, color: textToken.secondary },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});

export default SourceChips;
