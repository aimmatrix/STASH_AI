import { Stack, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, MoreVertical, Pencil, Receipt } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, ActivityIndicator, Platform, RefreshControl, StyleSheet, View } from 'react-native';
import { KeyboardSafeScroll } from '../../components/KeyboardSafeScroll';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { TextInput } from '../../components/TextInput';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BankCardArt } from '../../components/BankCardArt';
import { CardColorPicker } from '../../components/CardColorPicker';
import { currencyMinorUnitFactor, type CurrencyCode } from '../../constants/Currencies';
import { formatBalance, humanizeAccountType } from '../../lib/banking/trueLayer';
import { parseMajorToMinor, parseManualBalanceEdit, parseOverdraftEar } from '../../lib/manualBankAccounts';
import { sanitizeCardColor } from '../../lib/manualCreditCards';
import { translateUiString } from '../../lib/i18n/translationStore';
import { safeGoBack } from '../../lib/navigation';
import { formatIsolatedAmount } from '../../lib/currencyBidi';
import { emitDashboardInvalidate } from '../../lib/offlineEvents';
import { overdraftMonthlyCostMinor } from '../../lib/overdraftCost';
import { flushQueueSafe, getPendingCount } from '../../lib/offlineQueue';
import { supabase } from '../../lib/supabase';
import { confirmAction } from '../../lib/webConfirm';

const COLORS = {
    bg: '#111827',
    surface: '#1F2937',
    border: '#263445',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
    rose: '#EF4444',
};

interface BankAccountRow {
    id: string;
    user_id: string;
    account_name: string | null;
    account_type: string | null;
    currency: string;
    balance_minor: number | null;
    overdraft_minor: number | null;
    apr: number | null;
    card_color: string | null;
    is_manual: boolean | null;
    is_hidden: boolean | null;
    bank_connections?: { institution_name: string | null } | null;
}

/** The one inline editor open at a time on a manual account. */
type DetailEditor = 'balance' | 'name';

/** The typed balance, prefilled as it was saved ("794.53", "-45.2"). */
function minorToDraft(minor: number | null, currency: string): string {
    if (minor == null) return '';
    return String(minor / currencyMinorUnitFactor(currency));
}

interface RecentTransaction {
    id: string;
    amount: number;
    merchant: string | null;
    category: string | null;
    created_at: string;
    currency_code: string | null;
}

export default function BankAccountDetailScreen() {
    // `edit=overdraft` (from the Home overdraft tile) opens the overdraft editor.
    const { id, edit } = useLocalSearchParams<{ id: string; edit?: string }>();
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [account, setAccount] = useState<BankAccountRow | null>(null);
    const [transactions, setTransactions] = useState<RecentTransaction[]>([]);
    const [spend30dMajor, setSpend30dMajor] = useState(0);
    const [editingOverdraft, setEditingOverdraft] = useState(false);
    const [overdraftLimitDraft, setOverdraftLimitDraft] = useState('');
    const [overdraftEarDraft, setOverdraftEarDraft] = useState('');
    const [overdraftError, setOverdraftError] = useState<string | null>(null);
    // True only when the editor was opened for the user by `?edit=overdraft`:
    // the rate is what they came to fix, so the cursor lands in it.
    const [focusRateInput, setFocusRateInput] = useState(false);
    const autoOpenedOverdraftRef = useRef(false);
    const [editor, setEditor] = useState<DetailEditor | null>(null);
    const [editorDraft, setEditorDraft] = useState('');
    const [editorError, setEditorError] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!id) return;
        const { data, error } = await supabase
            .from('bank_accounts')
            .select(
                'id, user_id, account_name, account_type, currency, balance_minor, overdraft_minor, apr, card_color, is_manual, is_hidden, bank_connections ( institution_name )',
            )
            .eq('id', id)
            .maybeSingle();
        if (error || !data) {
            safeGoBack('/connected-accounts');
            return;
        }
        setAccount(data as unknown as BankAccountRow);

        const { data: txnData } = await supabase
            .from('transactions')
            .select('id, amount, merchant, category, created_at, currency_code')
            .eq('bank_account_id', id)
            .order('created_at', { ascending: false })
            .limit(20);
        setTransactions((txnData as RecentTransaction[] | null) ?? []);

        // 30-day spend total queried separately — the display list above is
        // capped at 20 rows, which would silently undercount a busy month.
        const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
        const { data: spendData } = await supabase
            .from('transactions')
            .select('amount')
            .eq('bank_account_id', id)
            .lt('amount', 0)
            .gte('created_at', since);
        setSpend30dMajor(
            ((spendData as { amount: number }[] | null) ?? [])
                .reduce((sum, t) => sum + Math.abs(Number(t.amount)), 0),
        );

        setLoading(false);
    }, [id]);

    useEffect(() => {
        void load();
    }, [load]);

    // Pull-to-refresh re-runs the same load (it only clears `loading`, never
    // sets it, so the screen content stays put during the pull).
    const [refreshing, setRefreshing] = useState(false);
    const handleRefresh = useCallback(async () => {
        setRefreshing(true);
        try {
            await load();
        } finally {
            setRefreshing(false);
        }
    }, [load]);

    const updateColor = async (next: string | null) => {
        if (!account || saving) return;
        const sanitized = sanitizeCardColor(next);
        setSaving(true);
        setAccount({ ...account, card_color: sanitized });
        const { error } = await supabase
            .from('bank_accounts')
            .update({ card_color: sanitized })
            .eq('id', account.id);
        if (error) {
            setAccount({ ...account, card_color: account.card_color });
            Alert.alert(translateUiString('Update failed'), error.message);
        } else {
            // The home dashboard shows this account; realtime alone is not guaranteed.
            emitDashboardInvalidate('bank-account-color-updated');
        }
        setSaving(false);
    };

    // A manual account's balance and name are the user's to keep current (a
    // linked account's come from the bank sync, which would overwrite them).
    // User report 2026-09-28: the balance could not be changed anywhere after
    // the account was created.
    const openEditor = useCallback((next: DetailEditor) => {
        if (!account?.is_manual) return;
        setEditingOverdraft(false);
        setEditorError(null);
        setEditorDraft(next === 'balance'
            ? minorToDraft(account.balance_minor, account.currency)
            : account.account_name ?? '');
        setEditor(next);
    }, [account]);

    const closeEditor = useCallback(() => {
        setEditor(null);
        setEditorError(null);
    }, []);

    const saveEditor = useCallback(async () => {
        if (!account || !editor || saving) return;
        let patch: Partial<Pick<BankAccountRow, 'balance_minor' | 'account_name'>> & { last_balance_at?: string };
        if (editor === 'balance') {
            const parsed = parseManualBalanceEdit(editorDraft, account.account_type, account.currency);
            if (!parsed.ok) {
                setEditorError(parsed.error);
                return;
            }
            // Always written, even when it matches the figure on screen: that
            // figure can be stale (a Siri or widget spend while backgrounded),
            // and last_balance_at records that the user just confirmed it.
            patch = { balance_minor: parsed.balanceMinor, last_balance_at: new Date().toISOString() };
        } else {
            const name = editorDraft.trim();
            if (!name) {
                setEditorError('Please enter a name.');
                return;
            }
            if (name === account.account_name) {
                closeEditor();
                return;
            }
            patch = { account_name: name };
        }
        const previous = account;
        setSaving(true);
        setEditorError(null);
        try {
            // The balance the user types already includes spends still in the
            // offline queue, and each one debits this account again when it
            // flushes (apply_transaction_to_account). Same rule as the main
            // account's check-in (lib/balanceCheckInSave.ts).
            if (editor === 'balance' && (await getPendingCount().catch(() => 0)) > 0) {
                await flushQueueSafe(supabase, undefined, { trigger: 'bank_account_screen' }).catch(() => undefined);
                if ((await getPendingCount().catch(() => 0)) > 0) {
                    setEditorError('Some spends are still saving. Try again in a moment.');
                    return;
                }
            }
            const { data, error } = await supabase
                .from('bank_accounts')
                .update(patch)
                .eq('id', previous.id)
                .eq('is_manual', true)
                .select('id');
            // PostgREST answers an update that matched no row with no error.
            if (error || !Array.isArray(data) || data.length === 0) {
                setEditorError(editor === 'balance'
                    ? 'Couldn’t save your balance. Check your connection and try again.'
                    : 'Rename failed');
                return;
            }
            // Functional: a pull-to-refresh that landed mid-save is kept.
            setAccount(current => (current ? { ...current, ...patch } : current));
            emitDashboardInvalidate(editor === 'balance' ? 'bank-account-balance-updated' : 'bank-account-renamed');
            closeEditor();
        } catch {
            setEditorError(editor === 'balance'
                ? 'Couldn’t save your balance. Check your connection and try again.'
                : 'Rename failed');
        } finally {
            setSaving(false);
        }
    }, [account, closeEditor, editor, editorDraft, saving]);

    // Hidden = left out of Home, the totals and the account pickers, like a
    // hidden card. Its spends stay editable (the balance RPCs accept a hidden
    // account since migration 20260928150000).
    const toggleHidden = useCallback(async () => {
        if (!account || saving) return;
        const previous = account;
        const next = !previous.is_hidden;
        setSaving(true);
        setAccount({ ...previous, is_hidden: next });
        try {
            const { error } = await supabase
                .from('bank_accounts')
                .update({ is_hidden: next })
                .eq('id', previous.id);
            if (error) {
                setAccount(previous);
                Alert.alert(translateUiString('Update failed'), error.message);
                return;
            }
            emitDashboardInvalidate('bank-account-hidden-toggled');
        } finally {
            setSaving(false);
        }
    }, [account, saving]);

    // Writes overdraft_minor + apr on the manual row — same shape as the
    // card_color update above (optimistic set, revert on error).
    const writeOverdraft = useCallback(
        async (nextMinor: number | null, nextApr: number | null) => {
            if (!account) return false;
            const previous = account;
            setSaving(true);
            setAccount({ ...account, overdraft_minor: nextMinor, apr: nextApr });
            try {
                const { error } = await supabase
                    .from('bank_accounts')
                    .update({ overdraft_minor: nextMinor, apr: nextApr })
                    .eq('id', previous.id);
                if (error) {
                    setAccount(previous);
                    Alert.alert(translateUiString('Could not save overdraft'), error.message);
                    return false;
                }
                emitDashboardInvalidate('bank-account-overdraft-updated');
                return true;
            } finally {
                setSaving(false);
            }
        },
        [account],
    );

    const openOverdraftEditor = useCallback(() => {
        if (!account) return;
        const factor = currencyMinorUnitFactor(account.currency);
        setOverdraftLimitDraft(
            account.overdraft_minor != null && account.overdraft_minor > 0
                ? String(account.overdraft_minor / factor)
                : '',
        );
        setOverdraftEarDraft(account.apr != null ? String(account.apr) : '');
        setOverdraftError(null);
        setEditor(null);
        setFocusRateInput(false);
        setEditingOverdraft(true);
    }, [account]);

    // Arriving with `?edit=overdraft`: open the editor once, as soon as the
    // account is here and can have an overdraft. The ref keeps a pull-to-refresh
    // (a new `account` object) or any re-render from opening it again after the
    // user has closed it.
    useEffect(() => {
        if (edit !== 'overdraft' || autoOpenedOverdraftRef.current) return;
        if (!account || account.account_type !== 'TRANSACTION') return;
        autoOpenedOverdraftRef.current = true;
        openOverdraftEditor();
        setFocusRateInput(true);
    }, [account, edit, openOverdraftEditor]);

    const saveOverdraft = useCallback(async () => {
        if (!account || saving) return;
        const limitRaw = overdraftLimitDraft.trim();
        const earRaw = overdraftEarDraft.trim();

        const limitMinor = limitRaw ? parseMajorToMinor(limitRaw, account.currency as CurrencyCode) : null;
        if (limitRaw && (limitMinor == null || limitMinor < 0)) {
            setOverdraftError('Enter an overdraft limit of 0 or more.');
            return;
        }
        const ear = earRaw ? parseOverdraftEar(earRaw) : null;
        if (earRaw && ear == null) {
            setOverdraftError('Enter a rate between 0 and 100.');
            return;
        }

        setOverdraftError(null);
        // Linked accounts: the limit belongs to the bank sync — write only the rate.
        const nextLimit = account.is_manual
            ? (limitMinor != null && limitMinor > 0 ? limitMinor : null)
            : (account.overdraft_minor ?? null);
        const ok = await writeOverdraft(nextLimit, ear);
        if (ok) setEditingOverdraft(false);
    }, [account, overdraftEarDraft, overdraftLimitDraft, saving, writeOverdraft]);

    const clearOverdraft = useCallback(async () => {
        setOverdraftError(null);
        setOverdraftLimitDraft('');
        setOverdraftEarDraft('');
        const ok = await writeOverdraft(account?.is_manual ? null : (account?.overdraft_minor ?? null), null);
        if (ok) setEditingOverdraft(false);
    }, [account, writeOverdraft]);

    const deleteAccount = useCallback(() => {
        if (!account) return;
        const acct = account;
        confirmAction(
            'Delete manual account',
            'Delete this manually tracked bank account? This removes the account row from Stash.',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        setSaving(true);
                        const { error: deleteErr } = await supabase
                            .from('bank_accounts')
                            .delete()
                            .eq('id', acct.id)
                            .eq('is_manual', true);
                        setSaving(false);
                        if (deleteErr) Alert.alert('Delete failed', deleteErr.message);
                        else {
                            emitDashboardInvalidate('bank-account-deleted');
                            safeGoBack('/connected-accounts');
                        }
                    },
                },
            ],
        );
    }, [account]);

    const openHeaderMenu = useCallback(() => {
        if (!account || !account.is_manual) return;
        Alert.alert('Account', undefined, [
            {
                text: 'Delete manual account',
                style: 'destructive',
                onPress: deleteAccount,
            },
            { text: 'Cancel', style: 'cancel' },
        ]);
    }, [account, deleteAccount]);

    if (loading || !account) {
        return (
            <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
                <Stack.Screen options={{ headerShown: false }} />
                <View style={styles.center}>
                    <ActivityIndicator color={COLORS.emerald} size="large" />
                </View>
            </SafeAreaView>
        );
    }

    const institution = account.bank_connections?.institution_name ?? null;
    const balance = formatBalance(account.balance_minor, account.currency);
    const accountTypeLabel = humanizeAccountType(account.account_type);

    const formatTxnAmount = (amountMajor: number, rowCurrency: string | null) => {
        const currency = rowCurrency || account.currency;
        const minor = Math.round(amountMajor * currencyMinorUnitFactor(currency));
        const formatted = formatBalance(minor, currency);
        return amountMajor >= 0 ? `+${formatted}` : formatted;
    };

    // Any current account can have an overdraft. The LIMIT is editable only on
    // manual accounts (TrueLayer sync overwrites overdraft_minor every run, so a
    // hand-set limit on a linked account would silently vanish); the RATE (apr)
    // is user-owned on both — no sync path ever writes apr for current accounts.
    const showOverdraft = account.account_type === 'TRANSACTION';
    const canEditOverdraftLimit = Boolean(account.is_manual);
    const overdraftLimitLabel =
        account.overdraft_minor != null && account.overdraft_minor > 0
            ? formatBalance(account.overdraft_minor, account.currency)
            : null;
    const overdraftRateLabel = account.apr != null ? `${account.apr}% EAR` : null;
    // What the overdraft costs a month, when it can be said: overdrawn AND a
    // rate above 0% (the lib returns null otherwise, so a free 0% overdraft
    // shows no "Costs you" row rather than a £0.00 one).
    const overdrawn = (account.balance_minor ?? 0) < 0;
    const overdraftCostMinor = overdraftMonthlyCostMinor(account.balance_minor ?? 0, account.apr);
    const overdraftCostLabel =
        overdraftCostMinor != null
            ? translateUiString('≈ {amount} a month').replace(
                '{amount}',
                // Inline with words, so an Arabic-script symbol can't reorder it.
                formatIsolatedAmount('', formatBalance(overdraftCostMinor, account.currency)),
            )
            : null;
    // "Remove" only appears when there is something to remove. A linked account's
    // limit belongs to the bank sync, so only its rate counts.
    const hasSavedOverdraft = account.is_manual
        ? (account.overdraft_minor ?? 0) > 0 || account.apr != null
        : account.apr != null;

    const last30DaysSpendLabel = `−${formatBalance(
        Math.round(spend30dMajor * currencyMinorUnitFactor(account.currency)),
        account.currency,
    )}`;

    return (
        <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                <Pressable onPress={() => safeGoBack('/connected-accounts')} hitSlop={12} accessibilityRole="button" accessibilityLabel="Go back">
                    <ArrowLeft size={24} color={COLORS.text} />
                </Pressable>
                <Text style={styles.headerTitle}>Account</Text>
                {account.is_manual ? (
                    <Pressable onPress={openHeaderMenu} hitSlop={12} accessibilityRole="button" accessibilityLabel="Account options">
                        <MoreVertical size={22} color={COLORS.text} />
                    </Pressable>
                ) : (
                    <View style={{ width: 24 }} />
                )}
            </View>

            {/* KeyboardSafeScroll, not a bare ScrollView: `?edit=overdraft` puts the
                cursor in the rate field, which sits below the fold, and the keyboard
                must not cover it. Same shape as app/payment-methods.tsx. */}
            <KeyboardSafeScroll
                contentContainerStyle={styles.content}
                // Without this the first tap on "Save" only closes the keyboard.
                keyboardShouldPersistTaps="handled"
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={COLORS.emerald} colors={[COLORS.emerald]} />
                }
            >
                <BankCardArt
                    variant="debit"
                    customColor={account.card_color}
                    name={account.account_name ?? 'Bank account'}
                    subtitle={institution ?? undefined}
                    footer={accountTypeLabel.toUpperCase()}
                    badge={account.is_manual ? 'MANUAL' : undefined}
                />

                {editor ? (
                    <View style={styles.sectionCard}>
                        <Text style={styles.fieldLabel}>{editor === 'balance' ? 'Your balance' : 'Account name'}</Text>
                        <TextInput
                            style={[styles.input, styles.editorInput]}
                            value={editorDraft}
                            onChangeText={text => {
                                setEditorDraft(text);
                                if (editorError) setEditorError(null);
                            }}
                            autoFocus
                            selectTextOnFocus
                            autoCorrect={false}
                            // A current account can be overdrawn, and iOS's decimal pad
                            // has no minus key.
                            keyboardType={editor === 'name'
                                ? 'default'
                                : account.account_type === 'TRANSACTION'
                                    ? (Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'numeric')
                                    : 'decimal-pad'}
                            returnKeyType="done"
                            onSubmitEditing={() => void saveEditor()}
                            placeholder={editor === 'balance' ? '0.00' : translateUiString('Account name')}
                            placeholderTextColor="#6B7280"
                            accessibilityLabel={translateUiString(editor === 'balance' ? 'Your balance' : 'Account name')}
                            translate={false}
                        />
                        {editorError ? <Text style={styles.fieldHint}>{editorError}</Text> : null}
                        <Pressable
                            style={[styles.editorSave, saving && styles.overdraftBtnDisabled]}
                            onPress={() => void saveEditor()}
                            disabled={saving}
                            accessibilityRole="button"
                        >
                            {saving ? (
                                <ActivityIndicator color="#00130C" />
                            ) : (
                                <Text style={styles.overdraftBtnPrimaryText}>{editor === 'balance' ? 'Save balance' : 'Save name'}</Text>
                            )}
                        </Pressable>
                        {!saving ? (
                            <Pressable onPress={closeEditor} hitSlop={8} style={styles.editorCancel} accessibilityRole="button">
                                <Text style={styles.editorCancelText}>Cancel</Text>
                            </Pressable>
                        ) : null}
                    </View>
                ) : null}

                {editor !== 'balance' ? (
                    account.is_manual ? (
                        <Pressable
                            style={styles.row}
                            onPress={() => openEditor('balance')}
                            accessibilityRole="button"
                            accessibilityLabel={`${translateUiString('Update balance')}, ${balance}`}
                        >
                            <Text style={styles.rowLabel}>Balance</Text>
                            <View style={styles.rowFigure}>
                                <Text translate={false} style={[styles.rowValue, (account.balance_minor ?? 0) < 0 && { color: COLORS.rose }]}>{balance}</Text>
                                <Pencil size={14} color="#64748B" />
                            </View>
                        </Pressable>
                    ) : (
                        <View style={styles.row}>
                            <Text style={styles.rowLabel}>Balance</Text>
                            <Text translate={false} style={styles.rowValue}>{balance}</Text>
                        </View>
                    )
                ) : null}
                <View style={styles.row}>
                    <Text style={styles.rowLabel}>Type</Text>
                    <Text style={styles.rowValue}>{accountTypeLabel}</Text>
                </View>

                {showOverdraft && editingOverdraft ? (
                    <View style={styles.sectionCard}>
                        <View style={styles.sectionHeaderRow}>
                            <Text style={styles.sectionTitle}>Overdraft</Text>
                        </View>
                        <View style={styles.overdraftForm}>
                            {canEditOverdraftLimit ? (
                                <>
                                    <Text style={styles.fieldLabel}>Overdraft limit</Text>
                                    <TextInput
                                        style={styles.input}
                                        value={overdraftLimitDraft}
                                        onChangeText={setOverdraftLimitDraft}
                                        placeholder="0.00"
                                        placeholderTextColor="#6B7280"
                                        keyboardType="decimal-pad"
                                    />
                                </>
                            ) : null}
                            <Text style={styles.fieldLabel}>Interest rate (EAR %)</Text>
                            <TextInput
                                style={styles.input}
                                value={overdraftEarDraft}
                                onChangeText={setOverdraftEarDraft}
                                placeholder="e.g. 39.9"
                                placeholderTextColor="#6B7280"
                                keyboardType="decimal-pad"
                                autoFocus={focusRateInput}
                            />
                            <Text style={styles.fieldNote}>Your bank shows this as EAR in its app or on your statement.</Text>
                            {overdraftError ? <Text style={styles.fieldHint}>{overdraftError}</Text> : null}
                            <Pressable
                                style={[styles.editorSave, saving && styles.overdraftBtnDisabled]}
                                onPress={() => void saveOverdraft()}
                                disabled={saving}
                                accessibilityRole="button"
                            >
                                {saving ? (
                                    <ActivityIndicator color="#00130C" />
                                ) : (
                                    <Text style={styles.overdraftBtnPrimaryText}>Save overdraft</Text>
                                )}
                            </Pressable>
                            {!saving ? (
                                <>
                                    <Pressable
                                        onPress={() => {
                                            setEditingOverdraft(false);
                                            setOverdraftError(null);
                                        }}
                                        hitSlop={8}
                                        style={styles.editorCancel}
                                        accessibilityRole="button"
                                    >
                                        <Text style={styles.editorCancelText}>Cancel</Text>
                                    </Pressable>
                                    {hasSavedOverdraft ? (
                                        <Pressable
                                            onPress={() => void clearOverdraft()}
                                            hitSlop={8}
                                            style={styles.editorCancel}
                                            accessibilityRole="button"
                                        >
                                            <Text style={styles.editorCancelText}>
                                                {account.is_manual ? 'Remove overdraft details' : 'Remove rate'}
                                            </Text>
                                        </Pressable>
                                    ) : null}
                                </>
                            ) : null}
                        </View>
                    </View>
                ) : null}

                {showOverdraft && !editingOverdraft ? (
                    // The whole block opens the editor; "Edit" is the visible
                    // cue. A missing rate on an overdrawn account reads "Add
                    // rate" in green: that is the tap the user came for.
                    <Pressable style={styles.sectionCard} onPress={openOverdraftEditor} accessibilityRole="button">
                        <View style={styles.sectionHeaderRow}>
                            <Text style={styles.sectionTitle}>Overdraft</Text>
                            <Text style={styles.sectionAction}>Edit</Text>
                        </View>
                        <View style={styles.overdraftForm}>
                            <View style={styles.overdraftRow}>
                                <Text style={styles.rowLabel}>Overdraft limit</Text>
                                <Text style={overdraftLimitLabel ? styles.rowValue : styles.rowValueMuted}>
                                    {overdraftLimitLabel ?? 'Not set'}
                                </Text>
                            </View>
                            <View style={styles.overdraftRow}>
                                <Text style={styles.rowLabel}>Interest rate</Text>
                                {overdraftRateLabel ? (
                                    <Text style={styles.rowValue}>{overdraftRateLabel}</Text>
                                ) : overdrawn ? (
                                    <Text style={styles.rowValueAction}>Add rate</Text>
                                ) : (
                                    <Text style={styles.rowValueMuted}>Not set</Text>
                                )}
                            </View>
                            {overdraftCostLabel ? (
                                <View style={styles.overdraftRow}>
                                    <Text style={styles.rowLabel}>Costs you</Text>
                                    <Text style={styles.rowValue} translate={false}>{overdraftCostLabel}</Text>
                                </View>
                            ) : null}
                        </View>
                    </Pressable>
                ) : null}

                <CardColorPicker value={account.card_color} onChange={updateColor} />

                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeaderRow}>
                        <Text style={styles.sectionTitle}>Recent activity</Text>
                        {transactions.length > 0 ? (
                            <Text style={styles.sectionSubtotal}>
                                Last 30 days: {last30DaysSpendLabel}
                            </Text>
                        ) : null}
                    </View>
                    {transactions.length === 0 ? (
                        <View style={styles.emptyState}>
                            <Receipt size={40} color={COLORS.textMuted} />
                            <Text style={styles.emptyTitle}>
                                {account.is_manual ? 'No transactions yet' : 'No transactions synced yet'}
                            </Text>
                            <Text style={styles.emptyBody}>
                                Transactions will appear here once there's activity
                            </Text>
                        </View>
                    ) : (
                        transactions.map((t, index) => {
                            const isNegative = t.amount < 0;
                            const date = new Date(t.created_at).toLocaleDateString('en-GB', {
                                day: 'numeric',
                                month: 'short',
                            });
                            return (
                                <View
                                    key={t.id}
                                    style={[styles.txnRow, index > 0 ? styles.txnRowDivider : null]}
                                >
                                    <View style={styles.txnLeft}>
                                        <Text style={styles.txnMerchant} numberOfLines={1}>
                                            {t.merchant ?? 'Transaction'}
                                        </Text>
                                        <Text style={styles.txnMeta} numberOfLines={1}>
                                            {(t.category ?? 'Uncategorized')} · {date}
                                        </Text>
                                    </View>
                                    <Text
                                        style={[
                                            styles.txnAmount,
                                            { color: isNegative ? COLORS.text : COLORS.emerald },
                                        ]}
                                    >
                                        {formatTxnAmount(t.amount, t.currency_code)}
                                    </Text>
                                </View>
                            );
                        })
                    )}
                </View>

                <View style={styles.actionsBlock}>
                    {account.is_manual ? (
                        <Pressable style={[styles.actionRow, styles.actionRowDivider]} onPress={() => openEditor('name')} disabled={saving}>
                            <Text style={styles.actionText}>Rename</Text>
                        </Pressable>
                    ) : null}
                    <Pressable
                        style={[styles.actionRow, account.is_manual ? styles.actionRowDivider : null]}
                        onPress={() => void toggleHidden()}
                        disabled={saving}
                        accessibilityRole="button"
                    >
                        <Text style={styles.actionText}>{account.is_hidden ? 'Show in totals' : 'Hide from totals'}</Text>
                    </Pressable>
                    {account.is_manual ? (
                        <Pressable style={styles.actionRow} onPress={deleteAccount} disabled={saving}>
                            <Text style={[styles.actionText, { color: COLORS.rose }]}>Delete manual account</Text>
                        </Pressable>
                    ) : null}
                </View>
            </KeyboardSafeScroll>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.bg },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.border,
    },
    headerTitle: {
        fontSize: 17,
        fontWeight: '700',
        color: COLORS.text,
        fontFamily: 'Inter_700Bold',
    },
    content: { padding: 20, gap: 18, paddingBottom: 48 },
    row: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: COLORS.surface,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: COLORS.border,
        paddingHorizontal: 14,
        paddingVertical: 12,
    },
    rowLabel: { color: COLORS.textMuted, fontSize: 13, fontFamily: 'Inter_500Medium' },
    rowValue: { color: COLORS.text, fontSize: 15, fontWeight: '700', fontFamily: 'Inter_600SemiBold' },
    rowFigure: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    editorInput: { marginTop: 8, fontSize: 18 },
    editorSave: {
        marginTop: 12,
        minHeight: 48,
        borderRadius: 12,
        backgroundColor: COLORS.emerald,
        alignItems: 'center',
        justifyContent: 'center',
    },
    editorCancel: { alignSelf: 'center', paddingVertical: 10 },
    editorCancelText: { color: COLORS.textMuted, fontSize: 14, fontFamily: 'Inter_500Medium' },
    actionRowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.border },
    rowValueAction: { color: COLORS.emerald, fontSize: 15, fontWeight: '700', fontFamily: 'Inter_600SemiBold' },
    rowValueMuted: { color: COLORS.textMuted, fontSize: 15, fontWeight: '600', fontFamily: 'Inter_600SemiBold' },
    sectionCard: {
        backgroundColor: COLORS.surface,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: COLORS.border,
        paddingHorizontal: 14,
        paddingVertical: 12,
    },
    sectionHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 4,
    },
    sectionTitle: { color: COLORS.text, fontSize: 15, fontWeight: '700', fontFamily: 'Inter_600SemiBold' },
    sectionSubtotal: { color: COLORS.textMuted, fontSize: 12, fontFamily: 'Inter_500Medium' },
    sectionAction: { color: COLORS.emerald, fontSize: 13, fontWeight: '600', fontFamily: 'Inter_600SemiBold' },
    overdraftForm: { gap: 10, paddingTop: 8 },
    overdraftRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    fieldLabel: { color: COLORS.textMuted, fontSize: 13, fontFamily: 'Inter_500Medium' },
    fieldHint: { color: COLORS.rose, fontSize: 12, fontFamily: 'Inter_500Medium' },
    fieldNote: { color: COLORS.textMuted, fontSize: 12, fontFamily: 'Inter_500Medium' },
    input: {
        backgroundColor: COLORS.bg,
        borderWidth: 1,
        borderColor: COLORS.border,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        color: COLORS.text,
        fontSize: 15,
        fontFamily: 'Inter_500Medium',
    },
    overdraftBtnPrimaryText: { color: '#00130C', fontSize: 14, fontWeight: '700', fontFamily: 'Inter_600SemiBold' },
    overdraftBtnDisabled: { opacity: 0.5 },
    emptyState: { alignItems: 'center', paddingVertical: 28, gap: 10, paddingHorizontal: 16 },
    emptyTitle: { color: COLORS.text, fontSize: 15, fontWeight: '600', fontFamily: 'Inter_600SemiBold' },
    emptyBody: { color: COLORS.textMuted, fontSize: 13, textAlign: 'center', lineHeight: 18, fontFamily: 'Inter_500Medium' },
    txnRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 10,
        gap: 12,
    },
    txnRowDivider: {
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: COLORS.border,
    },
    txnLeft: { flex: 1, gap: 2 },
    txnMerchant: { color: COLORS.text, fontSize: 14, fontWeight: '600', fontFamily: 'Inter_600SemiBold' },
    txnMeta: { color: COLORS.textMuted, fontSize: 12, fontFamily: 'Inter_500Medium' },
    txnAmount: { fontSize: 14, fontWeight: '700', fontFamily: 'Inter_600SemiBold' },
    actionsBlock: {
        backgroundColor: COLORS.surface,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: COLORS.border,
        overflow: 'hidden',
    },
    actionRow: {
        paddingVertical: 14,
        paddingHorizontal: 16,
    },
    actionText: { color: COLORS.text, fontSize: 15, fontWeight: '500' },
});
