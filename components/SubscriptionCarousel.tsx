import DateTimePicker from '@react-native-community/datetimepicker';
import * as Haptics from 'expo-haptics';
import {
    Calendar,
    CreditCard,
    Film,
    Globe,
    Heart,
    Lightbulb,
    Plus,
    ShoppingBag,
    Trash2,
    Utensils,
    X,
    ChevronRight
} from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Modal,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View
} from 'react-native';
import { CATEGORY_NAMES } from '../constants/Categories';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import { DEMO_SUBSCRIPTIONS, USE_DEMO_DATA } from '../lib/demoData';
import { confirmSubscription, Subscription } from '../lib/subscriptionDetector';
import {
    cancelSubscriptionReminder,
    scheduleSubscriptionReminder,
} from '../lib/subscriptionNotifications';
import { supabase } from '../lib/supabase';
import { KeyboardDoneBar } from './KeyboardDoneBar';

const INPUT_ACCESSORY_ID = 'subCarouselInputs';

interface SubscriptionCarouselProps {
    currencySymbol: string;
    currencyCode: string;
    onUpdate?: () => void;
    compact?: boolean;
}

const CATEGORY_ICONS: Record<string, React.ComponentType<any>> = {
    'Food': Utensils,
    'Transport': Globe,
    'Shopping': ShoppingBag,
    'Entertainment': Film,
    'Bills': Lightbulb,
    'Health': Heart,
    'Subscriptions': CreditCard,
    'Other': CreditCard,
};

function getCategoryIcon(category: string) {
    return CATEGORY_ICONS[category] || CATEGORY_ICONS['Other'];
}

function getDaysUntil(dateStr: string): number {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const target = new Date(dateStr);
    const targetDay = new Date(target.getFullYear(), target.getMonth(), target.getDate());
    return Math.ceil((targetDay.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

const CYCLE_OPTIONS: ('weekly' | 'biweekly' | 'monthly')[] = ['weekly', 'biweekly', 'monthly'];
const CATEGORY_OPTIONS = CATEGORY_NAMES;

export function SubscriptionCarousel({ currencySymbol, currencyCode, onUpdate, compact = false }: SubscriptionCarouselProps) {
    const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
    const [loading, setLoading] = useState(true);
    // Single modal with mode switching: 'list' | 'edit' | 'add'
    const [modalVisible, setModalVisible] = useState(false);
    const [modalMode, setModalMode] = useState<'list' | 'edit' | 'add'>('list');

    // Edit state
    const [selectedSub, setSelectedSub] = useState<Subscription | null>(null);
    const [editMerchant, setEditMerchant] = useState('');
    const [editAmount, setEditAmount] = useState('');
    const [editCategory, setEditCategory] = useState('Bills');
    const [editNextDate, setEditNextDate] = useState(new Date());
    const [showEditDatePicker, setShowEditDatePicker] = useState(false);
    const [editCycle, setEditCycle] = useState<'weekly' | 'biweekly' | 'monthly'>('monthly');
    const [saving, setSaving] = useState(false);

    // Add state
    const [addMerchant, setAddMerchant] = useState('');
    const [addAmount, setAddAmount] = useState('');
    const [addCategory, setAddCategory] = useState('Bills');
    const [addNextDate, setAddNextDate] = useState(new Date());
    const [showAddDatePicker, setShowAddDatePicker] = useState(false);
    const [addCycle, setAddCycle] = useState<'weekly' | 'biweekly' | 'monthly'>('monthly');
    const [addSaving, setAddSaving] = useState(false);

    const fetchSubscriptions = useCallback(async () => {
        // ── Demo mode ──
        if (__DEV__ && USE_DEMO_DATA) {
            setSubscriptions(DEMO_SUBSCRIPTIONS);
            setLoading(false);
            return;
        }

        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            const { data, error } = await supabase
                .from('subscriptions')
                .select('*')
                .eq('user_id', user.id)
                .eq('is_active', true)
                .order('next_billing_date', { ascending: true });

            if (!error && data) {
                setSubscriptions(data as Subscription[]);
            }
        } catch (err) {
            console.error('[SubCarousel] Fetch error:', err);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchSubscriptions();
    }, [fetchSubscriptions]);

    const handleRemove = (sub: Subscription) => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        Alert.alert(
            'Remove Subscription',
            `Remove ${sub.merchant}? This won't cancel your actual subscription.`,
            [
                { text: 'Keep', style: 'cancel' },
                {
                    text: 'Remove',
                    style: 'destructive',
                    onPress: async () => {
                        const { error } = await supabase
                            .from('subscriptions')
                            .update({ is_active: false })
                            .eq('id', sub.id);

                        if (!error) {
                            await cancelSubscriptionReminder(sub.id);
                            setSubscriptions(prev => prev.filter(s => s.id !== sub.id));
                            onUpdate?.();
                        }
                    },
                },
            ]
        );
    };

    const handleOpenEdit = (sub: Subscription) => {
        setSelectedSub(sub);
        setEditMerchant(sub.merchant);
        setEditAmount(String(sub.amount));
        setEditCategory(sub.category || 'Bills');
        setEditNextDate(sub.next_billing_date ? new Date(sub.next_billing_date) : new Date());
        setShowEditDatePicker(false);
        setEditCycle((sub.cycle as 'weekly' | 'biweekly' | 'monthly') || 'monthly');
        setModalMode('edit');
    };

    const handleSaveEdit = async () => {
        if (!selectedSub) return;
        const merchant = editMerchant.trim();
        const newAmount = parseFloat(editAmount);
        const billingDay = editNextDate.getDate();

        if (!merchant) {
            Alert.alert('Error', 'Please enter a merchant name');
            return;
        }
        if (isNaN(newAmount) || newAmount <= 0) {
            Alert.alert('Error', 'Please enter a valid amount');
            return;
        }

        setSaving(true);
        const { error } = await supabase
            .from('subscriptions')
            .update({
                name: merchant,
                merchant,
                amount: newAmount,
                category: editCategory,
                billing_day: billingDay,
                cycle: editCycle,
                next_billing_date: editNextDate.toISOString(),
            })
            .eq('id', selectedSub.id);

        if (!error) {
            setSubscriptions(prev =>
                prev.map(s => s.id === selectedSub.id ? {
                    ...s,
                    merchant,
                    amount: newAmount,
                    category: editCategory,
                    billing_day: billingDay,
                    cycle: editCycle,
                    next_billing_date: editNextDate.toISOString(),
                } : s)
            );
            await scheduleSubscriptionReminder(
                selectedSub.id,
                merchant,
                newAmount,
                editNextDate.toISOString(),
                currencySymbol
            );
            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            onUpdate?.();
        }
        setSaving(false);
        setModalMode('list');
    };

    const handleOpenAddModal = () => {
        setAddMerchant('');
        setAddAmount('');
        setAddCategory('Bills');
        setAddNextDate(new Date());
        setShowAddDatePicker(false);
        setAddCycle('monthly');
        setModalMode('add');
    };

    const handleAddSubscription = async () => {
        const merchant = addMerchant.trim();
        const amount = parseFloat(addAmount);
        const billingDay = addNextDate.getDate();

        if (!merchant) {
            Alert.alert('Error', 'Please enter a merchant name');
            return;
        }
        if (isNaN(amount) || amount <= 0) {
            Alert.alert('Error', 'Please enter a valid amount');
            return;
        }

        setAddSaving(true);
        const success = await confirmSubscription(merchant, amount, addCategory, billingDay, addCycle, addNextDate);
        if (success) {
            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            await fetchSubscriptions();
            onUpdate?.();
        } else {
            Alert.alert('Error', 'Failed to add subscription. Please try again.');
        }
        setAddSaving(false);
        setModalMode('list');
    };

    const monthlyTotal = subscriptions.reduce((sum, s) => {
        const amt = Number(s.amount);
        if (s.cycle === 'weekly') return sum + amt * 4;
        if (s.cycle === 'biweekly') return sum + amt * 2;
        return sum + amt;
    }, 0);

    if (loading) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="small" color="#10B981" />
            </View>
        );
    }

    return (
        <View style={[styles.container, compact && styles.containerCompact]}>
            {/* Tappable summary card */}
            <View style={styles.summaryRow}>
                <Pressable
                    style={({ pressed }) => [
                        styles.summaryCard,
                        pressed && styles.summaryCardPressed,
                    ]}
                    onPress={() => { setModalMode('list'); setModalVisible(true); }}
                >
                    <View style={styles.summaryLeft}>
                        <CreditCard size={24} color="#10B981" strokeWidth={1.5} />
                        <Text style={styles.summaryTitle}>Subscriptions</Text>
                        <ChevronRight size={12} color="#4B5563" style={{ marginLeft: 'auto' }} />
                    </View>

                    {subscriptions.length > 0 ? (
                        <>
                            <Text style={styles.summaryAmount} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>
                                {formatMoney(monthlyTotal, currencyCode as CurrencyCode)}
                            </Text>
                            <Text style={styles.summarySub}>{subscriptions.length} active</Text>
                            <Text style={styles.summaryTapHint}>Tap to manage</Text>
                        </>
                    ) : (
                        <>
                            <Text style={styles.summaryAmount}>--</Text>
                            <Text style={styles.summarySub}>No subscriptions</Text>
                            <Text style={styles.summaryTapHint}>Tap to manage</Text>
                        </>
                    )}

                </Pressable>
            </View>

            {/* ===== Single Subscription Modal (list / edit / add) ===== */}
            <Modal
                visible={modalVisible}
                animationType="slide"
                presentationStyle="pageSheet"
                onRequestClose={() => {
                    if (modalMode !== 'list') { setModalMode('list'); }
                    else { setModalVisible(false); }
                }}
            >
                <View style={styles.sheetContainer}>
                    {/* ── LIST VIEW ── */}
                    {modalMode === 'list' && (
                        <>
                            <View style={styles.sheetHeader}>
                                <Text style={styles.sheetTitle}>Subscriptions</Text>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
                                    <Pressable onPress={handleOpenAddModal} hitSlop={20}>
                                        <Plus size={24} color="#10B981" />
                                    </Pressable>
                                    <Pressable onPress={() => setModalVisible(false)} hitSlop={20}>
                                        <X size={24} color="#666" />
                                    </Pressable>
                                </View>
                            </View>

                            {subscriptions.length > 0 && (
                                <View style={styles.sheetTotalRow}>
                                    <Text style={styles.sheetTotalLabel}>Monthly Total</Text>
                                    <Text style={styles.sheetTotalAmount}>
                                        {formatMoney(monthlyTotal, currencyCode as CurrencyCode)}
                                    </Text>
                                </View>
                            )}

                            <ScrollView
                                style={styles.sheetScroll}
                                contentContainerStyle={styles.sheetScrollContent}
                                showsVerticalScrollIndicator={false}
                            >
                                {subscriptions.length === 0 ? (
                                    <View style={styles.emptyState}>
                                        <View style={styles.emptyIconCircle}>
                                            <CreditCard size={28} color="#10B981" />
                                        </View>
                                        <Text style={styles.emptyTitle}>No subscriptions yet</Text>
                                        <Text style={styles.emptySub}>Add your first subscription below</Text>
                                        <Pressable
                                            style={({ pressed }) => [
                                                styles.emptyAddBtn,
                                                pressed && { opacity: 0.85 },
                                            ]}
                                            onPress={handleOpenAddModal}
                                        >
                                            <Plus size={18} color="#000000" />
                                            <Text style={styles.emptyAddBtnText}>Add Subscription</Text>
                                        </Pressable>
                                    </View>
                                ) : (
                                    <View style={styles.sheetList}>
                                        {subscriptions.map((sub, index) => {
                                            const IconComp = getCategoryIcon(sub.category);
                                            const daysUntil = getDaysUntil(sub.next_billing_date);
                                            return (
                                                <Pressable
                                                    key={sub.id}
                                                    style={({ pressed }) => [
                                                        styles.subRow,
                                                        pressed && { opacity: 0.7 },
                                                        index === subscriptions.length - 1 && { borderBottomWidth: 0 }
                                                    ]}
                                                    onPress={() => handleOpenEdit(sub)}
                                                >
                                                    <View style={styles.subRowLeft}>
                                                        <View style={styles.subRowIcon}>
                                                            <IconComp size={20} color="#10B981" />
                                                        </View>
                                                        <View style={styles.subRowInfo}>
                                                            <Text style={styles.subRowName}>{sub.merchant}</Text>
                                                            <Text style={styles.subRowMeta}>
                                                                {sub.cycle} · {daysUntil <= 0 ? 'Due today' : daysUntil === 1 ? 'Tomorrow' : `${new Date(sub.next_billing_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} (${daysUntil}d)`}
                                                            </Text>
                                                        </View>
                                                    </View>
                                                    <View style={styles.subRowRight}>
                                                        <Text style={styles.subRowAmount}>
                                                            {formatMoney(Number(sub.amount), currencyCode as CurrencyCode)}
                                                        </Text>
                                                        <Pressable
                                                            style={({ pressed }) => [styles.inlineDeleteBtn, pressed && { opacity: 0.7 }]}
                                                            onPress={(e) => {
                                                                e.stopPropagation();
                                                                handleRemove(sub);
                                                            }}
                                                            hitSlop={10}
                                                        >
                                                            <Trash2 size={18} color="#EF4444" />
                                                        </Pressable>
                                                    </View>
                                                </Pressable>
                                            );
                                        })}
                                    </View>
                                )}
                            </ScrollView>

                        </>
                    )}

                    {/* ── EDIT VIEW ── */}
                    {modalMode === 'edit' && (
                        <>
                            <View style={styles.sheetHeader}>
                                <Text style={styles.sheetTitle}>Edit Subscription</Text>
                                <Pressable onPress={() => setModalMode('list')} hitSlop={20}>
                                    <X size={24} color="#666" />
                                </Pressable>
                            </View>

                            <ScrollView
                                style={styles.sheetScroll}
                                contentContainerStyle={styles.formContent}
                                showsVerticalScrollIndicator={false}
                                keyboardShouldPersistTaps="handled"
                            >
                                <Text style={styles.addLabel}>Name</Text>
                                <TextInput
                                    style={styles.addInput}
                                    value={editMerchant}
                                    onChangeText={setEditMerchant}
                                    placeholder="e.g. Netflix"
                                    placeholderTextColor="#444444"
                                    inputAccessoryViewID={INPUT_ACCESSORY_ID}
                                />

                                <Text style={styles.addLabel}>Amount</Text>
                                <View style={styles.editInputContainer}>
                                    <Text style={styles.editPrefix}>{currencySymbol}</Text>
                                    <TextInput
                                        style={styles.editInput}
                                        value={editAmount}
                                        onChangeText={setEditAmount}
                                        keyboardType="decimal-pad"
                                        placeholder="0.00"
                                        placeholderTextColor="#444444"
                                        inputAccessoryViewID={INPUT_ACCESSORY_ID}
                                    />
                                </View>

                                <Text style={styles.addLabel}>Category</Text>
                                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
                                    <View style={styles.chipRow}>
                                        {CATEGORY_OPTIONS.map(cat => (
                                            <Pressable
                                                key={cat}
                                                style={[styles.chip, editCategory === cat && styles.chipActive]}
                                                onPress={() => setEditCategory(cat)}
                                            >
                                                <Text style={[styles.chipText, editCategory === cat && styles.chipTextActive]}>
                                                    {cat}
                                                </Text>
                                            </Pressable>
                                        ))}
                                    </View>
                                </ScrollView>

                                <Text style={styles.addLabel}>Next Billing Date</Text>
                                <Pressable
                                    style={styles.datePickerBtn}
                                    onPress={() => setShowEditDatePicker(!showEditDatePicker)}
                                >
                                    <Calendar size={18} color="#10B981" />
                                    <Text style={styles.datePickerBtnText}>
                                        {editNextDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                                    </Text>
                                </Pressable>
                                {showEditDatePicker && (
                                    <View style={styles.datePickerContainer}>
                                        <DateTimePicker
                                            value={editNextDate}
                                            mode="date"
                                            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                                            onChange={(_event: any, date?: Date) => {
                                                if (Platform.OS === 'android') setShowEditDatePicker(false);
                                                if (date) setEditNextDate(date);
                                            }}
                                            minimumDate={new Date()}
                                            themeVariant="dark"
                                        />
                                    </View>
                                )}

                                <Text style={styles.addLabel}>Billing Cycle</Text>
                                <View style={styles.chipRow}>
                                    {CYCLE_OPTIONS.map(c => (
                                        <Pressable
                                            key={c}
                                            style={[styles.chip, editCycle === c && styles.chipActive]}
                                            onPress={() => setEditCycle(c)}
                                        >
                                            <Text style={[styles.chipText, editCycle === c && styles.chipTextActive]}>
                                                {c.charAt(0).toUpperCase() + c.slice(1)}
                                            </Text>
                                        </Pressable>
                                    ))}
                                </View>

                                <View style={[styles.editActions, { marginTop: 20 }]}>
                                    <Pressable
                                        style={styles.editCancel}
                                        onPress={() => setModalMode('list')}
                                    >
                                        <Text style={styles.editCancelText}>Cancel</Text>
                                    </Pressable>
                                    <Pressable
                                        style={[styles.editSave, saving && styles.editSaveDisabled]}
                                        onPress={handleSaveEdit}
                                        disabled={saving}
                                    >
                                        {saving ? (
                                            <ActivityIndicator size="small" color="#000000" />
                                        ) : (
                                            <Text style={styles.editSaveText}>Save</Text>
                                        )}
                                    </Pressable>
                                </View>

                                <Pressable
                                    style={styles.deleteBtn}
                                    onPress={() => {
                                        setModalMode('list');
                                        if (selectedSub) handleRemove(selectedSub);
                                    }}
                                >
                                    <Text style={styles.deleteBtnText}>Delete Subscription</Text>
                                </Pressable>
                            </ScrollView>
                        </>
                    )}

                    {/* ── ADD VIEW ── */}
                    {modalMode === 'add' && (
                        <>
                            <View style={styles.sheetHeader}>
                                <Text style={styles.sheetTitle}>Add Subscription</Text>
                                <Pressable onPress={() => setModalMode('list')} hitSlop={20}>
                                    <X size={24} color="#666" />
                                </Pressable>
                            </View>

                            <ScrollView
                                style={styles.sheetScroll}
                                contentContainerStyle={styles.formContent}
                                showsVerticalScrollIndicator={false}
                                keyboardShouldPersistTaps="handled"
                            >
                                <Text style={styles.addLabel}>Merchant</Text>
                                <TextInput
                                    style={styles.addInput}
                                    value={addMerchant}
                                    onChangeText={setAddMerchant}
                                    placeholder="e.g. Netflix"
                                    placeholderTextColor="#444444"
                                    autoFocus
                                    inputAccessoryViewID={INPUT_ACCESSORY_ID}
                                />

                                <Text style={styles.addLabel}>Amount</Text>
                                <View style={styles.editInputContainer}>
                                    <Text style={styles.editPrefix}>{currencySymbol}</Text>
                                    <TextInput
                                        style={styles.editInput}
                                        value={addAmount}
                                        onChangeText={setAddAmount}
                                        keyboardType="decimal-pad"
                                        placeholder="0.00"
                                        placeholderTextColor="#444444"
                                        inputAccessoryViewID={INPUT_ACCESSORY_ID}
                                    />
                                </View>

                                <Text style={styles.addLabel}>Category</Text>
                                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
                                    <View style={styles.chipRow}>
                                        {CATEGORY_OPTIONS.map(cat => (
                                            <Pressable
                                                key={cat}
                                                style={[styles.chip, addCategory === cat && styles.chipActive]}
                                                onPress={() => setAddCategory(cat)}
                                            >
                                                <Text style={[styles.chipText, addCategory === cat && styles.chipTextActive]}>
                                                    {cat}
                                                </Text>
                                            </Pressable>
                                        ))}
                                    </View>
                                </ScrollView>

                                <Text style={styles.addLabel}>Next Billing Date</Text>
                                <Pressable
                                    style={styles.datePickerBtn}
                                    onPress={() => setShowAddDatePicker(!showAddDatePicker)}
                                >
                                    <Calendar size={18} color="#10B981" />
                                    <Text style={styles.datePickerBtnText}>
                                        {addNextDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                                    </Text>
                                </Pressable>
                                {showAddDatePicker && (
                                    <View style={styles.datePickerContainer}>
                                        <DateTimePicker
                                            value={addNextDate}
                                            mode="date"
                                            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                                            onChange={(_event: any, date?: Date) => {
                                                if (Platform.OS === 'android') setShowAddDatePicker(false);
                                                if (date) setAddNextDate(date);
                                            }}
                                            minimumDate={new Date()}
                                            themeVariant="dark"
                                        />
                                    </View>
                                )}

                                <Text style={styles.addLabel}>Billing Cycle</Text>
                                <View style={styles.chipRow}>
                                    {CYCLE_OPTIONS.map(c => (
                                        <Pressable
                                            key={c}
                                            style={[styles.chip, addCycle === c && styles.chipActive]}
                                            onPress={() => setAddCycle(c)}
                                        >
                                            <Text style={[styles.chipText, addCycle === c && styles.chipTextActive]}>
                                                {c.charAt(0).toUpperCase() + c.slice(1)}
                                            </Text>
                                        </Pressable>
                                    ))}
                                </View>

                                <View style={[styles.editActions, { marginTop: 20 }]}>
                                    <Pressable
                                        style={styles.editCancel}
                                        onPress={() => setModalMode('list')}
                                    >
                                        <Text style={styles.editCancelText}>Cancel</Text>
                                    </Pressable>
                                    <Pressable
                                        style={[styles.editSave, addSaving && styles.editSaveDisabled]}
                                        onPress={handleAddSubscription}
                                        disabled={addSaving}
                                    >
                                        {addSaving ? (
                                            <ActivityIndicator size="small" color="#000000" />
                                        ) : (
                                            <Text style={styles.editSaveText}>Add</Text>
                                        )}
                                    </Pressable>
                                </View>
                            </ScrollView>
                        </>
                    )}
                </View>
            </Modal>
            <KeyboardDoneBar nativeID={INPUT_ACCESSORY_ID} />
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        marginBottom: 8,
    },
    containerCompact: {
        marginBottom: 0,
        flex: 1,
    },
    loadingContainer: {
        height: 60,
        alignItems: 'center',
        justifyContent: 'center',
    },

    // Summary Row (card + add button)
    summaryRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        height: '100%',
    },
    // Summary Card (tappable entry point)
    summaryCard: {
        flex: 1,
        flexDirection: 'column',
        backgroundColor: '#1F2937', // Matches other grid cards
        padding: 20,
        height: '100%', // Fills the container
    },
    summaryCardPressed: {
        opacity: 0.8,
    },
    summaryAddBtn: {
        position: 'absolute',
        bottom: 16,
        right: 16,
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#10B98120',
        alignItems: 'center',
        justifyContent: 'center',
    },
    summaryAddBtnPressed: {
        opacity: 0.8,
    },
    summaryLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 16,
    },
    summaryIconCircle: {
        // Remove icon circle background to match other cards which just use straight icons
        width: 'auto',
        height: 'auto',
        backgroundColor: 'transparent',
    },
    summaryTitle: {
        fontSize: 14,
        color: '#FFFFFF',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    summarySub: {
        fontSize: 12, // Matches cardLabel on other cards
        color: '#666666',
        fontFamily: 'Inter_400Regular',
    },
    summaryAmount: {
        fontSize: 28, // Matches cardAmount on other cards
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        marginBottom: 4,
    },
    summaryPeriod: {
        fontSize: 12, // Reduced to match label size
        color: '#666666',
        fontWeight: '400',
    },
    summaryTapHint: {
        fontSize: 10,
        color: '#374151',
        fontFamily: 'Inter_400Regular',
        marginTop: 4,
    },


    // Sheet Modal (matches EditBudgetModal)
    sheetContainer: {
        flex: 1,
        backgroundColor: '#111827',
    },
    sheetHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingTop: 24,
        paddingBottom: 20,
        borderBottomWidth: 1,
        borderBottomColor: '#1F2937',
    },
    sheetTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#fff',
        fontFamily: 'Inter_700Bold',
    },
    sheetHeaderActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
    },
    sheetHeaderBtn: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: '#10B981',
        alignItems: 'center',
        justifyContent: 'center',
    },
    sheetTotalRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingVertical: 16,
        borderBottomWidth: 1,
        borderBottomColor: '#1A1A1A',
    },
    sheetTotalLabel: {
        color: '#999',
        fontSize: 14,
        fontFamily: 'Inter_500Medium',
    },
    sheetTotalAmount: {
        color: '#10B981',
        fontSize: 22,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    sheetScroll: {
        flex: 1,
    },
    sheetScrollContent: {
        padding: 20,
        paddingBottom: 100,
    },
    formContent: {
        padding: 20,
        paddingBottom: 40,
    },
    sheetList: {
        gap: 12,
    },

    // Subscription row card
    subRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#1F2937',
        borderRadius: 16,
        padding: 16,
        borderWidth: 0,
    },
    subRowLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        flex: 1,
    },
    subRowIcon: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: '#10B98115',
        alignItems: 'center',
        justifyContent: 'center',
    },
    subRowInfo: {
        justifyContent: 'center',
    },
    subRowName: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        marginBottom: 2,
    },
    subRowMeta: {
        color: '#666666',
        fontSize: 12,
        fontFamily: 'Inter_400Regular',
        textTransform: 'capitalize',
    },
    subRowRight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    subRowAmount: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    inlineDeleteBtn: {
        padding: 8,
        backgroundColor: 'rgba(239, 68, 68, 0.1)',
        borderRadius: 8,
    },


    // Delete button (inside edit modal)
    deleteBtn: {
        marginTop: 16,
        paddingVertical: 14,
        borderRadius: 12,
        backgroundColor: '#EF444415',
        alignItems: 'center',
    },
    deleteBtnText: {
        fontSize: 14,
        color: '#EF4444',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },



    // Empty State
    emptyState: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 48,
        gap: 8,
    },
    emptyIconCircle: {
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: '#10B98110',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 8,
    },
    emptyTitle: {
        fontSize: 16,
        color: '#FFFFFF',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    emptySub: {
        fontSize: 13,
        color: '#555555',
        fontFamily: 'Inter_400Regular',
    },
    emptyAddBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginTop: 20,
        backgroundColor: '#10B981',
        paddingVertical: 14,
        paddingHorizontal: 24,
        borderRadius: 14,
    },
    emptyAddBtnText: {
        fontSize: 15,
        color: '#000000',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },

    // Modals (shared)
    modalOverlay: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(0, 0, 0, 0.8)',
    },

    // Edit Modal
    editCard: {
        width: '80%',
        backgroundColor: '#1F2937',
        borderRadius: 18,
        padding: 24,
        borderWidth: 1,
        borderColor: '#374151',
    },
    editTitle: {
        fontSize: 16,
        color: '#FFFFFF',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        marginBottom: 4,
    },
    editMerchant: {
        fontSize: 13,
        color: '#666666',
        fontFamily: 'Inter_400Regular',
        marginBottom: 20,
    },
    editInputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#1F2937',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#374151',
        marginBottom: 20,
    },
    editPrefix: {
        fontSize: 18,
        color: '#10B981',
        fontWeight: '600',
        paddingLeft: 14,
        fontFamily: 'Inter_600SemiBold',
    },
    editInput: {
        flex: 1,
        fontSize: 18,
        color: '#FFFFFF',
        paddingVertical: 14,
        paddingHorizontal: 10,
        fontFamily: 'Inter_400Regular',
    },
    editActions: {
        flexDirection: 'row',
        gap: 10,
    },
    editCancel: {
        flex: 1,
        paddingVertical: 13,
        borderRadius: 12,
        alignItems: 'center',
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: '#374151',
    },
    editCancelText: {
        fontSize: 14,
        color: '#888888',
        fontFamily: 'Inter_600SemiBold',
    },
    editSave: {
        flex: 1.5,
        paddingVertical: 13,
        borderRadius: 12,
        alignItems: 'center',
        backgroundColor: '#10B981',
    },
    editSaveDisabled: {
        opacity: 0.7,
    },
    editSaveText: {
        fontSize: 14,
        color: '#000000',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },

    // Add Modal
    addModalCard: {
        width: '88%',
        maxHeight: '80%',
        backgroundColor: '#1F2937',
        borderRadius: 18,
        padding: 24,
        borderWidth: 1,
        borderColor: '#374151',
    },
    addModalTitle: {
        fontSize: 20,
        color: '#FFFFFF',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        marginBottom: 20,
    },
    addLabel: {
        fontSize: 13,
        color: '#888888',
        fontFamily: 'Inter_500Medium',
        marginBottom: 8,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    addInput: {
        backgroundColor: '#1F2937',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#374151',
        paddingVertical: 14,
        paddingHorizontal: 14,
        fontSize: 16,
        color: '#FFFFFF',
        fontFamily: 'Inter_400Regular',
        marginBottom: 16,
    },

    // Date Picker
    datePickerBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#1F2937',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#374151',
        paddingVertical: 14,
        paddingHorizontal: 14,
        marginBottom: 16,
    },
    datePickerBtnText: {
        fontSize: 16,
        color: '#FFFFFF',
        fontFamily: 'Inter_400Regular',
    },
    datePickerContainer: {
        backgroundColor: '#1F2937',
        borderRadius: 12,
        marginBottom: 16,
        overflow: 'hidden',
    },

    // Chips
    chipScroll: {
        marginBottom: 16,
    },
    chipRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginBottom: 16,
    },
    chip: {
        paddingVertical: 8,
        paddingHorizontal: 14,
        borderRadius: 20,
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: '#374151',
    },
    chipActive: {
        backgroundColor: '#10B98120',
        borderColor: '#10B981',
    },
    chipText: {
        fontSize: 13,
        color: '#888888',
        fontFamily: 'Inter_400Regular',
    },
    chipTextActive: {
        color: '#10B981',
        fontWeight: '600',
    },
});

