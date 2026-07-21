// app/net-worth.tsx — Linked net worth hub (`net-worth` edge function)

import { Stack, useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    RefreshControl,
    ScrollView,
    StyleSheet,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NetWorthBreakdown } from '../components/net-worth/NetWorthBreakdown';
import { NetWorthNextStepCard } from '../components/net-worth/NetWorthNextStep';
import { NetWorthSummary } from '../components/net-worth/NetWorthSummary';
import { NetWorthTrendChart } from '../components/net-worth/NetWorthTrendChart';
import { NetWorthWhatChanged } from '../components/net-worth/NetWorthWhatChanged';
import { NetWorthWindowControl } from '../components/net-worth/NetWorthWindowControl';
import {
    hasNoLinkedAccounts,
    selectNetWorthChangeAttribution,
    selectNetWorthNextStep,
} from '../components/net-worth/insightSelectors';
import NetWorthSkeleton from '../components/net-worth/NetWorthSkeleton';
import { Pressable } from '../components/Pressable';
import { ProGate } from '../components/ProGate';
import { Text } from '../components/Text';
import { colors, maxContentWidth } from '../constants/designTokens';
import { useProStatus } from '../context/ProStatusContext';
import { useNetWorth, type NetWorthWindow } from '../hooks/useNetWorth';
import { windowLabel } from '../components/net-worth/formatters';
import { translateUiString } from '../lib/i18n/translationStore';

export default function NetWorthScreen() {
    const router = useRouter();
    const { viewerIsPro } = useProStatus();
    const [windowSel, setWindowSel] = useState<NetWorthWindow>('30d');
    const { data, loading, error, proRequired, refetch } = useNetWorth(windowSel);

    const hubData = data;
    const showSkeleton = loading && !hubData;
    const isRefreshing = loading && Boolean(hubData);

    const attribution = useMemo(
        () => (hubData ? selectNetWorthChangeAttribution(hubData, windowSel) : null),
        [hubData, windowSel],
    );
    const nextStep = useMemo(
        () => (hubData ? selectNetWorthNextStep(hubData, windowSel) : null),
        [hubData, windowSel],
    );
    const emptyAccounts = hubData ? hasNoLinkedAccounts(hubData) : false;

    const onRefresh = useCallback(() => {
        void refetch();
    }, [refetch]);

    if (!viewerIsPro || proRequired) {
        return (
            <SafeAreaView style={styles.container} edges={['top']}>
                <Stack.Screen options={{ headerShown: false }} />
                <View style={styles.header}>
                    <Pressable
                        onPress={() => router.back()}
                        hitSlop={12}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Go back')}
                        style={styles.headerSide}
                    >
                        <ArrowLeft size={24} color={colors.text} />
                    </Pressable>
                    <Text style={styles.headerTitle}>Linked net worth</Text>
                    <View style={styles.headerSide} />
                </View>
                <ProGate featureKey="netWorth" isPro={false} />
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />

            <View style={styles.header}>
                <Pressable
                    onPress={() => router.back()}
                    hitSlop={12}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Go back')}
                    style={styles.headerSide}
                >
                    <ArrowLeft size={24} color={colors.text} />
                </Pressable>
                <Text style={styles.headerTitle}>Linked net worth</Text>
                <View style={styles.headerSide} />
            </View>

            {showSkeleton ? (
                <NetWorthSkeleton />
            ) : error && !hubData ? (
                <View style={styles.centered}>
                    <Text style={styles.error}>{error}</Text>
                    <Pressable style={styles.retryBtn} onPress={() => void refetch()}>
                        <Text style={styles.retryTxt}>Retry</Text>
                    </Pressable>
                </View>
            ) : hubData ? (
                <ScrollView
                    style={styles.scroll}
                    contentContainerStyle={styles.scrollInner}
                    keyboardShouldPersistTaps="handled"
                    refreshControl={
                        <RefreshControl
                            refreshing={isRefreshing}
                            onRefresh={onRefresh}
                            tintColor={colors.emerald}
                        />
                    }
                >
                    {error ? (
                        <View style={styles.inlineErr}>
                            <Text style={styles.inlineErrTxt}>{error}</Text>
                            <Pressable onPress={() => void refetch()} hitSlop={8}>
                                <Text style={styles.inlineRetry}>Retry</Text>
                            </Pressable>
                        </View>
                    ) : null}

                    {isRefreshing ? (
                        <View style={styles.loadingBanner}>
                            <ActivityIndicator color={colors.emerald} size="small" />
                            <Text style={styles.loadingTxt}>Updating range…</Text>
                        </View>
                    ) : null}

                    <NetWorthSummary data={hubData} />

                    <NetWorthWindowControl
                        value={windowSel}
                        onChange={setWindowSel}
                        loading={isRefreshing}
                    />

                    {!emptyAccounts ? (
                        <>
                            <NetWorthWhatChanged
                                attribution={attribution}
                                currency={hubData.currency}
                                windowLabel={windowLabel(windowSel)}
                            />

                            <View style={styles.chartBlock}>
                                {!hubData.historyAvailable ? (
                                    <Text style={styles.chartNote}>
                                        Net worth history starts once daily snapshots cover your linked accounts. Check back after the next sync.
                                    </Text>
                                ) : (
                                    <NetWorthTrendChart
                                        points={hubData.history}
                                        currency={hubData.currency}
                                        loading={isRefreshing}
                                    />
                                )}
                            </View>

                            <NetWorthNextStepCard step={nextStep} />
                        </>
                    ) : (
                        <NetWorthNextStepCard step={nextStep} />
                    )}

                    {!emptyAccounts ? <NetWorthBreakdown data={hubData} /> : null}

                    <View style={{ height: 28 }} />
                </ScrollView>
            ) : (
                <View style={styles.centered}>
                    <Text style={styles.muted}>Sign in to view linked net worth.</Text>
                </View>
            )}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 8,
        paddingVertical: 12,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.border,
    },
    headerSide: { width: 44, alignItems: 'center', justifyContent: 'center' },
    headerTitle: {
        flex: 1,
        color: colors.text,
        fontSize: 17,
        fontWeight: '600',
        textAlign: 'center',
    },
    scroll: { flex: 1 },
    scrollInner: {
        paddingHorizontal: 16,
        paddingTop: 12,
        paddingBottom: 24,
        width: '100%',
        maxWidth: maxContentWidth,
        alignSelf: 'center',
    },
    centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
    error: { color: colors.rose, fontSize: 15, textAlign: 'center', marginBottom: 16 },
    retryBtn: {
        backgroundColor: colors.emerald,
        paddingHorizontal: 24,
        paddingVertical: 12,
        borderRadius: 10,
        minHeight: 44,
        justifyContent: 'center',
    },
    retryTxt: { color: colors.bg, fontWeight: '600', fontSize: 15 },
    inlineErr: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        backgroundColor: `${colors.rose}18`,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: `${colors.rose}44`,
        paddingVertical: 10,
        paddingHorizontal: 12,
        marginBottom: 12,
    },
    inlineErrTxt: { color: colors.rose, fontSize: 13, flex: 1 },
    inlineRetry: { color: colors.emerald, fontWeight: '600', fontSize: 13 },
    loadingBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 12,
    },
    loadingTxt: { color: colors.textMuted, fontSize: 13 },
    chartBlock: { marginBottom: 24 },
    chartNote: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
    muted: { color: colors.textMuted, fontSize: 14 },
});
