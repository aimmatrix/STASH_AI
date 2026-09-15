import { View } from 'react-native';
import { ShoppingBasket, ChevronRight } from 'lucide-react-native';
import { router } from 'expo-router';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useAuth } from '../context/AuthContext';
import { useActiveShoppingListCount } from '../hooks/useShoppingLists';
import { fillTokens, translateUiString } from '../lib/i18n/translationStore';
import { SC, ss } from './shopping/ui';
export function ShoppingListsCard() {
    const { user } = useAuth();
    const { count, error, unavailable } = useActiveShoppingListCount(user?.id);
    const body = unavailable ? 'Shopping lists are not available yet.' : error ? 'Open your lists or try again.'
        : count === null ? 'Groceries, school and everyday needs.'
        : count === 0 ? 'What do you need to get? Make a list and plan it with Atlas.'
        : count === 1 ? '1 active list' : fillTokens(translateUiString('{count} active lists'), { '{count}': String(count) });
    return <Pressable style={[ss.card, { marginHorizontal: 20, marginBottom: 16 }]} accessibilityRole="button" accessibilityLabel={translateUiString('Open shopping lists')} onPress={() => router.push('/shopping-lists' as never)}>
        <View style={ss.between}><View style={ss.row}><ShoppingBasket size={22} color={SC.mint} /><Text style={ss.heading}>Shopping lists</Text></View><ChevronRight size={20} color={SC.muted} /></View>
        <Text style={ss.body}>{body}</Text>
    </Pressable>;
}
