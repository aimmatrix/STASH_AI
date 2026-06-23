// components/RoundupToast.tsx — global "round-up swept" confirmation.
//
// Mounted once in app/_layout.tsx's modal layer (inside CurrencyProvider, so
// useCurrency is safe; inert until an event fires). Listens for ROUNDUP_SWEPT_EVENT
// emitted by lib/roundupSweep.ts and flashes a brief toast so the user actually
// SEES the spare change land in their pot — the whole point of the feature is
// the visible saving "win", and the expense surfaces close before the async
// sweep resolves, so the confirmation has to live at the root.

import { PiggyBank } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Animated, DeviceEventEmitter, Platform, StyleSheet } from 'react-native';
import { useCurrency } from '../context/CurrencyContext';
import { translateUiString } from '../lib/i18n/translationStore';
import { ROUNDUP_SWEPT_EVENT, type RoundupSweptEvent } from '../lib/roundupSweep';
import { Text } from './Text';

export function RoundupToast() {
    const { currencySymbol } = useCurrency();
    const [msg, setMsg] = useState<RoundupSweptEvent | null>(null);
    const opacity = useRef(new Animated.Value(0)).current;
    const translateY = useRef(new Animated.Value(-12)).current;
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        const sub = DeviceEventEmitter.addListener(ROUNDUP_SWEPT_EVENT, (e: RoundupSweptEvent) => {
            setMsg(e);
            opacity.setValue(0);
            translateY.setValue(-12);
            Animated.parallel([
                Animated.timing(opacity, { toValue: 1, duration: 220, useNativeDriver: true }),
                Animated.spring(translateY, { toValue: 0, useNativeDriver: true, friction: 7 }),
            ]).start();
            if (timer.current) clearTimeout(timer.current);
            timer.current = setTimeout(() => {
                Animated.timing(opacity, { toValue: 0, duration: 320, useNativeDriver: true }).start(
                    ({ finished }) => { if (finished) setMsg(null); },
                );
            }, 2800);
        });
        return () => {
            sub.remove();
            if (timer.current) clearTimeout(timer.current);
        };
    }, [opacity, translateY]);

    if (!msg) return null;

    return (
        <Animated.View
            pointerEvents="none"
            style={[styles.wrap, { opacity, transform: [{ translateY }] }]}
        >
            <PiggyBank size={16} color="#10B981" />
            <Text style={styles.text} numberOfLines={1}>
                {translateUiString('Rounded up')} {currencySymbol}{msg.amount.toFixed(2)}{' '}
                {translateUiString('into')} {msg.potName} 🪙
            </Text>
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    wrap: {
        position: 'absolute',
        top: Platform.OS === 'ios' ? 64 : 40,
        alignSelf: 'center',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        maxWidth: '90%',
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 999,
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: '#10B98155',
        shadowColor: '#000000',
        shadowOpacity: 0.3,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
        elevation: 8,
        zIndex: 9999,
    },
    text: {
        flexShrink: 1,
        color: '#FFFFFF',
        fontSize: 13.5,
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
    },
});
