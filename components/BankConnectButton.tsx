import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { ChevronRight, Lock } from 'lucide-react-native';
import React, { useState } from 'react';
import {
    ActionSheetIOS,
    ActivityIndicator,
    Alert,
    Platform,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { supabase } from '../lib/supabase';

interface Institution {
    id: string;
    name: string;
    logo: string | null;
}

export default function BankConnectButton() {
    const [isLoading, setIsLoading] = useState(false);

    const handleConnect = async () => {
        setIsLoading(true);

        try {
            // Refresh session
            console.log('[BankConnect] Step 1: refreshing session');
            const { data: { session }, error: sessionError } = await supabase.auth.refreshSession();
            console.log('[BankConnect] Session result:', { hasSession: !!session, error: sessionError?.message });
            if (sessionError || !session) {
                Alert.alert('Sign In Required', 'Please sign in before connecting your bank.');
                return;
            }

            const authHeader = `Bearer ${session.access_token}`;

            // This works in both Expo Go (exp://...) and production (stashai://...)
            const appRedirectUri = Linking.createURL('bank-callback');
            console.log('[BankConnect] appRedirectUri:', appRedirectUri);

            // ── Step 1: Fetch list of UK institutions ───────────────────────────
            console.log('[BankConnect] Step 2: fetching institutions from yapily-auth');
            const listRes = await supabase.functions.invoke('yapily-auth', {
                headers: { Authorization: authHeader },
                body: {},
            });
            console.log('[BankConnect] listRes.error:', listRes.error?.message);
            console.log('[BankConnect] listRes.data:', JSON.stringify(listRes.data));

            // Handle both { institutions: [...] } and { data: { institutions: [...] } }
            const rawInstitutions = listRes.data?.institutions ?? listRes.data?.data?.institutions;

            if (listRes.error || !rawInstitutions) {
                const msg = listRes.error?.message ?? 'Could not load banks. Please try again.';
                console.log('[BankConnect] Failed to get institutions:', msg);
                Alert.alert('Connection Error', msg);
                return;
            }

            const institutions: Institution[] = rawInstitutions;
            console.log('[BankConnect] institutions count:', institutions.length);

            if (institutions.length === 0) {
                Alert.alert('No Banks Available', 'No supported banks were found. Please try again later.');
                return;
            }

            // ── Step 2: Ask user to pick their bank ─────────────────────────────
            console.log('[BankConnect] Step 3: showing bank picker');
            const institutionNames = institutions.map((i) => i.name);

            const pickInstitution = (): Promise<Institution | null> =>
                new Promise((resolve) => {
                    if (Platform.OS === 'ios') {
                        ActionSheetIOS.showActionSheetWithOptions(
                            {
                                options: [...institutionNames, 'Cancel'],
                                cancelButtonIndex: institutionNames.length,
                                title: 'Select your bank',
                            },
                            (index) => {
                                if (index === institutionNames.length) {
                                    resolve(null);
                                } else {
                                    resolve(institutions[index]);
                                }
                            },
                        );
                    } else {
                        // Android: use Alert with buttons for the first 3 options as a simple fallback
                        // For a production app, replace this with a proper modal picker
                        const options = institutions.slice(0, 6);
                        Alert.alert(
                            'Select your bank',
                            'Tap your bank to continue',
                            [
                                ...options.map((inst) => ({
                                    text: inst.name,
                                    onPress: () => resolve(inst),
                                })),
                                { text: 'Cancel', style: 'cancel', onPress: () => resolve(null) },
                            ],
                        );
                    }
                });

            const chosen = await pickInstitution();
            if (!chosen) {
                setIsLoading(false);
                return;
            }

            // ── Step 3: Get authorisation URL for chosen institution ─────────────
            // Pass appRedirectUri so the callback can redirect back correctly
            // in both Expo Go and production builds
            console.log('[BankConnect] Step 4: getting auth URL for institution:', chosen.id);
            const authRes = await supabase.functions.invoke('yapily-auth', {
                headers: { Authorization: authHeader },
                body: { institution_id: chosen.id, app_redirect_uri: appRedirectUri },
            });
            console.log('[BankConnect] authRes.error:', authRes.error?.message);
            console.log('[BankConnect] authRes.data:', JSON.stringify(authRes.data));

            if (authRes.error || !authRes.data?.url) {
                const rawError: string = authRes.data?.error ?? authRes.error?.message ?? '';
                const isCredentialsError = rawError.includes('credentials not found') || rawError.includes('404');
                console.log('[BankConnect] Failed to get auth URL:', rawError);
                Alert.alert(
                    isCredentialsError ? 'Bank Not Available' : 'Connection Error',
                    isCredentialsError
                        ? 'This bank isn\'t available for linking right now. Please choose a different bank.'
                        : 'Could not start bank connection. Please try again.',
                );
                return;
            }

            // ── Step 4: Open Yapily consent flow in browser ─────────────────────
            console.log('[BankConnect] Step 5: opening WebBrowser for Yapily consent');
            const result = await WebBrowser.openAuthSessionAsync(authRes.data.url, appRedirectUri);
            console.log('[BankConnect] WebBrowser result type:', result.type);

            if (result.type !== 'success') return; // user cancelled

            // Parse redirect URL params
            const [, query] = result.url.split('?');
            const params = new URLSearchParams(query ?? '');

            if (params.get('error')) {
                Alert.alert('Connection Cancelled', 'Bank connection was cancelled or failed. Please try again.');
                return;
            }

            if (params.get('success') === 'true') {
                Alert.alert(
                    '🎉 Bank Connected!',
                    'Your bank account is connected. Transactions are being imported — check your home screen in a moment.',
                );
            }

        } catch (err: any) {
            Alert.alert('Error', err?.message || 'Something went wrong. Please try again.');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <TouchableOpacity
            style={styles.button}
            onPress={handleConnect}
            disabled={isLoading}
            activeOpacity={0.7}
        >
            {isLoading ? (
                <ActivityIndicator color="#10B981" />
            ) : (
                <>
                    <View style={styles.leftContent}>
                        <View style={styles.iconContainer}>
                            <Lock size={18} color="#10B981" strokeWidth={2.5} />
                        </View>
                        <Text style={styles.buttonText}>Connect Bank Account</Text>
                    </View>
                    <View style={styles.rightContent}>
                        <Text style={styles.poweredByText}>Powered by Yapily</Text>
                        <ChevronRight size={16} color="#4B5563" />
                    </View>
                </>
            )}
        </TouchableOpacity>
    );
}

const styles = StyleSheet.create({
    button: {
        flexDirection: 'row',
        backgroundColor: '#1F2937',
        paddingVertical: 18,
        paddingHorizontal: 20,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'space-between',
        shadowColor: '#10B981',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 12,
        elevation: 4,
        borderWidth: 1,
        borderColor: '#374151',
        minHeight: 64,
    },
    leftContent: { flexDirection: 'row', alignItems: 'center', gap: 12, flexShrink: 1 },
    iconContainer: { backgroundColor: 'rgba(16, 185, 129, 0.1)', padding: 8, borderRadius: 10 },
    buttonText: { color: '#F9FAFB', fontSize: 16, fontWeight: '600', fontFamily: 'Inter_600SemiBold', flexShrink: 1 },
    rightContent: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    poweredByText: { color: '#6B7280', fontSize: 12, fontWeight: '500', fontFamily: 'Inter_400Regular' },
});
