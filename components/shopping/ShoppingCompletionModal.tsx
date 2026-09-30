import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check } from 'lucide-react-native';
import { Text } from '../Text';
import { Pressable } from '../Pressable';
import { fillTokens, translateUiString as t } from '../../lib/i18n/translationStore';
import { amountText, parseAmountText, type ShoppingItem, type ShoppingPlan } from '../../lib/shoppingLists';
import { SC, ss, ShoppingButton, ShoppingField } from './ui';

export interface ShoppingCompletionDetails {
    plan: ShoppingPlan;
    loyaltyUsed: boolean;
    loyaltyProgram: string | null;
    sharePrices: boolean;
}

type ReviewRow = { item: ShoppingItem; bought: boolean; paid: string };

export function ShoppingCompletionModal({ visible, plan, busy, submissionError, onCancel, onComplete }: {
    visible: boolean;
    plan: ShoppingPlan;
    busy: boolean;
    submissionError?: string | null;
    onCancel: () => void;
    onComplete: (details: ShoppingCompletionDetails) => void;
}) {
    const insets = useSafeAreaInsets();
    const [rows, setRows] = useState<ReviewRow[]>([]);
    const [loyaltyUsed, setLoyaltyUsed] = useState(false);
    const [loyaltyProgram, setLoyaltyProgram] = useState('');
    const [sharePrices, setSharePrices] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const reviewedPlan = useRef<ShoppingPlan | null>(null);

    useEffect(() => {
        // Returning to the same shop keeps the review draft. A changed list
        // starts a fresh review so prices and consent cannot cross lists.
        if (!visible || reviewedPlan.current === plan) return;
        reviewedPlan.current = plan;
        setRows(plan.items.map(item => ({ item, bought: item.purchased, paid: amountText(item.actual_total, plan.currency_code) })));
        setLoyaltyUsed(false); setLoyaltyProgram(''); setSharePrices(false); setError(null);
    }, [visible, plan]);

    const toggle = (id: string) => setRows(current => current.map(row => row.item.id === id
        ? { ...row, bought: !row.bought } : row));
    const setPaid = (id: string, paid: string) => setRows(current => current.map(row => row.item.id === id ? { ...row, paid } : row));
    const finish = () => {
        if (busy) return;
        setError(null);
        const bought = rows.filter(row => row.bought);
        if (!bought.length) { setError(t('Mark at least one item as bought.')); return; }
        for (const row of bought) {
            if (!row.paid.trim()) { setError(fillTokens(t('Enter what you paid for {name}.'), { '{name}': row.item.name })); return; }
            if (parseAmountText(row.paid, plan.currency_code) === null) {
                setError(fillTokens(t('Check the price for {name}.'), { '{name}': row.item.name })); return;
            }
        }
        const byId = new Map(rows.map(row => [row.item.id, row]));
        const items = plan.items.map(item => {
            const row = byId.get(item.id)!;
            return { ...item, purchased: row.bought,
                actual_total: row.bought ? parseAmountText(row.paid, plan.currency_code) : null };
        });
        onComplete({ plan: { ...plan, items }, loyaltyUsed,
            loyaltyProgram: loyaltyUsed ? loyaltyProgram.trim() || null : null, sharePrices });
    };

    return <Modal visible={visible} animationType="slide" onRequestClose={() => { if (!busy) onCancel(); }}>
        <SafeAreaView style={ss.screen}><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <ScrollView contentContainerStyle={[ss.content, { paddingTop: insets.top + 20 }]} keyboardShouldPersistTaps="handled">
                <Text style={ss.title}>Finish this shop</Text>
                <Text style={ss.body}>Mark what you bought and enter the total paid for each item.</Text>
                <View style={{ gap: 12 }}>{rows.map(row => <View key={row.item.id} style={ss.card}>
                    <Pressable accessibilityRole="checkbox" disabled={busy} accessibilityState={{ checked: row.bought, disabled: busy }}
                        accessibilityLabel={fillTokens(t(row.bought ? 'Mark {name} not bought' : 'Mark {name} bought'), { '{name}': row.item.name })}
                        onPress={() => toggle(row.item.id)} style={ss.row}>
                        <View style={[ss.check, row.bought && ss.checkOn]}>{row.bought && <Check size={18} color={SC.onMint} strokeWidth={3} />}</View>
                        <View style={{ flex: 1 }}><Text style={ss.itemName} translate={false}>{row.item.name}</Text>
                            {row.item.quantity > 1 && <Text style={ss.hint} translate={false}>{fillTokens(t('Quantity: {count}'), { '{count}': String(row.item.quantity) })}</Text>}</View>
                    </Pressable>
                    {row.bought && <ShoppingField label={fillTokens(t('Paid for {name}'), { '{name}': row.item.name })}
                        suffix={plan.currency_code} value={row.paid} disabled={busy} onChangeText={value => setPaid(row.item.id, value)} numeric placeholder="e.g. 2.50" />}
                </View>)}</View>

                <View style={ss.card}>
                    <Pressable accessibilityRole="checkbox" disabled={busy} accessibilityState={{ checked: loyaltyUsed, disabled: busy }} accessibilityLabel={t('Used a loyalty or membership card')}
                        onPress={() => setLoyaltyUsed(value => !value)} style={ss.row}>
                        <View style={[ss.check, loyaltyUsed && ss.checkOn]}>{loyaltyUsed && <Check size={18} color={SC.onMint} strokeWidth={3} />}</View>
                        <Text style={[ss.itemName, { flex: 1 }]}>Used a loyalty or membership card</Text>
                    </Pressable>
                    {loyaltyUsed && <ShoppingField label="Card name" value={loyaltyProgram} disabled={busy} onChangeText={setLoyaltyProgram}
                        maxLength={80} placeholder="e.g. Tesco Clubcard" hint="Optional" />}
                </View>

                <View style={ss.card}>
                    <Pressable accessibilityRole="checkbox" disabled={busy} accessibilityState={{ checked: sharePrices, disabled: busy }} accessibilityLabel={t('Share anonymous prices with Atlas')}
                        onPress={() => setSharePrices(value => !value)} style={ss.row}>
                        <View style={[ss.check, sharePrices && ss.checkOn]}>{sharePrices && <Check size={18} color={SC.onMint} strokeWidth={3} />}</View>
                        <Text style={[ss.itemName, { flex: 1 }]}>Share anonymous prices with Atlas</Text>
                    </Pressable>
                    <Text style={ss.hint}>Shares item, store, broad region, price and loyalty-card use. Never your name or list name.</Text>
                </View>

                {(error || submissionError) && <Text accessibilityRole="alert" style={ss.error}>{error || submissionError}</Text>}
                <ShoppingButton label={busy ? 'Finishing…' : 'Finish list'} disabled={busy} onPress={finish} />
                <ShoppingButton label="Keep shopping" secondary disabled={busy} onPress={onCancel} />
            </ScrollView>
        </KeyboardAvoidingView></SafeAreaView>
    </Modal>;
}
