import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import * as Crypto from 'expo-crypto';
import { ActivityIndicator, BackHandler, KeyboardAvoidingView, Modal, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, Check, Pencil, Plus, ShoppingBasket } from 'lucide-react-native';
import { Text } from '../../components/Text';
import { Pressable } from '../../components/Pressable';
import { ScreenOverlay } from '../../components/ScreenOverlay';
import { useAuth } from '../../context/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import { formatMoneyAnyCurrency } from '../../constants/Currencies';
import { fillTokens, translateUiString as t } from '../../lib/i18n/translationStore';
import { ShoppingSummary } from '../../components/shopping/ShoppingSummary';
import { SC, ss, ShoppingButton, ShoppingField } from '../../components/shopping/ui';
import { deleteShoppingList, fetchShoppingList, saveShoppingList } from '../../lib/shoppingListStore';
import { amountText, mergeShoppingProposal, parseAmountText, parseShoppingProposal, priorityLabel, proposalPlanChanges, SHOPPING_MAX_ITEMS,
    SHOPPING_PRIORITIES, shoppingAtlasPrompt, shoppingSummary, sortShoppingItems, type ShoppingItem, type ShoppingList, type ShoppingPlan } from '../../lib/shoppingLists';

const newItem = (name = ''): ShoppingItem => ({ id: Crypto.randomUUID(), name, category: 'Other', quantity: 1,
    estimated_unit_price: null, priority: 'important', purchased: false, actual_total: null });
const emptyPlan = (currency: string): ShoppingPlan => ({ name: '', store: '', currency_code: currency, budget: 0, buffer_percent: 10, items: [] });
const errorMessage = (e: unknown) => e instanceof Error ? e.message : t('Something went wrong. Please try again.');
/** Whole or one-decimal percent, clamped to the 0–50 the plan accepts, so the field never shows a value save() would refuse. */
const bufferInput = (text: string) => {
    if (!/^\d*(?:[.,]\d?)?$/.test(text)) return null;
    const n = Number(text.replace(',', '.'));
    return n > 50 ? '50' : text;
};
const changeLabel: Record<'name' | 'store' | 'budget' | 'buffer_percent', string> = { name: 'name', store: 'shop', budget: 'budget', buffer_percent: 'buffer' };

export default function ShoppingListEditor() {
    const params = useLocalSearchParams<{ id: string; proposal?: string }>();
    const { user } = useAuth();
    const userId = user?.id;
    const { currencyCode } = useCurrency();
    // Read through refs: neither the user object (re-issued on every token
    // refresh) nor a late-resolving currency may re-run load() and wipe edits.
    const currencyRef = useRef(currencyCode);
    currencyRef.current = currencyCode;
    const [plan, setPlan] = useState<ShoppingPlan>(() => emptyPlan(currencyCode));
    const [saved, setSaved] = useState<ShoppingList | null>(null);
    const [owner, setOwner] = useState<string | undefined>();
    const [loading, setLoading] = useState(true);
    const [loadFailed, setLoadFailed] = useState(false);
    const [busy, setBusy] = useState(false);
    const [dirty, setDirty] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [budgetText, setBudgetText] = useState('');
    const [bufferText, setBufferText] = useState('10');
    const [bulkText, setBulkText] = useState('');
    const [item, setItem] = useState<ShoppingItem | null>(null);
    const [quantityText, setQuantityText] = useState('1');
    const [priceText, setPriceText] = useState('');
    const [actualText, setActualText] = useState('');
    const [itemError, setItemError] = useState<string | null>(null);
    const [leaving, setLeaving] = useState(false);
    const [confirmingDelete, setConfirmingDelete] = useState(false);
    const [reloadRequested, setReloadRequested] = useState(false);
    const [planChanges, setPlanChanges] = useState<string[]>([]);
    const identity = useRef({ userId, route: params.id, proposal: params.proposal });
    identity.current = { userId, route: params.id, proposal: params.proposal };
    const saving = useRef(false);
    const createId = useRef(Crypto.randomUUID());
    const draftOwner = useRef<string | undefined>(undefined);
    const createdList = useRef<{ owner: string; id: string } | null>(null);
    const loadGeneration = useRef(0);
    const load = useCallback(async () => {
        const gen = ++loadGeneration.current;
        setLoading(true); setError(null); setLoadFailed(false); setItem(null); setDirty(false); setPlanChanges([]);
        if (!userId) { setOwner(undefined); setLoading(false); return; }
        try {
            if (draftOwner.current !== userId) {
                draftOwner.current = userId;
                createId.current = Crypto.randomUUID();
                createdList.current = null;
            }
            const targetId = params.id === 'new' ? (createdList.current?.owner === userId ? createdList.current.id : null) : params.id;
            const current = targetId ? await fetchShoppingList(userId, targetId) : null;
            if (gen !== loadGeneration.current) return;
            let next: ShoppingPlan = current ?? emptyPlan(currencyRef.current);
            let proposalIsRevision = false;
            if (params.proposal) {
                const proposal = parseShoppingProposal(JSON.parse(params.proposal));
                if (!proposal) throw new Error(t('Atlas could not prepare this list. Please ask for a new plan.'));
                // A new proposal uses the assistant message UUID as its stable list id.
                // Opening it again after save returns the saved list, never creates a copy.
                next = !proposal.list_id && current ? current : mergeShoppingProposal(proposal, current);
                proposalIsRevision = !!proposal.list_id;
                if (proposalIsRevision && current) {
                    setPlanChanges(proposalPlanChanges(proposal, current).map(c => c.field === 'budget'
                        ? `${t(changeLabel[c.field])}: ${formatMoneyAnyCurrency(Number(c.from), current.currency_code)} → ${formatMoneyAnyCurrency(Number(c.to), current.currency_code)}`
                        : c.field === 'buffer_percent' ? `${t(changeLabel[c.field])}: ${c.from}% → ${c.to}%`
                        : `${t(changeLabel[c.field])}: “${c.from || '—'}” → “${c.to || '—'}”`));
                }
            } else if (!current && params.id !== 'new') throw new Error(t('This shopping list is no longer available.'));
            setSaved(current); setPlan(next);
            setBudgetText(current || params.proposal ? amountText(next.budget, next.currency_code) : ''); setBufferText(String(next.buffer_percent));
            setOwner(userId); setDirty(!!params.proposal && (!current || proposalIsRevision));
        } catch (e) { if (gen === loadGeneration.current) { setError(errorMessage(e)); setLoadFailed(true); } }
        finally { if (gen === loadGeneration.current) setLoading(false); }
    }, [userId, params.id, params.proposal]);
    useEffect(() => {
        const generation = loadGeneration;
        void load();
        return () => { generation.current++; };
    }, [load]);
    const latest = useRef({ saved, dirty, owner });
    latest.current = { saved, dirty, owner };
    useFocusEffect(useCallback(() => {
        let cancelled = false;
        const snapshot = latest.current;
        // Coming back from Atlas may mean a proposal was saved on another
        // editor screen. Refresh only a clean form; never discard local edits.
        if (userId && snapshot.owner === userId && snapshot.saved && !snapshot.dirty && !params.proposal) {
            void fetchShoppingList(userId, snapshot.saved.id).then(current => {
                if (cancelled || !current || latest.current.dirty || saving.current || identity.current.userId !== userId) return;
                setSaved(current); setPlan(current); setBudgetText(amountText(current.budget, current.currency_code)); setBufferText(String(current.buffer_percent));
            }).catch(e => { if (!cancelled) setError(errorMessage(e)); });
        }
        return () => { cancelled = true; };
    }, [userId, params.proposal]));
    useEffect(() => {
        const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
            if (!dirty && !busy) return false;
            if (!busy) setLeaving(true);
            return true;
        });
        return () => subscription.remove();
    }, [dirty, busy]);
    const update = (patch: Partial<ShoppingPlan>) => { setPlan(p => ({ ...p, ...patch })); setDirty(true); };
    const money = (value: number) => formatMoneyAnyCurrency(value, plan.currency_code);
    const summary = shoppingSummary(plan);
    const amountFromText = (text: string) => parseAmountText(text, plan.currency_code);
    const save = async (archive = saved?.archived ?? false): Promise<ShoppingList | null> => {
        if (!userId || owner !== userId || saving.current) return null;
        const budget = amountFromText(budgetText);
        const buffer = bufferText.trim() ? Number(bufferText.replace(',', '.')) : 0;
        if (budget === null || !Number.isFinite(buffer) || buffer < 0 || buffer > 50) {
            setError(t('Enter a valid budget and a buffer between 0 and 50%.')); return null;
        }
        if (!plan.name.trim()) { setError(t('Give your list a name.')); return null; }
        saving.current = true; setBusy(true); setError(null);
        const expected = identity.current;
        try {
            const result = await saveShoppingList(userId, saved?.id ?? (params.id === 'new' ? createId.current : params.id),
                { ...plan, budget, buffer_percent: buffer }, saved?.revision, archive);
            if (identity.current.userId !== expected.userId || identity.current.route !== expected.route || identity.current.proposal !== expected.proposal) return null;
            createdList.current = { owner: userId, id: result.id };
            setSaved(result); setPlan(result); setDirty(false); setPlanChanges([]);
            return result;
        } catch (e) { if (identity.current.userId === expected.userId) setError(errorMessage(e)); return null; }
        finally { saving.current = false; setBusy(false); }
    };
    const remove = async () => {
        if (!userId || !saved || saving.current) return;
        saving.current = true; setBusy(true); setError(null); setConfirmingDelete(false);
        try { await deleteShoppingList(userId, saved.id); router.replace('/shopping-lists' as never); }
        catch (e) { setError(errorMessage(e)); }
        finally { saving.current = false; setBusy(false); }
    };
    const askAtlas = async () => {
        const result = dirty || !saved ? await save() : saved;
        if (result) router.push({ pathname: '/assistant/atlas', params: { ask: shoppingAtlasPrompt(result), shoppingList: result.id } } as never);
    };
    const editItem = (value: ShoppingItem) => {
        setItem({ ...value }); setQuantityText(String(value.quantity)); setPriceText(amountText(value.estimated_unit_price, plan.currency_code));
        setActualText(amountText(value.actual_total, plan.currency_code)); setItemError(null);
    };
    const setPurchased = (row: ShoppingItem, purchased: boolean) =>
        update({ items: plan.items.map(i => i.id === row.id ? { ...i, purchased, actual_total: purchased ? i.actual_total : null } : i) });
    const commitItem = () => {
        if (!item) return;
        const quantity = Number(quantityText);
        const price = priceText.trim() ? amountFromText(priceText) : null;
        const actual = actualText.trim() ? amountFromText(actualText) : null;
        if (!item.name.trim() || !item.category.trim() || !Number.isInteger(quantity) || quantity < 1 || quantity > 999 ||
            (priceText.trim() && price === null) || (item.purchased && actualText.trim() && actual === null)) {
            setItemError(t('Add a name, category, whole quantity (1–999) and valid prices. Leave unknown prices blank.')); return;
        }
        if (!plan.items.some(i => i.id === item.id) && plan.items.length >= SHOPPING_MAX_ITEMS) { setItemError(t('Each list can hold up to 100 items.')); return; }
        const next = { ...item, name: item.name.trim(), category: item.category.trim(), quantity, estimated_unit_price: price, actual_total: item.purchased ? actual : null };
        update({ items: plan.items.some(i => i.id === item.id) ? plan.items.map(i => i.id === item.id ? next : i) : [...plan.items, next] }); setItem(null);
    };
    const addBulk = () => {
        const names = bulkText.split(/[\n,]/).map(s => s.trim()).filter(Boolean);
        if (!names.length) return;
        if (plan.items.length + names.length > SHOPPING_MAX_ITEMS || names.some(s => s.length > 100)) { setError(t('Use up to 100 items per list, with shorter item names.')); return; }
        update({ items: [...plan.items, ...names.map(name => newItem(name))] }); setBulkText('');
    };
    if (loading || (userId && !loadFailed && owner !== userId)) return <SafeAreaView style={ss.screen}><Stack.Screen options={{ headerShown: false }} /><ActivityIndicator color={SC.mint} style={{ marginTop: 80 }} /></SafeAreaView>;
    if (!userId || loadFailed) return <SafeAreaView style={ss.screen}><Stack.Screen options={{ headerShown: false }} /><View style={ss.content}>
        <Text style={ss.error}>{userId ? error : 'Sign in to use shopping lists.'}</Text><ShoppingButton label="Back to lists" onPress={() => router.replace('/shopping-lists' as never)} />
        {!!userId && <ShoppingButton label="Try again" secondary onPress={load} />}
    </View></SafeAreaView>;

    const statusText = busy ? 'Saving…' : dirty ? 'Unsaved changes' : saved ? 'Saved' : 'New list';
    return <SafeAreaView style={ss.screen}>
        <Stack.Screen options={{ headerShown: false, gestureEnabled: !dirty }} />
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <ScrollView contentContainerStyle={ss.content} keyboardShouldPersistTaps="handled">
                <View style={ss.between}><Pressable accessibilityRole="button" accessibilityLabel={t('Back to shopping lists')} disabled={busy} style={{ padding: 8 }} onPress={() => dirty ? setLeaving(true) : router.back()}><ArrowLeft color={SC.ink} /></Pressable>
                    <Text style={ss.body}>{statusText}</Text></View>
                <Text style={ss.eyebrow}>{params.proposal ? 'REVIEW ATLAS’S PLAN' : 'YOUR SHOPPING PLAN'}</Text>
                <Text style={ss.title} translate={!saved || !!saved.archived}>{saved?.archived ? 'Archived list' : saved ? plan.name : 'What do you need?'}</Text>
                {planChanges.length > 0 && <View style={[ss.card, { borderColor: SC.amber }]}>
                    <Text style={[ss.body, { color: SC.amber }]}>Atlas also changed the plan itself, not just the items:</Text>
                    {planChanges.map(line => <Text key={line} style={ss.body} translate={false}>{line}</Text>)}
                </View>}
                <View pointerEvents={busy ? 'none' : 'auto'} style={{ gap: 20 }}>
                    <View style={ss.card}>
                        <ShoppingField disabled={busy} label="List name" value={plan.name} onChangeText={name => update({ name })} placeholder="e.g. Back to school" />
                        <ShoppingField disabled={busy} label="Shop or occasion (optional)" value={plan.store} onChangeText={store => update({ store })} placeholder="e.g. Tesco" />
                        <View style={ss.row}><View style={{ flex: 1 }}><ShoppingField disabled={busy} label="Budget" suffix={plan.currency_code} value={budgetText} numeric
                            // Mid-entry text ("200.") keeps the last valid budget instead of flashing the plan to zero.
                            onChangeText={text => { setBudgetText(text); const parsed = amountFromText(text); setPlan(p => ({ ...p, budget: parsed ?? p.budget })); setDirty(true); }} placeholder="200" /></View>
                            <View style={{ flex: 1 }}><ShoppingField disabled={busy} label="Price buffer (%)" value={bufferText} numeric onChangeText={text => {
                                const accepted = bufferInput(text); if (accepted === null) return;
                                setBufferText(accepted); update({ buffer_percent: accepted.trim() ? Number(accepted.replace(',', '.')) : 0 }); }} /></View></View>
                        <Text style={ss.body}>Keep a little aside for price changes. This list has its own budget; it does not reserve or move money.</Text>
                    </View>
                    <ShoppingSummary plan={plan} />
                    {saved?.archived ? <ShoppingButton label="Restore list" onPress={() => { void save(false); }} /> : <>
                        <ShoppingButton label={dirty || !saved ? 'Save & plan with Atlas' : 'Plan with Atlas'} onPress={askAtlas} />
                        <Text style={ss.body}>Atlas can estimate prices, suggest swaps and help decide what could wait. Estimates are not live shop prices.</Text>
                    </>}
                    <View style={ss.between}><Text style={ss.heading}>{fillTokens(t('Items · {bought}/{total} bought'), { bought: String(summary.purchasedCount), total: String(plan.items.length) })}</Text>
                        <Pressable accessibilityRole="button" accessibilityLabel={t('Add item')} style={{ padding: 10 }} onPress={() => editItem(newItem())}><Plus color={SC.mint} /></Pressable></View>
                    {!plan.items.length && <View style={ss.card}><ShoppingBasket color={SC.mint} /><Text style={ss.heading}>Start with the essentials</Text><Text style={ss.body}>Add what you need, even if you don’t know the price yet.</Text>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{['Groceries', 'Back to school', 'Home essentials'].map(name => <Pressable key={name} style={ss.chip} onPress={() => update({ name: t(name) })}><Text style={{ color: SC.mint }}>{name}</Text></Pressable>)}</View>
                    </View>}
                    {sortShoppingItems(plan.items).map(row => {
                        const status = row.purchased ? 'Bought' : summary.needsPrice.includes(row.id) ? 'Needs a price' : summary.wait.includes(row.id) ? 'Review / could wait' : 'Fits known budget';
                        const cost = row.purchased && row.actual_total !== null ? row.actual_total : row.estimated_unit_price !== null ? row.estimated_unit_price * row.quantity : null;
                        return <View key={row.id} style={[ss.card, { gap: 10 }]}>
                            <View style={ss.row}>
                                {/* One tap marks it bought — the in-store loop. The actual total stays an optional edit. */}
                                <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: row.purchased }} accessibilityLabel={fillTokens(t(row.purchased ? 'Mark {name} to buy' : 'Mark {name} bought'), { name: row.name })} onPress={() => setPurchased(row, !row.purchased)}
                                    style={{ minWidth: 44, minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: row.purchased ? SC.mint : SC.border, alignItems: 'center', justifyContent: 'center' }}>{row.purchased && <Check size={20} color={SC.mint} />}</Pressable>
                                <View style={{ flex: 1 }}><Text style={[ss.heading, { fontSize: 16, textDecorationLine: row.purchased ? 'line-through' : 'none' }]} translate={false}>{row.name}</Text><Text style={ss.body} translate={false}>{row.quantity} × {row.estimated_unit_price === null ? t('price unknown') : money(row.estimated_unit_price)} · {row.category}</Text></View>
                                <Pressable accessibilityRole="button" accessibilityLabel={fillTokens(t('Edit {name}'), { name: row.name })} style={{ padding: 12 }} onPress={() => editItem(row)}><Pencil size={17} color={SC.muted} /></Pressable>
                            </View>
                            <View style={ss.between}><Text style={[ss.body, { flex: 1, color: row.priority === 'essential' ? SC.mint : SC.muted }]}>{priorityLabel[row.priority]}{' · '}{status}</Text><Text style={{ color: SC.ink }}>{cost === null ? '—' : `${row.purchased && row.actual_total !== null ? '' : '≈ '}${money(cost)}`}</Text></View>
                        </View>;
                    })}
                    <View style={ss.card}><ShoppingField disabled={busy} label="Quick add" value={bulkText} onChangeText={setBulkText} multiline placeholder={'Milk, rice, notebooks\nOne item per line, or separate with commas'} /><ShoppingButton label="Add to list" secondary onPress={addBulk} /></View>
                    <Text style={ss.body}>The suggested order starts with essentials. “Fits known budget” is provisional until every price and bought total is confirmed. Checking an item off only tracks this list; log spending separately if needed.</Text>
                </View>
                {error && <Text accessibilityRole="alert" style={ss.error}>{error}</Text>}
                <ShoppingButton label={busy ? 'Saving…' : dirty || !saved ? 'Save list' : 'Saved'} disabled={busy || (!dirty && !!saved)} onPress={() => { void save(); }} />
                {saved && !saved.archived && <ShoppingButton label="Archive list" secondary disabled={busy} onPress={() => { void save(true); }} />}
                {saved?.archived && <ShoppingButton label="Delete list" secondary disabled={busy} onPress={() => setConfirmingDelete(true)} />}
                <ShoppingButton label="Reload saved list" secondary disabled={busy} onPress={() => dirty ? (setReloadRequested(true), setLeaving(true)) : void load()} />
            </ScrollView>
        </KeyboardAvoidingView>
        <Modal visible={item !== null} animationType="slide" onRequestClose={() => setItem(null)}>
            <SafeAreaView style={ss.screen}><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScrollView contentContainerStyle={ss.content} keyboardShouldPersistTaps="handled">
                {item && <><Text style={ss.title}>{item.purchased ? 'Bought item' : 'Plan an item'}</Text>
                    <ShoppingField label="Item name" value={item.name} onChangeText={name => setItem({ ...item, name })} />
                    <ShoppingField label="Category" value={item.category} onChangeText={category => setItem({ ...item, category })} placeholder="Food, School, Home…" />
                    <ShoppingField label="Quantity" value={quantityText} numeric onChangeText={setQuantityText} />
                    <ShoppingField label="Estimated price per item" suffix={plan.currency_code} value={priceText} numeric onChangeText={setPriceText} placeholder="Leave blank if unknown" />
                    <Text style={ss.label}>Priority</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{SHOPPING_PRIORITIES.map(priority => <Pressable key={priority} accessibilityRole="radio" accessibilityState={{ checked: item.priority === priority }} style={[ss.chip, item.priority === priority && { borderColor: SC.mint }]} onPress={() => setItem({ ...item, priority })}><Text style={{ color: item.priority === priority ? SC.mint : SC.muted }}>{priorityLabel[priority]}</Text></Pressable>)}</View>
                    {item.purchased && <><ShoppingField label="Actual total for all units" suffix={`${quantityText || '1'} · ${plan.currency_code}`} value={actualText} numeric onChangeText={setActualText} placeholder="Total paid, not unit price" /><Text style={ss.body}>Leave blank to keep the estimate until you know. This does not log a bank transaction.</Text></>}
                    {itemError && <Text style={ss.error}>{itemError}</Text>}
                    <ShoppingButton label="Save item changes" onPress={commitItem} /><ShoppingButton label="Cancel" secondary onPress={() => setItem(null)} />
                    {plan.items.some(i => i.id === item.id) && <ShoppingButton label="Remove item" secondary onPress={() => { update({ items: plan.items.filter(i => i.id !== item.id) }); setItem(null); }} />}
                </>}
            </ScrollView></KeyboardAvoidingView></SafeAreaView>
        </Modal>
        {/* In-tree overlays, not native Modals — see components/ScreenOverlay.tsx (freeze class). */}
        <ScreenOverlay visible={leaving} onRequestClose={() => setLeaving(false)}>
            <View style={{ flex: 1, backgroundColor: '#000A', justifyContent: 'center', padding: 24 }}><View style={ss.card}><Text style={ss.heading}>Keep your changes?</Text><Text style={ss.body}>Save this list before leaving, or discard your unsaved changes.</Text>
                <ShoppingButton label="Save & back to lists" disabled={busy} onPress={async () => { if (await save()) { setLeaving(false); router.replace('/shopping-lists' as never); } else setLeaving(false); }} />
                <ShoppingButton label={reloadRequested ? 'Discard & reload saved list' : 'Discard & back to lists'} secondary disabled={busy} onPress={() => { setLeaving(false); if (reloadRequested) { setReloadRequested(false); void load(); } else router.replace('/shopping-lists' as never); }} />
                <ShoppingButton label="Keep editing" secondary onPress={() => { setReloadRequested(false); setLeaving(false); }} />
            </View></View>
        </ScreenOverlay>
        <ScreenOverlay visible={confirmingDelete} onRequestClose={() => setConfirmingDelete(false)}>
            <View style={{ flex: 1, backgroundColor: '#000A', justifyContent: 'center', padding: 24 }}><View style={ss.card}><Text style={ss.heading}>Delete this list?</Text><Text style={ss.body}>This removes the list and its bought totals for good. Nothing else in the app changes.</Text>
                <ShoppingButton label="Delete for good" disabled={busy} onPress={() => { void remove(); }} />
                <ShoppingButton label="Keep it archived" secondary onPress={() => setConfirmingDelete(false)} />
            </View></View>
        </ScreenOverlay>
    </SafeAreaView>;
}
