import { useState } from 'react';
import { Stack, router } from 'expo-router';
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, ChevronRight, ShoppingBasket } from 'lucide-react-native';
import { Text } from '../../components/Text';
import { Pressable } from '../../components/Pressable';
import { useAuth } from '../../context/AuthContext';
import { useShoppingLists } from '../../hooks/useShoppingLists';
import { ShoppingSummary } from '../../components/shopping/ShoppingSummary';
import { SC, ss, ShoppingButton, ShoppingLink } from '../../components/shopping/ui';
import { fillTokens, translateUiString as t } from '../../lib/i18n/translationStore';

export default function ShoppingListsScreen() {
    const { user } = useAuth();
    const { lists, loading, error, unavailable, localOnly, refresh } = useShoppingLists(user?.id);
    const [tab, setTab] = useState<'active' | 'done' | 'archived'>('active');
    const hasArchived = lists.some(list => list.archived);
    const hasDone = lists.some(list => !list.archived && !!list.completed_at);
    const tabs: ('active' | 'done' | 'archived')[] = ['active'];
    if (hasDone) tabs.push('done');
    if (hasArchived) tabs.push('archived');
    const visible = lists.filter(list => tab === 'archived' ? list.archived : !list.archived && (tab === 'done' ? !!list.completed_at : !list.completed_at));
    const startWithAtlas = () => router.push({ pathname: '/assistant/atlas', params: { shoppingList: '', ask: 'Help me build a shopping list. Ask me what I need, my total budget, and any important shop, dietary or product requirements. Then suggest quantities, priorities and rough price estimates in a plan I can review.' } } as never);
    // First use: the screen is one line and one button. Atlas stays a quiet link.
    const empty = !loading && !error && !unavailable && !!user && !lists.length;
    return <SafeAreaView style={ss.screen}>
        <Stack.Screen options={{ headerShown: false }} />
        <ScrollView contentContainerStyle={[ss.content, { flexGrow: 1 }]} refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} tintColor={SC.mint} />}>
            <Pressable accessibilityRole="button" accessibilityLabel={t('Back')} onPress={() => router.dismissTo('/(tabs)' as never)} style={{ paddingVertical: 8, alignSelf: 'flex-start', minWidth: 44 }}><ArrowLeft color={SC.ink} /></Pressable>
            <Text accessibilityRole="header" style={ss.title}>Shopping lists</Text>
            {/* Finished and Archived only appear once the user has something there.
                Not 'Done': that source is the app-wide confirm button, so a
                list-state translation of it would rename every Done button. */}
            {(hasDone || hasArchived) && <View style={[ss.row, { flexWrap: 'wrap' }]}>{tabs.map(value =>
                <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: tab === value }} onPress={() => setTab(value)} style={[ss.chip, tab === value && { borderColor: SC.mint }]}>
                    <Text style={{ color: tab === value ? SC.mint : SC.muted, fontWeight: '600' }}>{value === 'active' ? 'Active' : value === 'done' ? 'Finished' : 'Archived'}</Text>
                </Pressable>)}</View>}
            {!user && <Text style={ss.body}>Sign in to save and sync your shopping lists.</Text>}
            {localOnly && <Text style={ss.body}>Testing locally. These lists stay on this device until setup is complete.</Text>}
            {loading && !lists.length && <ActivityIndicator color={SC.mint} />}
            {error && <View style={ss.card}><Text accessibilityRole="alert" style={ss.body}>{error}</Text><ShoppingButton label="Try again" secondary onPress={refresh} /></View>}
            {unavailable && <Text style={ss.body}>Shopping lists are not available yet.</Text>}
            {empty && <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, paddingVertical: 32 }}>
                <View style={{ width: 64, height: 64, borderRadius: 20, backgroundColor: SC.card, borderWidth: 1, borderColor: SC.border, alignItems: 'center', justifyContent: 'center' }}>
                    <ShoppingBasket size={30} color={SC.mint} strokeWidth={1.8} />
                </View>
                <Text style={[ss.body, { fontSize: 16, lineHeight: 24, textAlign: 'center' }]}>No lists yet. Tap New list to start one.</Text>
            </View>}
            {!loading && !error && !unavailable && !!user && !!lists.length && !visible.length && <Text style={ss.body}>{tab === 'archived' ? 'Nothing archived.' : tab === 'done' ? 'No finished lists yet.' : 'No lists yet. Tap New list to start one.'}</Text>}
            {visible.map(list => {
                const bought = list.items.filter(i => i.purchased).length;
                return <Pressable key={list.id} accessibilityRole="button" accessibilityLabel={fillTokens(t('Open {name}'), { '{name}': list.name })} onPress={() => router.push(`/shopping-lists/${list.id}` as never)}
                    style={({ pressed }) => [ss.card, { flexDirection: 'row', alignItems: 'center', gap: 12 }, pressed && { opacity: 0.7 }]}>
                    <View style={{ flex: 1, gap: 10 }}>
                        <View style={[ss.between, { flexWrap: 'wrap', rowGap: 2 }]}><Text style={[ss.heading, { flexShrink: 1 }]} translate={false}>{list.name}</Text>
                            {bought > 0 && <Text style={ss.body}>{fillTokens(t('{bought} of {total} bought'), { '{bought}': String(bought), '{total}': String(list.items.length) })}</Text>}</View>
                        <ShoppingSummary plan={list} compact completed={!!list.completed_at} />
                    </View>
                    <ChevronRight size={20} color={SC.muted} />
                </Pressable>;
            })}
        </ScrollView>
        {!!user && <View style={[ss.footer, { gap: 0 }]}>
            <ShoppingButton label="New list" disabled={unavailable} onPress={() => router.push('/shopping-lists/new' as never)} />
            {!unavailable && <ShoppingLink label="Build one with Atlas" onPress={startWithAtlas} />}
        </View>}
    </SafeAreaView>;
}
