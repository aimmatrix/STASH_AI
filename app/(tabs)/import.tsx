import React, { useCallback } from 'react';
import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from '../../components/Pressable';
import { BankImportScreen } from '../../components/BankImportScreen';
import { safeGoBack } from '../../lib/navigation';

// This tab is only reachable pushed from elsewhere (e.g. the dashboard's
// "Import transaction history" pill) — it isn't a bottom-tab destination, so
// unlike the dashboard's own Bank Import modal (which supplies its own
// "Close" button around <BankImportScreen />), this route needs its own back
// affordance. Adding the header here rather than inside BankImportScreen
// keeps that modal usage untouched.
//
// This is also where a website money check lands (lib/webAuditNavigation):
// `acceptWebAudit` lets this copy of Money Scan take the handed-over audit.
export default function ImportTab() {
    const router = useRouter();
    // `?from=scan`: opened by the scanner's "Analyse statement" link, so
    // "Scan transactions" goes back to it rather than stacking another scanner.
    const { from } = useLocalSearchParams<{ from?: string }>();
    const fromScanner = from === 'scan';
    const handleScanTransactions = useCallback(() => {
        if (fromScanner && router.canGoBack()) router.back();
        else router.push('/scan-expenses?from=statement' as Href);
    }, [fromScanner, router]);
    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <View style={styles.header}>
                <Pressable onPress={() => safeGoBack('/(tabs)')} hitSlop={12} accessibilityRole="button" accessibilityLabel="Go back">
                    <ArrowLeft size={24} color="#FFFFFF" />
                </Pressable>
            </View>
            <BankImportScreen acceptWebAudit onScanTransactions={handleScanTransactions} />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#111827',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingTop: 12,
    },
});
