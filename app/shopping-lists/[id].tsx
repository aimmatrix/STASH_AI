import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import * as Crypto from 'expo-crypto';
import { ActivityIndicator, BackHandler, Keyboard, KeyboardAvoidingView, Modal, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Check, ChevronRight, Minus, Plus, Trash2 } from 'lucide-react-native';
import { Text } from '../../components/Text';
import { Pressable } from '../../components/Pressable';
import { TextInput } from '../../components/TextInput';
import { ScreenOverlay } from '../../components/ScreenOverlay';
import { DeleteButton } from '../../components/ui/ActionButtons';
import { useAuth } from '../../context/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import { formatMoneyAnyCurrency } from '../../constants/Currencies';
import { fillTokens, translateUiString as t } from '../../lib/i18n/translationStore';
import { ShoppingSummary } from '../../components/shopping/ShoppingSummary';
import { ShoppingCompletionModal, type ShoppingCompletionDetails } from '../../components/shopping/ShoppingCompletionModal';
import { SC, ss, ShoppingButton, ShoppingField, ShoppingLink, useSelectAllOnFocus } from '../../components/shopping/ui';
import { Disclosure } from '../../components/ui/Disclosure';
import { completeShoppingList, deleteShoppingList, fetchShoppingList, saveShoppingList } from '../../lib/shoppingListStore';
import { SHOPPING_STRESS_USER_ID } from '../../lib/shoppingStressFixture';
import { amountText, mergeShoppingProposal, parseAmountText, parseQuickAdd, parseShoppingProposal, priorityLabel, proposalPlanChanges, SHOPPING_MAX_ITEMS,
    reusableShoppingPlan, SHOPPING_PRIORITIES, ShoppingProposalError, ShoppingProposalStaleError, shoppingAtlasPrompt, shoppingAtlasRefreshPrompt, shoppingSummary, sortShoppingItems, type ShoppingItem, type ShoppingList, type ShoppingPlan, type ShoppingProposal } from '../../lib/shoppingLists';

const newItem = (name = '', quantity = 1): ShoppingItem => ({ id: Crypto.randomUUID(), name, category: 'Other', quantity,
    estimated_unit_price: null, priority: 'important', purchased: false, actual_total: null });
// Lists made in the app keep no buffer: the number on screen is the number that
// counts. Atlas may still set one on the plans it proposes, and the summary says so.
const emptyPlan = (currency: string): ShoppingPlan => ({ name: '', store: '', currency_code: currency, budget: 0, buffer_percent: 0, items: [] });
const errorMessage = (e: unknown) => e instanceof Error ? e.message : t('Something went wrong. Please try again.');
const changeLabel: Record<'name' | 'store' | 'budget' | 'buffer_percent', string> = { name: 'name', store: 'shop', budget: 'budget', buffer_percent: 'buffer' };
const proposalProblem: Record<ShoppingProposalError['reason'], string> = {
    unreadable: 'This Atlas suggestion could not be opened. Your saved list is shown below.',
    currency: 'This Atlas suggestion uses a different currency from your list. Your saved list is shown below.',
    full: 'This Atlas suggestion has too many items: a list holds up to 100, including the {count} you have already bought. Your saved list is shown below.',
};
// Say why the suggestion was not used. Only a stale one is worth asking Atlas
// about again; the others would come back the same way.
const proposalNoticeFor = (e: unknown) => e instanceof ShoppingProposalStaleError
    ? { message: t('This Atlas suggestion is out of date. Your latest saved list is shown below.'), stale: true }
    : { message: e instanceof ShoppingProposalError ? fillTokens(t(proposalProblem[e.reason]), { '{count}': String(e.boughtCount) })
        : t('This Atlas suggestion could not be applied. Your saved list is shown below.'), stale: false };

export default function ShoppingListEditor() {
    const params = useLocalSearchParams<{ id: string; proposal?: string; simulator?: string }>();
    const { user } = useAuth();
    const isStressScenario = __DEV__ && params.simulator === 'shopping-stress';
    const userId = isStressScenario ? SHOPPING_STRESS_USER_ID : user?.id;
    const { currencyCode } = useCurrency();
    // A native Modal is its own window: its SafeAreaView gets no top inset on iOS, so pad it by hand.
    const insets = useSafeAreaInsets();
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
    const [addText, setAddText] = useState('');
    const [item, setItem] = useState<ShoppingItem | null>(null);
    const [quantityText, setQuantityText] = useState('1');
    const [priceText, setPriceText] = useState('');
    const [actualText, setActualText] = useState('');
    const [itemError, setItemError] = useState<string | null>(null);
    const selectQuantity = useSelectAllOnFocus(quantityText);
    const [leaving, setLeaving] = useState(false);
    const [confirmingDelete, setConfirmingDelete] = useState(false);
    const [finishing, setFinishing] = useState(false);
    const [reloadRequested, setReloadRequested] = useState(false);
    const [planChanges, setPlanChanges] = useState<string[]>([]);
    const [proposalNotice, setProposalNotice] = useState<{ message: string; stale: boolean } | null>(null);
    const [reviewingProposal, setReviewingProposal] = useState(false);
    const [replacementProposal, setReplacementProposal] = useState<ShoppingProposal | null>(null);
    const identity = useRef({ userId, route: params.id, proposal: params.proposal });
    identity.current = { userId, route: params.id, proposal: params.proposal };
    const saving = useRef(false);
    const createId = useRef(Crypto.randomUUID());
    const draftOwner = useRef<string | undefined>(undefined);
    const createdList = useRef<{ owner: string; id: string } | null>(null);
    const loadGeneration = useRef(0);
    const load = useCallback(async (savedOnly = false) => {
        const gen = ++loadGeneration.current;
        setLoading(true); setError(null); setLoadFailed(false); setItem(null); setAddText(''); setDirty(false); setPlanChanges([]);
        setProposalNotice(null); setReviewingProposal(false); setReplacementProposal(null);
        setFinishing(false); setLeaving(false); setConfirmingDelete(false); setReloadRequested(false);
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
            let proposalNeedsSave = false;
            if (params.proposal && !savedOnly) {
                try {
                    let raw: unknown;
                    try { raw = JSON.parse(params.proposal); } catch { /* invalid suggestion: keep the saved list usable */ }
                    const proposal = parseShoppingProposal(raw);
                    if (!proposal) throw new ShoppingProposalError('unreadable', t('Atlas could not prepare this list. Please ask for a new plan.'));
                    if (proposal.list_id && !current) {
                        setReplacementProposal({ ...proposal, list_id: null, revision: null });
                        throw new Error(t('This shopping list is no longer available.'));
                    }
                    // A new proposal uses the assistant message UUID as its stable list id.
                    // Opening it again after save returns the saved list, never creates a copy.
                    next = !proposal.list_id && current ? current : mergeShoppingProposal(proposal, current);
                    proposalNeedsSave = !current || !!proposal.list_id;
                    if (proposal.list_id && current) {
                        setPlanChanges(proposalPlanChanges(proposal, current).map(c => c.field === 'budget'
                            ? `${t(changeLabel[c.field])}: ${formatMoneyAnyCurrency(Number(c.from), current.currency_code)} → ${formatMoneyAnyCurrency(Number(c.to), current.currency_code)}`
                            : c.field === 'buffer_percent' ? `${t(changeLabel[c.field])}: ${c.from}% → ${c.to}%`
                            : `${t(changeLabel[c.field])}: “${c.from || '—'}” → “${c.to || '—'}”`));
                    }
                } catch (e) {
                    if (!current) throw e;
                    // A suggestion is optional. Never block access to the user's
                    // saved items or apply an old plan over their newer changes.
                    next = current;
                    proposalNeedsSave = false;
                    setProposalNotice(proposalNoticeFor(e));
                }
            } else if (!current && params.id !== 'new') throw new Error(t('This shopping list is no longer available.'));
            setSaved(current); setPlan(next);
            setBudgetText(current || params.proposal ? amountText(next.budget, next.currency_code) : '');
            setOwner(userId); setDirty(proposalNeedsSave); setReviewingProposal(proposalNeedsSave);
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
                setSaved(current); setPlan(current); setBudgetText(amountText(current.budget, current.currency_code));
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
    const itemsIncludingQuickAdd = () => {
        const parsed = parseQuickAdd(addText);
        if (plan.items.length + parsed.length > SHOPPING_MAX_ITEMS) { setError(t('Each list can hold up to 100 items.')); return null; }
        if (parsed.some(p => p.name.length > 100)) { setError(t('Keep item names under 100 characters.')); return null; }
        return [...plan.items, ...parsed.map(p => newItem(p.name, p.quantity))];
    };
    const save = async (archive = saved?.archived ?? false): Promise<ShoppingList | null> => {
        if (!userId || owner !== userId || saving.current) return null;
        const budget = amountFromText(budgetText);
        if (budget === null) { setError(t('Enter your budget as a number, like 30.')); return null; }
        if (!plan.name.trim()) { setError(t('Give your list a name.')); return null; }
        const nextItems = itemsIncludingQuickAdd();
        if (!nextItems) return null;
        saving.current = true; setBusy(true); setError(null);
        const expected = identity.current;
        try {
            const result = await saveShoppingList(userId, saved?.id ?? (params.id === 'new' ? createId.current : params.id),
                { ...plan, budget, items: nextItems }, saved?.revision, archive);
            if (identity.current.userId !== expected.userId || identity.current.route !== expected.route || identity.current.proposal !== expected.proposal) return null;
            createdList.current = { owner: userId, id: result.id };
            setSaved(result); setPlan(result); setAddText(''); setDirty(false); setPlanChanges([]); setReviewingProposal(false); setProposalNotice(null);
            return result;
        } catch (e) { if (identity.current.userId === expected.userId) setError(errorMessage(e)); return null; }
        finally { saving.current = false; setBusy(false); }
    };
    const backToLists = () => router.dismissTo('/shopping-lists' as never);
    const remove = async () => {
        if (!userId || owner !== userId || !saved || saving.current) return;
        const generation = loadGeneration.current;
        saving.current = true; setBusy(true); setError(null); setConfirmingDelete(false);
        try { await deleteShoppingList(userId, saved.id); if (generation === loadGeneration.current) backToLists(); }
        catch (e) { if (generation === loadGeneration.current) setError(errorMessage(e)); }
        finally { saving.current = false; setBusy(false); }
    };
    // Each button sends its own request: "estimate the missing prices" on a
    // list with none missing only gets the same plan back.
    const askAtlas = async (prompt: (list: ShoppingList) => string) => {
        const result = dirty || !saved ? await save() : saved;
        if (result) router.replace({ pathname: '/assistant/atlas', params: { ask: prompt(result), shoppingList: result.id } } as never);
    };
    const complete = async (details: ShoppingCompletionDetails) => {
        if (!userId || owner !== userId || !saved || saving.current) return;
        const generation = loadGeneration.current;
        saving.current = true; setBusy(true); setError(null);
        try {
            const result = await completeShoppingList(userId, saved, details.plan, details.loyaltyUsed, details.loyaltyProgram, details.sharePrices);
            if (generation !== loadGeneration.current) return;
            setSaved(result); setPlan(result); setFinishing(false); setDirty(false);
        } catch (e) { if (generation === loadGeneration.current) setError(errorMessage(e)); }
        finally { saving.current = false; setBusy(false); }
    };
    const reuse = async () => {
        if (!userId || !saved || saving.current) return;
        const generation = loadGeneration.current;
        saving.current = true; setBusy(true); setError(null);
        try {
            const result = await saveShoppingList(userId, Crypto.randomUUID(), reusableShoppingPlan(saved));
            if (generation !== loadGeneration.current) return;
            router.replace(isStressScenario ? { pathname: '/shopping-lists/[id]', params: { id: result.id, simulator: 'shopping-stress' } } as never : `/shopping-lists/${result.id}` as never);
        } catch (e) { if (generation === loadGeneration.current) setError(errorMessage(e)); }
        finally { saving.current = false; setBusy(false); }
    };
    const editItem = (value: ShoppingItem) => {
        setItem({ ...value }); setQuantityText(String(value.quantity)); setPriceText(amountText(value.estimated_unit_price, plan.currency_code));
        setActualText(amountText(value.actual_total, plan.currency_code)); setItemError(null);
    };
    const setPurchased = (row: ShoppingItem, purchased: boolean) =>
        update({ items: plan.items.map(i => i.id === row.id ? { ...i, purchased, actual_total: purchased ? i.actual_total : null } : i) });
    const stepQuantity = (delta: number) => { const n = Number(quantityText) || 1; setQuantityText(String(Math.min(999, Math.max(1, n + delta)))); };
    // The sheet says the sum out loud, so "price for one" can't be read as the line total.
    const lineTotalHint = (value: ShoppingItem): { hint?: string; hintTone?: 'mint' | 'amber' } => {
        const quantity = Number(quantityText);
        if (!priceText.trim()) return { hint: t('No price yet, so it won’t count in the total.'), hintTone: 'amber' };
        const price = priceText === amountText(value.estimated_unit_price, plan.currency_code) ? value.estimated_unit_price : amountFromText(priceText);
        if (price === null || !Number.isInteger(quantity) || quantity < 1) return {};
        return { hint: fillTokens(t('{count} × {price} = {total}'), { '{count}': String(quantity), '{price}': money(price), '{total}': money(price * quantity) }), hintTone: 'mint' };
    };
    const commitItem = () => {
        if (!item) return;
        const quantity = Number(quantityText);
        // Reused shops can have fractional unit prices (e.g. £10 for 3).
        // Formatting the field must not change that estimate on a name edit.
        const price = priceText === amountText(item.estimated_unit_price, plan.currency_code)
            ? item.estimated_unit_price : priceText.trim() ? amountFromText(priceText) : null;
        const actual = actualText.trim() ? amountFromText(actualText) : null;
        // One message per mistake: the user fixes one thing, not a checklist.
        if (!item.name.trim()) { setItemError(t('Give the item a name.')); return; }
        if (!Number.isInteger(quantity) || quantity < 1 || quantity > 999) { setItemError(t('Quantity must be a whole number from 1 to 999.')); return; }
        if (priceText.trim() && price === null) { setItemError(t('Enter the price as a number, like 2.50, or leave it blank.')); return; }
        if (item.purchased && actualText.trim() && actual === null) { setItemError(t('Enter what you paid as a number, like 12.99, or leave it blank.')); return; }
        if (!plan.items.some(i => i.id === item.id) && plan.items.length >= SHOPPING_MAX_ITEMS) { setItemError(t('Each list can hold up to 100 items.')); return; }
        const next = { ...item, name: item.name.trim(), category: item.category.trim() || 'Other', quantity, estimated_unit_price: price, actual_total: item.purchased ? actual : null };
        update({ items: plan.items.some(i => i.id === item.id) ? plan.items.map(i => i.id === item.id ? next : i) : [...plan.items, next] }); setItem(null);
    };
    const addItems = () => {
        if (saving.current || !addText.trim()) return;
        const nextItems = itemsIncludingQuickAdd();
        if (!nextItems || nextItems.length === plan.items.length) return;
        setError(null);
        update({ items: nextItems }); setAddText('');
    };
    if (loading || (userId && !loadFailed && owner !== userId)) return <SafeAreaView style={ss.screen}><Stack.Screen options={{ headerShown: false }} /><ActivityIndicator color={SC.mint} style={{ marginTop: 80 }} /></SafeAreaView>;
    if (!userId || loadFailed) return <SafeAreaView style={ss.screen}><Stack.Screen options={{ headerShown: false }} /><View style={ss.content}>
        <Text style={ss.error}>{userId ? error : 'Sign in to use shopping lists.'}</Text>
        {!!userId && replacementProposal && <ShoppingButton label="Review as a new list" onPress={() => router.replace({ pathname: '/shopping-lists/[id]', params: {
            id: Crypto.randomUUID(), proposal: JSON.stringify(replacementProposal),
        } } as never)} />}
        {!!userId && <ShoppingButton label="Try again" secondary={!!replacementProposal} onPress={() => { void load(); }} />}
        <ShoppingButton label="Back to lists" secondary onPress={backToLists} />
    </View></SafeAreaView>;

    const statusText = busy ? 'Saving…' : dirty ? 'Not saved yet' : saved ? 'Saved' : '';
    const items = sortShoppingItems(plan.items);
    const canAdd = !busy && addText.trim().length > 0;
    const primary = dirty || !saved ? { label: busy ? 'Saving…' : 'Save list', onPress: () => { void save(); } }
        : saved.archived ? { label: 'Restore list', onPress: () => { void save(false); } }
        : saved.completed_at ? { label: busy ? 'Creating…' : 'Use this list again', onPress: () => { void reuse(); } }
        // Atlas is only the next step while prices are missing. A priced list
        // (the one Atlas just made, say) is already planned: next is the shop.
        : summary.purchasedCount === 0 && summary.unknown > 0 ? { label: 'Estimate prices with Atlas', onPress: () => { void askAtlas(shoppingAtlasPrompt); } }
        : plan.items.length > 0 ? { label: 'Mark list as done', onPress: () => setFinishing(true) }
        : null;
    // At most one quiet alternative under the main button, never a second filled one.
    // Archived matches the guard on the proposal card: the server refuses Atlas
    // turns on an archived list, so the link could only ever fail there.
    const canAskAtlas = !saved?.completed_at && !saved?.archived && summary.unknown > 0;
    const secondary: { label: string; a11y?: string; onPress: () => void } | null = busy ? null
        : (dirty || !saved) ? (canAskAtlas ? { label: 'Estimate missing prices with Atlas', onPress: () => { void askAtlas(shoppingAtlasPrompt); } } : null)
        : saved.archived || saved.completed_at ? null
        : primary?.label === 'Estimate prices with Atlas' ? { label: 'Finished shopping? Mark list as done', a11y: 'Mark list as done', onPress: () => setFinishing(true) }
        : canAskAtlas ? { label: 'Estimate missing prices with Atlas', onPress: () => { void askAtlas(shoppingAtlasPrompt); } }
        : null;
    const preview = parseQuickAdd(addText);
    const previewText = preview.map(p => p.quantity > 1 ? `${p.quantity} × ${p.name}` : p.name).join(', ');
    return <SafeAreaView style={ss.screen}>
        <Stack.Screen options={{ headerShown: false, gestureEnabled: !dirty && !busy }} />
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            accessibilityElementsHidden={confirmingDelete} importantForAccessibility={confirmingDelete ? 'no-hide-descendants' : 'auto'}>
            <ScrollView contentContainerStyle={ss.content} keyboardShouldPersistTaps="handled">
                <View style={ss.between}><Pressable accessibilityRole="button" accessibilityLabel={t('Back to shopping lists')} disabled={busy} style={{ padding: 8, marginLeft: -8 }} onPress={() => dirty ? setLeaving(true) : backToLists()}><ArrowLeft color={SC.ink} /></Pressable>
                    <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', gap: 8 }}>
                        <Text style={[ss.body, dirty && { color: SC.amber }]}>{statusText}</Text>
                        {saved && <DeleteButton iconOnly accessibilityLabel={t('Delete list')} disabled={busy} style={{ marginLeft: 4 }}
                            onPress={() => { Keyboard.dismiss(); setConfirmingDelete(true); }} />}
                    </View></View>
                {reviewingProposal && <Text style={ss.eyebrow}>{saved ? 'ATLAS CHANGED THIS LIST' : 'ATLAS MADE THIS LIST'}</Text>}
                {proposalNotice && <View style={[ss.card, { borderColor: SC.amber }]}>
                    <Text accessibilityRole="alert" style={ss.body}>{proposalNotice.message}</Text>
                    {proposalNotice.stale && saved && !saved.archived && !saved.completed_at && <ShoppingButton label="Get a fresh plan from Atlas" secondary disabled={busy} onPress={() => { void askAtlas(shoppingAtlasRefreshPrompt); }} />}
                </View>}
                {saved?.archived && <Text style={ss.eyebrow}>ARCHIVED</Text>}
                {saved?.completed_at && <Text style={ss.eyebrow}>DONE</Text>}
                {planChanges.length > 0 && <View style={[ss.card, { borderColor: SC.amber }]}>
                    <Text style={[ss.body, { color: SC.amber }]}>Atlas also changed the plan itself, not just the items:</Text>
                    {planChanges.map(line => <Text key={line} style={ss.body} translate={false}>{line}</Text>)}
                </View>}
                <View pointerEvents={busy ? 'none' : 'auto'} style={{ gap: 20 }}>
                    <ShoppingField disabled={busy || !!saved?.completed_at} large label="List name" maxLength={80} value={plan.name} onChangeText={name => update({ name })} placeholder="e.g. Weekly shop" autoFocus={!saved && !params.proposal} />
                    <ShoppingField disabled={busy || !!saved?.completed_at} label="Budget" suffix={plan.currency_code} value={budgetText} numeric placeholder="e.g. 30"
                        hint={saved?.completed_at ? undefined : 'What you plan to spend. It doesn’t move any money.'}
                        // Mid-entry text ("200.") keeps the last valid budget instead of flashing the plan to zero.
                        onChangeText={text => { setBudgetText(text); const parsed = amountFromText(text); setPlan(p => ({ ...p, budget: parsed ?? p.budget })); setDirty(true); }} />
                    {!!plan.store && <Text style={ss.body} translate={false}>{plan.store}</Text>}
                    {plan.items.length > 0 && <ShoppingSummary plan={plan} completed={!!saved?.completed_at} />}
                    {saved?.completed_at && <Text style={ss.body}>{saved.loyalty_used
                        ? fillTokens(t('Loyalty card used{card}'), { '{card}': saved.loyalty_program ? ` · ${saved.loyalty_program}` : '' })
                        : t('No loyalty card used')}</Text>}
                    <View style={{ gap: 10 }}>
                        <View style={ss.between}><Text style={ss.heading}>Items</Text>
                            {summary.purchasedCount > 0 && <Text style={ss.body}>{fillTokens(t('{bought} of {total} bought'), { '{bought}': String(summary.purchasedCount), '{total}': String(plan.items.length) })}</Text>}</View>
                        {items.map(row => {
                            const paid = row.purchased && row.actual_total !== null;
                            const cost = paid ? row.actual_total : row.estimated_unit_price !== null ? row.estimated_unit_price * row.quantity : null;
                            // Price for one, quantity and line total each get their own words,
                            // and a paid total is never shown as if it were per item.
                            const priceLine = paid ? (row.quantity > 1 ? fillTokens(t('Paid for all {count}'), { '{count}': String(row.quantity) }) : t('Paid in total'))
                                : row.estimated_unit_price === null ? (row.quantity > 1 ? fillTokens(t('Quantity: {count}'), { '{count}': String(row.quantity) }) : '')
                                : row.quantity > 1 ? fillTokens(t('{count} × {price} each'), { '{count}': String(row.quantity), '{price}': money(row.estimated_unit_price) }) : '';
                            const couldWait = !saved?.completed_at && !row.purchased && summary.wait.includes(row.id);
                            const detail = [priceLine, saved?.completed_at && !row.purchased ? t('Not bought') : couldWait ? t('Could wait') : ''].filter(Boolean).join(' · ');
                            return <View key={row.id} style={[ss.itemRow, row.purchased && { opacity: 0.85 }]}>
                                {/* One tap marks it bought — the in-store loop. What you paid stays an optional edit. */}
                                <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: row.purchased, disabled: busy || !!saved?.completed_at }} disabled={busy || !!saved?.completed_at} accessibilityLabel={fillTokens(t(row.purchased ? 'Mark {name} to buy' : 'Mark {name} bought'), { '{name}': row.name })}
                                    onPress={() => setPurchased(row, !row.purchased)} style={[ss.checkHit, ss.checkDivider]}><View style={[ss.check, row.purchased && ss.checkOn]}>{row.purchased && <Check size={18} color={SC.onMint} strokeWidth={3} />}</View></Pressable>
                                <Pressable accessibilityRole="button" disabled={busy || !!saved?.completed_at} accessibilityLabel={fillTokens(t('Edit {name}'), { '{name}': row.name })} onPress={() => editItem(row)} style={({ pressed }) => [ss.itemBody, pressed && { opacity: 0.6 }]}>
                                    <View style={{ flex: 1, gap: 2 }}>
                                        <Text style={[ss.itemName, row.purchased && ss.itemDone]} translate={false}>{row.name}</Text>
                                        {!!detail && <Text style={ss.hint} translate={false}>{detail}</Text>}
                                    </View>
                                    {cost !== null ? <Text style={[ss.itemCost, row.purchased && { color: SC.muted }]} translate={false}>{money(cost)}</Text>
                                        // Missing stays visibly incomplete, never a blank that reads as free.
                                        : !(saved?.completed_at && !row.purchased) && <Text style={[ss.hint, { color: SC.amber, fontWeight: '600' }]}>No price</Text>}
                                    {!saved?.completed_at && <ChevronRight size={18} color={SC.muted} />}
                                </Pressable>
                            </View>;
                        })}
                        {!saved?.completed_at && <View style={ss.field}>
                            <View style={ss.addRow}>
                                <TextInput accessibilityLabel={t('Add an item')} value={addText} onChangeText={text => { setAddText(text); setDirty(true); }} editable={!busy} placeholder={t('Add an item, e.g. 2 milk')} placeholderTextColor={SC.muted}
                                    style={[ss.input, { flex: 1 }, !!addText.trim() && { borderColor: SC.mint }]} maxLength={4000} returnKeyType="done" blurOnSubmit={false} onSubmitEditing={addItems} />
                                <Pressable accessibilityRole="button" accessibilityLabel={t('Add to list')} disabled={!canAdd} onPress={addItems} style={[ss.addButton, !canAdd && { opacity: 0.45 }]}><Text style={[ss.buttonText, { fontSize: 15 }]}>Add</Text></Pressable>
                            </View>
                            {/* Say how the box was read before it is committed: "2 milk" is two of milk. */}
                            {preview.length > 0 && <Text style={[ss.hint, { color: SC.mint, fontWeight: '600' }]} translate={false} accessibilityLiveRegion="polite">{fillTokens(t('Adds: {items}'), { '{items}': previewText })}</Text>}
                            {!plan.items.length && <Text style={ss.hint}>One item per line or comma. Prices are optional.</Text>}
                        </View>}
                    </View>
                    {saved && !saved.archived && !dirty && <Pressable accessibilityRole="button" accessibilityLabel={t('Archive list')} disabled={busy} onPress={() => { void save(true); }}><Text style={ss.link}>Archive list</Text></Pressable>}
                </View>
            </ScrollView>
            {(error || primary) && <View style={ss.footer}>
                {error && <Text accessibilityRole="alert" style={ss.error}>{error}</Text>}
                {error && saved && <ShoppingButton label="Reload saved list" secondary disabled={busy} onPress={() => dirty ? (setReloadRequested(true), setLeaving(true)) : void load(true)} />}
                {primary && <ShoppingButton label={primary.label} disabled={busy} onPress={primary.onPress} />}
                {secondary && <View style={{ marginTop: -6 }}><ShoppingLink label={secondary.label} accessibilityLabel={secondary.a11y} onPress={secondary.onPress} /></View>}
            </View>}
        </KeyboardAvoidingView>
        <Modal visible={item !== null} animationType="slide" onRequestClose={() => setItem(null)}>
            <SafeAreaView style={ss.screen}><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScrollView contentContainerStyle={[ss.content, { paddingTop: insets.top + 20 }]} keyboardShouldPersistTaps="handled">
                {item && <><Text style={ss.title}>{plan.items.some(i => i.id === item.id) ? 'Edit item' : 'New item'}</Text>
                    <ShoppingField label="Name" value={item.name} onChangeText={name => setItem({ ...item, name })} placeholder="e.g. Milk" autoFocus={!item.name} />
                    <View style={ss.field}><Text style={ss.label}>Quantity</Text><View style={ss.row}>
                        <Pressable accessibilityRole="button" accessibilityLabel={t('One fewer')} onPress={() => stepQuantity(-1)} style={ss.step}><Minus color={SC.ink} /></Pressable>
                        <TextInput accessibilityLabel={t('Quantity')} value={quantityText} onChangeText={setQuantityText} keyboardType="number-pad" {...selectQuantity} maxLength={3} style={[ss.input, ss.stepInput]} />
                        <Pressable accessibilityRole="button" accessibilityLabel={t('One more')} onPress={() => stepQuantity(1)} style={ss.step}><Plus color={SC.ink} /></Pressable>
                    </View></View>
                    <ShoppingField label="Price each" suffix={plan.currency_code} value={priceText} numeric onChangeText={setPriceText} placeholder="Optional"
                        {...lineTotalHint(item)} />
                    {item.purchased && <ShoppingField label="Paid in total" suffix={plan.currency_code} value={actualText} numeric onChangeText={setActualText} placeholder="Optional" hint="What you paid for all of them. Leave blank to keep the estimate." />}
                    {/* Priority quietly orders the list and decides what "could wait"; most items never need it changed. */}
                    <Disclosure title={t('Priority')} summary={t(priorityLabel[item.priority])}>
                        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{SHOPPING_PRIORITIES.map(priority => <Pressable key={priority} accessibilityRole="radio" accessibilityState={{ checked: item.priority === priority }} style={[ss.chip, item.priority === priority && { borderColor: SC.mint, backgroundColor: SC.card }]} onPress={() => setItem({ ...item, priority })}><Text style={{ color: item.priority === priority ? SC.mint : SC.muted, fontWeight: '600' }}>{priorityLabel[priority]}</Text></Pressable>)}</View>
                    </Disclosure>
                    {itemError && <Text accessibilityRole="alert" style={ss.error}>{itemError}</Text>}
                    <ShoppingButton label="Save item" onPress={commitItem} />
                    <View style={[ss.between, { flexWrap: 'wrap', marginTop: -8 }]}>
                        <ShoppingLink label="Cancel" onPress={() => setItem(null)} />
                        {plan.items.some(i => i.id === item.id) && <ShoppingLink label="Remove item" danger onPress={() => { update({ items: plan.items.filter(i => i.id !== item.id) }); setItem(null); }} />}
                    </View>
                </>}
            </ScrollView></KeyboardAvoidingView></SafeAreaView>
        </Modal>
        <ShoppingCompletionModal visible={finishing} plan={plan} busy={busy} submissionError={error} onCancel={() => setFinishing(false)} onComplete={details => { void complete(details); }} />
        {/* In-tree overlays, not native Modals — see components/ScreenOverlay.tsx (freeze class). */}
        <ScreenOverlay visible={leaving} onRequestClose={() => setLeaving(false)}>
            <View style={{ flex: 1, backgroundColor: '#000A', justifyContent: 'center', padding: 24 }}><View style={ss.card}><Text style={ss.heading}>Save your changes?</Text><Text style={ss.body}>This list has changes that are not saved yet.</Text>
                <ShoppingButton label="Save" disabled={busy} onPress={async () => { if (await save()) { setLeaving(false); if (reloadRequested) { setReloadRequested(false); void load(true); } else backToLists(); } else setLeaving(false); }} />
                <ShoppingButton label={reloadRequested ? 'Discard and reload' : 'Discard changes'} secondary disabled={busy} onPress={() => { setLeaving(false); if (reloadRequested) { setReloadRequested(false); void load(true); } else backToLists(); }} />
                <ShoppingButton label="Keep editing" secondary onPress={() => { setReloadRequested(false); setLeaving(false); }} />
            </View></View>
        </ScreenOverlay>
        <ScreenOverlay visible={confirmingDelete} onRequestClose={() => setConfirmingDelete(false)}>
            <ScrollView style={{ flex: 1, backgroundColor: 'rgba(2,6,15,0.72)' }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 28 }} keyboardShouldPersistTaps="handled">
                <View style={[ss.card, { width: '100%', maxWidth: 420, alignSelf: 'center', borderRadius: 20, padding: 24, gap: 0 }]}>
                    <View style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: SC.redWash, alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
                        <Trash2 size={24} color={SC.red} strokeWidth={1.9} />
                    </View>
                    <Text style={[ss.heading, { marginBottom: 8 }]} translate={false}>{fillTokens(t('Delete “{name}”?'), { '{name}': saved?.name ?? '' })}</Text>
                    <Text style={[ss.body, { marginBottom: 24 }]}>This removes the list for good. Nothing else in the app changes.</Text>
                    {/* Side by side, wrapping to a stack when a language or text size needs the room. */}
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                        <ShoppingButton label="Keep it" secondary disabled={busy} style={{ flexGrow: 1, flexBasis: 120, backgroundColor: SC.subtle }} onPress={() => setConfirmingDelete(false)} />
                        <ShoppingButton label="Delete" danger disabled={busy} style={{ flexGrow: 1, flexBasis: 120 }} onPress={() => { void remove(); }} />
                    </View>
                </View>
            </ScrollView>
        </ScreenOverlay>
    </SafeAreaView>;
}
