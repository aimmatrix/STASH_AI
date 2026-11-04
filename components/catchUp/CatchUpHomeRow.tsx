// components/catchUp/CatchUpHomeRow.tsx
//
// Home's one neutral catch-up entry: a quiet navigation row ("Catch up on your
// spending ›"), never a card and never a second dominant action. Home decides when
// it may show (lib/homeNextStep.catchUpRowAllowed: the first-money-action and
// scan-first cards own a new account's attention); this draws it.
//
// Flag off: renders nothing, and the hooks below are not even created.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { border, radius, surface, text } from '../../constants/designTokens';
import { isRtlLanguage } from '../../constants/i18n/languages';
import { useCatchUpHomeSnapshot } from '../../hooks/useCatchUpHome';
import { deriveCatchUpRow } from '../../lib/catchUpJourney';
import { fillTokens, getActiveTranslationLanguage, translateUiString } from '../../lib/i18n/translationStore';
import { isCatchUpPilotEnabled } from '../../lib/featureFlags';
import { Pressable } from '../Pressable';
import { Text } from '../Text';

export function CatchUpHomeRow({ visible, onPress }: { visible: boolean; onPress: () => void }) {
    if (!isCatchUpPilotEnabled() || !visible) return null;
    return <Row onPress={onPress} />;
}

function Row({ onPress }: { onPress: () => void }) {
    const home = useCatchUpHomeSnapshot();
    if (!home) return null;
    const model = deriveCatchUpRow({
        enabled: home.status.enabled,
        ready: home.status.ready,
        draftCount: home.draftCount,
        today: home.status.today,
        creditedDayCount: home.status.creditedDayCount,
        daysSinceLastCredit: home.daysSinceLastCredit,
    });
    if (!model) return null;

    const title = translateUiString(model.title);
    const sub = fillTokens(translateUiString(model.sub), { '{count}': String(home.draftCount) });
    const isRtl = isRtlLanguage(getActiveTranslationLanguage());
    return (
        <Pressable
            onPress={onPress}
            style={styles.card}
            testID="catchup-home-row"
            accessibilityRole="button"
            accessibilityLabel={`${title}. ${sub}`}
        >
            <View style={styles.row}>
                <View style={styles.labels}>
                    <Text translate={false} style={styles.name}>{title}</Text>
                    <Text translate={false} style={styles.sub}>{sub}</Text>
                </View>
                <Svg width={14} height={14} viewBox="0 0 16 16" fill="none" stroke={text.secondary} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                    <Path d={isRtl ? 'M10 3L5 8l5 5' : 'M6 3l5 5-5 5'} />
                </Svg>
            </View>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    card: { borderRadius: radius.panel, backgroundColor: surface.card, borderWidth: 1, borderColor: border.hairline, overflow: 'hidden', marginTop: 12 },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 56, paddingHorizontal: 16, paddingVertical: 10 },
    labels: { flexShrink: 1, gap: 2 },
    name: { color: text.primary, fontSize: 15, lineHeight: 20, fontFamily: 'Inter_500Medium' },
    sub: { color: text.secondary, fontSize: 13, lineHeight: 18, fontFamily: 'Inter_400Regular' },
});
