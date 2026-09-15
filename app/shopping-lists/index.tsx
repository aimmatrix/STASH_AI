import { useState } from 'react';
import { Stack, router } from 'expo-router';
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, ShoppingBasket } from 'lucide-react-native';
import { Text } from '../../components/Text';
import { Pressable } from '../../components/Pressable';
import { useAuth } from '../../context/AuthContext';
import { useShoppingLists } from '../../hooks/useShoppingLists';
import { ShoppingSummary } from '../../components/shopping/ShoppingSummary';
import { SC, ss, ShoppingButton } from '../../components/shopping/ui';
import { fillTokens, translateUiString as t } from '../../lib/i18n/translationStore';

export default function ShoppingListsScreen() {
    const { user } = useAuth();
    const { lists, loading, error, refresh } = useShoppingLists(user?.id);
    const [archived, setArchived] = useState(false);
    const visible = lists.filter(list => list.archived === archived);
    return <SafeAreaView style={ss.screen}>
        <Stack.Screen options={{ headerShown: false }} />
        <ScrollView contentContainerStyle={ss.content} refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} tintColor={SC.mint} />}>
            <Pressable accessibilityRole="button" accessibilityLabel={t('Back')} onPress={() => router.back()} style={{ paddingVertical: 8 }}><ArrowLeft color={SC.ink} /></Pressable>
            <Text style={ss.eyebrow}>EVERYDAY NEEDS</Text><Text style={ss.title}>Shopping lists</Text>
            <Text style={ss.body}>Make room for what matters. Plan groceries, school supplies and everyday essentials with a budget of their own.</Text>
            <ShoppingButton label="New shopping list" onPress={() => router.push('/shopping-lists/new' as never)} />
            <ShoppingButton label="Build a list with Atlas" secondary onPress={() => router.push({ pathname: '/assistant/atlas', params: { shoppingList: '', ask: 'Help me build a shopping list with a budget, estimated unit prices and priorities. Ask what I need and what I can spend, then offer a shopping_list plan for me to review. Keep this separate from savings goals and my monthly budget.' } } as never)} />
            <View style={ss.row}>{[false, true].map(value => <Pressable key={String(value)} accessibilityRole="tab" accessibilityState={{ selected: archived === value }} onPress={() => setArchived(value)} style={[ss.chip, archived === value && { borderColor: SC.mint }]}><Text style={{ color: archived === value ? SC.mint : SC.muted }}>{value ? 'Archived' : 'Active'}</Text></Pressable>)}</View>
            {!user && <Text style={ss.body}>Sign in to save and sync your shopping lists.</Text>}
            {loading && <ActivityIndicator color={SC.mint} />}
            {error && <View style={ss.card}><Text style={ss.error}>{error}</Text><ShoppingButton label="Try again" secondary onPress={refresh} /></View>}
            {!loading && !error && !visible.length && <View style={ss.card}><ShoppingBasket color={SC.mint} size={30} /><Text style={ss.heading}>{archived ? 'All clear' : 'One trip. One plan.'}</Text><Text style={ss.body}>{archived ? 'Archived lists will appear here. You can restore them any time.' : 'Start with a Tesco shop, a back-to-school list, or a list of your own. Atlas can help with the estimates.'}</Text></View>}
            {visible.map(list => <Pressable key={list.id} accessibilityRole="button" accessibilityLabel={fillTokens(t('Open {name}'), { name: list.name })} onPress={() => router.push(`/shopping-lists/${list.id}` as never)} style={{ gap: 10 }}>
                <View style={ss.between}><Text style={[ss.heading, { flex: 1 }]} translate={false}>{list.name}</Text><Text style={ss.body}>{fillTokens(t('{bought}/{total} bought'), { bought: String(list.items.filter(i => i.purchased).length), total: String(list.items.length) })}</Text></View>
                {!!list.store && <Text style={ss.body} translate={false}>{list.store}</Text>}<ShoppingSummary plan={list} compact />
            </Pressable>)}
        </ScrollView>
    </SafeAreaView>;
}
