import { ShoppingBasket } from 'lucide-react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { router } from 'expo-router';
import { QuietRow } from './dashboard/QuietCard';
import { useAuth } from '../context/AuthContext';
import { useActiveShoppingListCount } from '../hooks/useShoppingLists';
import { fillTokens, translateUiString } from '../lib/i18n/translationStore';

// A quiet dashboard row: the active-list count sits on the right, and only a
// problem earns a second line. No lists yet is just the row and its chevron;
// the lists screen itself says what to do next.
export function ShoppingListsCard({ style }: { style?: StyleProp<ViewStyle> } = {}) {
    const { user } = useAuth();
    const { count, error, unavailable } = useActiveShoppingListCount(user?.id);
    const problem = unavailable ? 'Shopping lists are not available yet.' : error ? 'Open your lists or try again.' : null;
    const value = problem || !count ? null
        : count === 1 ? '1 active list'
        : fillTokens(translateUiString('{count} active lists'), { '{count}': String(count) });
    return (
        <QuietRow
            icon={ShoppingBasket}
            title="Shopping lists"
            value={value}
            detail={problem}
            onPress={() => router.push('/shopping-lists' as never)}
            style={style}
            testID="shopping-lists-row"
        />
    );
}
