import { X } from 'lucide-react-native';
import React from 'react';
import { View } from 'react-native';
import { text as ink } from '../../constants/designTokens';
import { translateUiString as t } from '../../lib/i18n/translationStore';
import { Pressable } from '../Pressable';
import { accessScreenStyles as styles } from './accessStyles';

export function AccessCloseButton({ onPress }: { onPress: () => void }) {
    return (
        <View style={styles.topRow}>
            <Pressable ph-label="access.close" onPress={onPress} hitSlop={12} accessibilityRole="button"
                accessibilityLabel={t('Close')} style={styles.close} testID="access-close">
                <X size={16} color={ink.secondary} strokeWidth={2.4} />
            </Pressable>
        </View>
    );
}
