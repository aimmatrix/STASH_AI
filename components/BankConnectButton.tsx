import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { ChevronRight, Lock } from 'lucide-react-native';
import React, { useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { supabase } from '../lib/supabase';

export default function BankConnectButton() {
    const [isLoading, setIsLoading] = useState(false);

    const handleConnect = async () => {
        setIsLoading(true);

        try {
            // Force a fresh token refresh before calling the edge function
            const { data: { session }, error: sessionError } = await supabase.auth.refreshSession();
            if (sessionError || !session) {
                Alert.alert('Sign In Required', 'Please sign in before connecting your bank.');
                return;
            }

            // Get the TrueLayer auth URL from our Edge Function (with 15s timeout)
            const timeoutPromise = new Promise<never>((_, reject) =>
                setTimeout(() => reject(new Error('TIMEOUT')), 15000)
            );

            let data: any;
            let error: any;
            try {
                const result = await Promise.race([
                    supabase.functions.invoke('truelayer-auth', {
                        headers: { Authorization: `Bearer ${session.access_token}` },
                    }),
                    timeoutPromise,
                ]);
                data = result.data;
                error = result.error;
            } catch (invokeError: any) {
                if (invokeError?.message === 'TIMEOUT') {
                    Alert.alert('Timeout', 'Bank connection is taking too long. Please check your internet connection and try again.');
                    return;
                }
                throw invokeError;
            }

            if (error) {
                console.error('[BankConnect] truelayer-auth error:', JSON.stringify(error));
                console.error('[BankConnect] truelayer-auth data:', JSON.stringify(data));
                const msg = typeof error === 'object' ? (error?.message || JSON.stringify(error)) : String(error);
                Alert.alert('Connection Error', `Could not start bank connection.\n\nDetails: ${msg}`);
                return;
            }

            if (!data?.url) {
                console.error('[BankConnect] No URL returned from truelayer-auth:', JSON.stringify(data));
                Alert.alert('Connection Error', `Bank connection service returned unexpected data: ${JSON.stringify(data)}`);
                return;
            }

            // Open TrueLayer Connect — returns when user finishes or cancels
            const redirectUri = Linking.createURL('bank-callback');
            const result = await WebBrowser.openAuthSessionAsync(data.url, redirectUri);

            if (result.type !== 'success') return; // user cancelled

            // Parse result from redirect URL
            const [, query] = result.url.split('?');
            const params = new URLSearchParams(query ?? '');

            if (params.get('error')) {
                Alert.alert('Connection Cancelled', 'Bank connection was cancelled or failed. Please try again.');
                return;
            }

            if (params.get('success') === 'true') {
                Alert.alert(
                    '🎉 Bank Connected!',
                    'Your bank account is connected. Transactions are being imported — check your Review Queue in a moment.'
                );
            }
        } catch {
            Alert.alert('Error', 'Something went wrong. Please try again.');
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
                        <Text style={styles.poweredByText}>Powered by TrueLayer</Text>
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
