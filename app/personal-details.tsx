// app/personal-details.tsx
//
// Personal details screen — reachable from the Profile identity block (a
// quick-access card directly under the user's name). Groups the identity-
// related rows (name, username, nickname, sign-in email, password) that
// otherwise live scattered across the Profile screen.
//
// Structure modeled on app/connected-accounts.tsx: own Stack.Screen with
// headerShown:false, SafeAreaView, own back button (every pushed screen needs
// one — recurring regression in this repo).

import { Stack } from 'expo-router';
import { ArrowLeft, ChevronRight, KeyRound } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from '../components/Pressable';
import { Text } from '../components/Text';
import { ChangeNameSheet } from '../components/ChangeNameSheet';
import { ChangeUsernameSheet } from '../components/ChangeUsernameSheet';
import { ChangeNicknameSheet } from '../components/ChangeNicknameSheet';
import { ChangePasswordSheet } from '../components/ChangePasswordSheet';
import { ChangeEmailSheet } from '../components/ChangeEmailSheet';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { HOME_ROUTE, safeGoBack } from '../lib/navigation';

const COLORS = {
    bg: '#111827',
    surface: '#1F2937',
    border: '#374151',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
};

// Same 7-day window the set_username / set_nickname RPCs enforce server-side.
const COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

export default function PersonalDetailsScreen() {
    const { user, username, usernameLastChangedAt, nickname, nicknameLastChangedAt } = useAuth();

    // OAuth-only accounts (Google/Apple) have no password to re-verify — the
    // email sheet explains that, and the password sheet offers the emailed-code
    // "set a password" flow instead.
    // Defaults to true when identities are missing (older cached sessions): a
    // password user must never be locked out of the form, and a wrong-password
    // error is the safe failure mode.
    const hasPasswordIdentity = user?.identities?.some((i) => i.provider === 'email') ?? true;

    // AuthContext doesn't carry full_name (it only tracks username/nickname/
    // avatar/is_verified) — fetch it directly, same as other screens that
    // need it.
    const [fullName, setFullName] = useState<string | null>(null);
    const [loadingName, setLoadingName] = useState(true);

    const loadFullName = useCallback(async () => {
        if (!user?.id) {
            setLoadingName(false);
            return;
        }
        setLoadingName(true);
        try {
            const { data } = await supabase
                .from('profiles')
                .select('full_name')
                .eq('id', user.id)
                .maybeSingle();
            setFullName(data?.full_name ?? null);
        } catch (e) {
            console.error('[PersonalDetails] failed to load full name', e);
        } finally {
            setLoadingName(false);
        }
    }, [user?.id]);

    useEffect(() => {
        loadFullName();
    }, [loadFullName]);

    const cooldownUnlocksAt = usernameLastChangedAt
        ? new Date(new Date(usernameLastChangedAt).getTime() + COOLDOWN_MS).toISOString()
        : null;
    const nicknameCooldownUnlocksAt = nicknameLastChangedAt
        ? new Date(new Date(nicknameLastChangedAt).getTime() + COOLDOWN_MS).toISOString()
        : null;

    const [nameSheetVisible, setNameSheetVisible] = useState(false);
    const [usernameSheetVisible, setUsernameSheetVisible] = useState(false);
    const [nicknameSheetVisible, setNicknameSheetVisible] = useState(false);
    const [passwordSheetVisible, setPasswordSheetVisible] = useState(false);
    const [emailSheetVisible, setEmailSheetVisible] = useState(false);

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                <Pressable onPress={() => safeGoBack(HOME_ROUTE)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Go back">
                    <ArrowLeft size={24} color={COLORS.text} />
                </Pressable>
                <Text style={styles.headerTitle}>Personal details</Text>
                <View style={{ width: 24 }} />
            </View>

            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
                <View style={styles.card}>
                    <Pressable
                        style={styles.row}
                        onPress={() => setNameSheetVisible(true)}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Full name"
                    >
                        <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={styles.rowLabel}>Full name</Text>
                            {loadingName ? (
                                <ActivityIndicator size="small" color={COLORS.textMuted} style={styles.rowLoading} />
                            ) : (
                                <Text style={styles.rowValue} numberOfLines={1}>
                                    {fullName || 'Add your name'}
                                </Text>
                            )}
                        </View>
                        <ChevronRight size={18} color="#6B7280" strokeWidth={2.5} />
                    </Pressable>

                    <View style={styles.divider} />

                    <Pressable
                        style={styles.row}
                        onPress={() => setUsernameSheetVisible(true)}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Username"
                    >
                        <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={styles.rowLabel}>Username</Text>
                            <Text style={styles.rowValue} numberOfLines={1}>
                                {username ? `@${username}` : 'Not set'}
                            </Text>
                            <Text style={styles.rowHint}>How friends find you</Text>
                        </View>
                        <ChevronRight size={18} color="#6B7280" strokeWidth={2.5} />
                    </Pressable>

                    <View style={styles.divider} />

                    <Pressable
                        style={styles.row}
                        onPress={() => setNicknameSheetVisible(true)}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="What we call you"
                    >
                        <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={styles.rowLabel}>What we call you</Text>
                            <Text style={styles.rowValue} numberOfLines={1}>
                                {nickname || 'Not set'}
                            </Text>
                            <Text style={styles.rowHint}>Shown to friends</Text>
                        </View>
                        <ChevronRight size={18} color="#6B7280" strokeWidth={2.5} />
                    </Pressable>

                    <View style={styles.divider} />

                    <Pressable
                        style={styles.row}
                        onPress={() => setEmailSheetVisible(true)}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Sign-in email"
                    >
                        <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={styles.rowLabel}>Sign-in email</Text>
                            <Text style={styles.rowValue} numberOfLines={1} translate={false}>
                                {user?.email ?? '—'}
                            </Text>
                            <Text style={styles.rowHint}>This is the email you sign in with</Text>
                        </View>
                        <ChevronRight size={18} color="#6B7280" strokeWidth={2.5} />
                    </Pressable>

                    <View style={styles.divider} />

                    <Pressable
                        style={styles.row}
                        onPress={() => setPasswordSheetVisible(true)}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Change password"
                    >
                        <View style={[styles.iconChip, { backgroundColor: 'rgba(16, 185, 129, 0.14)' }]}>
                            <KeyRound size={18} color={COLORS.emerald} />
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={styles.rowLabel}>Change password</Text>
                        </View>
                        <ChevronRight size={18} color="#6B7280" strokeWidth={2.5} />
                    </Pressable>
                </View>
            </ScrollView>

            <ChangeNameSheet
                visible={nameSheetVisible}
                onClose={() => setNameSheetVisible(false)}
                currentFullName={fullName}
                onSaved={(next) => setFullName(next)}
            />

            <ChangeUsernameSheet
                visible={usernameSheetVisible}
                onClose={() => setUsernameSheetVisible(false)}
                currentUsername={username}
                cooldownUnlocksAt={cooldownUnlocksAt}
            />

            <ChangeNicknameSheet
                visible={nicknameSheetVisible}
                onClose={() => setNicknameSheetVisible(false)}
                currentNickname={nickname}
                cooldownUnlocksAt={nicknameCooldownUnlocksAt}
            />

            <ChangeEmailSheet
                visible={emailSheetVisible}
                onClose={() => setEmailSheetVisible(false)}
                currentEmail={user?.email ?? null}
                hasPasswordIdentity={hasPasswordIdentity}
            />

            <ChangePasswordSheet
                visible={passwordSheetVisible}
                onClose={() => setPasswordSheetVisible(false)}
                hasPasswordIdentity={hasPasswordIdentity}
            />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.bg },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: COLORS.border,
    },
    headerTitle: { color: COLORS.text, fontSize: 17, fontWeight: '600', fontFamily: 'Inter_600SemiBold' },
    content: { padding: 16, paddingBottom: 40 },
    card: {
        backgroundColor: COLORS.surface,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: COLORS.border,
        paddingHorizontal: 16,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 16,
    },
    divider: {
        height: 1,
        backgroundColor: COLORS.border,
    },
    rowLabel: {
        fontSize: 13,
        color: COLORS.textMuted,
        fontFamily: 'Inter_500Medium',
        marginBottom: 3,
    },
    rowValue: {
        fontSize: 16,
        color: COLORS.text,
        fontFamily: 'Inter_600SemiBold',
    },
    rowHint: {
        fontSize: 12,
        color: COLORS.textMuted,
        fontFamily: 'Inter_400Regular',
        marginTop: 3,
    },
    rowLoading: {
        alignSelf: 'flex-start',
        marginTop: 2,
    },
    iconChip: {
        width: 36,
        height: 36,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
});
