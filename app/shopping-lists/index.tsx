import { useState } from 'react';
import { Stack, router } from 'expo-router';
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, ChevronRight } from 'lucide-react-native';
import { Text } from '../../components/Text';
import { Pressable } from '../../components/Pressable';
import { useAuth } from '../../context/AuthContext';
import { useShoppingLists } from '../../hooks/useShoppingLists';
import { ShoppingSummary } from '../../components/shopping/ShoppingSummary';
import { SC, ss, ShoppingButton } from '../../components/shopping/ui';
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
    return <SafeAreaView style={ss.screen}>
        <Stack.Screen options={{ headerShown: false }} />
        <ScrollView contentContainerStyle={ss.content} refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} tintColor={SC.mint} />}>
            <Pressable accessibilityRole="button" accessibilityLabel={t('Back')} onPress={() => router.back()} style={{ paddingVertical: 8 }}><ArrowLeft color={SC.ink} /></Pressable>
            <Text style={ss.title}>Shopping lists</Text>
            <ShoppingButton label="New list" disabled={unavailable} onPress={() => router.push('/shopping-lists/new' as never)} />
            <ShoppingButton label="Build one with Atlas" secondary disabled={unavailable} onPress={() => router.push({ pathname: '/assistant/atlas', params: { shoppingList: '', ask: 'Help me build a shopping list with a budget, estimated unit prices and priorities. Ask what I need and what I can spend, then offer a shopping_list plan for me to review. Keep this separate from savings goals and my monthly budget.' } } as never)} />
            {/* Done and Archived only appear once the user has something there. */}
            {(hasDone || hasArchived) && <View style={ss.row}>{tabs.map(value =>
                <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: tab === value }} onPress={() => setTab(value)} style={[ss.chip, tab === value && { borderColor: SC.mint }]}>
                    <Text style={{ color: tab === value ? SC.mint : SC.muted, fontWeight: '600' }}>{value === 'active' ? 'Active' : value === 'done' ? 'Done' : 'Archived'}</Text>
                </Pressable>)}</View>}
            {!user && <Text style={ss.body}>Sign in to save and sync your shopping lists.</Text>}
            {localOnly && <Text style={ss.body}>Testing locally. These lists stay on this device until setup is complete.</Text>}
            {loading && !lists.length && <ActivityIndicator color={SC.mint} />}
            {error && <View style={ss.card}><Text style={ss.body}>{error}</Text><ShoppingButton label="Try again" secondary onPress={refresh} /></View>}
            {unavailable && <Text style={ss.body}>Shopping lists are not available yet.</Text>}
            {!loading && !error && !unavailable && !!user && !visible.length && <Text style={ss.body}>{tab === 'archived' ? 'Nothing archived.' : tab === 'done' ? 'No finished lists yet.' : 'No lists yet. Tap New list to start one.'}</Text>}
            {visible.map(list => <Pressable key={list.id} accessibilityRole="button" accessibilityLabel={fillTokens(t('Open {name}'), { '{name}': list.name })} onPress={() => router.push(`/shopping-lists/${list.id}` as never)} style={({ pressed }) => [{ gap: 10 }, pressed && { opacity: 0.7 }]}>
                <View style={ss.between}><Text style={[ss.heading, { flex: 1 }]} translate={false}>{list.name}</Text>
                    {list.items.some(i => i.purchased) && <Text style={ss.body}>{fillTokens(t('{bought} of {total} bought'), { '{bought}': String(list.items.filter(i => i.purchased).length), '{total}': String(list.items.length) })}</Text>}
                    <ChevronRight size={20} color={SC.muted} /></View>
                <ShoppingSummary plan={list} compact completed={!!list.completed_at} />
            </Pressable>)}
        </ScrollView>
    </SafeAreaView>;
}
