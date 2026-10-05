/**
 * app/debts.tsx — Debts & overdraft.
 *
 * The place a student can actually enter what they owe, including an
 * overdraft. Before this screen the only entry points were a dashboard FAB and
 * a tile that appears only once a debt already exists — so a user with an
 * overdraft and no tracked bank account had nowhere to start.
 *
 * Reached from Profile → Money tools. Registered as Stack.Screen name="debts"
 * in app/_layout.tsx.
 */

import type BottomSheet from '@gorhom/bottom-sheet';
import { Stack, router } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import React, { useCallback, useRef } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DebtBottomSheet } from '../components/DebtBottomSheet';
import { DebtsList } from '../components/DebtsList';
import { Pressable } from '../components/Pressable';
import { Text } from '../components/Text';
import { useCurrency } from '../context/CurrencyContext';
import { useDebtSummary } from '../hooks/useDebtSummary';
import { notifyDebtsChanged } from '../lib/debtEvents';
import { Analytics } from '../lib/analytics';
import { isFeatureAvailable } from '../lib/featureGates';
import { translateUiString } from '../lib/i18n/translationStore';
import { HOME_ROUTE, safeGoBack } from '../lib/navigation';

export default function DebtsScreen() {
    const { currencyCode, currencySymbol } = useCurrency();
    const { summary, loading, error, refetch } = useDebtSummary(currencyCode);

    // Every mutation on this screen goes through here: reload our own figures,
    // then tell the dashboard its debt tile is stale (lib/debtEvents.ts).
    const refresh = useCallback(() => {
        refetch();
        notifyDebtsChanged();
    }, [refetch]);
    const sheetRef = useRef<BottomSheet>(null);

    const openSheet = useCallback(() => {
        sheetRef.current?.expand();
    }, []);

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />

            <View style={styles.header}>
                <Pressable
                    onPress={() => safeGoBack(HOME_ROUTE)}
                    hitSlop={10}
                    style={styles.backBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Go back"
                >
                    <ArrowLeft size={22} color="#F9FAFB" />
                </Pressable>
                <Text style={styles.headerTitle}>{translateUiString('Debts & overdraft')}</Text>
                <View style={styles.backBtn} />
            </View>

            <View style={styles.body}>
                {loading && !summary ? (
                    <View style={styles.centered}>
                        <ActivityIndicator color="#10B981" />
                    </View>
                ) : error && !summary ? (
                    <View style={styles.centered}>
                        <Text style={styles.errorText}>{translateUiString('Could not load your debts.')}</Text>
                        <Pressable onPress={refresh} style={styles.retryBtn} accessibilityRole="button" accessibilityLabel="Retry">
                            <Text style={styles.retryText}>{translateUiString('Retry')}</Text>
                        </Pressable>
                    </View>
                ) : (
                    <DebtsList
                        active
                        summary={summary}
                        currencyCode={currencyCode}
                        onUpdate={refresh}
                    />
                )}
            </View>

            <View style={styles.footer}>
                <Pressable
                    onPress={openSheet}
                    style={styles.primaryBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Add debt or overdraft"
                >
                    <Text style={styles.primaryBtnText}>
                        {translateUiString('Add debt or overdraft')}
                    </Text>
                </Pressable>

                {isFeatureAvailable('debtHelp') ? (
                    <Pressable
                        onPress={() => { Analytics.debtAdviceOpened(); router.push('/debt-help'); }}
                        style={styles.secondaryLink}
                        accessibilityRole="button"
                        accessibilityLabel="Free money support"
                    >
                        <Text style={styles.secondaryLinkText}>
                            {translateUiString('Free money support')}
                        </Text>
                    </Pressable>
                ) : null}
            </View>

            {/* Mounted last, like app/assistant/[id].tsx and the dashboard: the
                closed sheet's container is pointerEvents box-none, so it never
                blocks siblings. GestureHandlerRootView comes from the app root. */}
            <DebtBottomSheet
                ref={sheetRef}
                onDebtAdded={refresh}
                currencySymbol={currencySymbol}
                currencyCode={currencyCode}
            />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#0F1116' },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 14,
        gap: 12,
    },
    backBtn: {
        width: 40,
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerTitle: {
        flex: 1,
        fontSize: 18,
        fontWeight: '700',
        color: '#F9FAFB',
        fontFamily: 'Inter_700Bold',
        textAlign: 'center',
    },
    body: { flex: 1 },
    centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
    errorText: { color: '#9CA3AF', fontSize: 14, textAlign: 'center' },
    retryBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999, backgroundColor: '#1F2937' },
    retryText: { color: '#F9FAFB', fontSize: 14, fontWeight: '600', fontFamily: 'Inter_600SemiBold' },
    footer: {
        paddingHorizontal: 16,
        paddingTop: 12,
        paddingBottom: 24,
        gap: 6,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: '#1F2937',
        backgroundColor: '#0F1116',
    },
    primaryBtn: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 16,
        alignItems: 'center',
    },
    primaryBtnText: {
        color: '#000000',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    secondaryLink: {
        alignItems: 'center',
        paddingVertical: 10,
    },
    secondaryLinkText: {
        color: '#9CA3AF',
        fontSize: 13,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
});
