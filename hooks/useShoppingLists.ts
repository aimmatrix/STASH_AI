import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { fetchActiveShoppingListCount, fetchShoppingLists } from '../lib/shoppingListStore';
import type { ShoppingList } from '../lib/shoppingLists';

export function useShoppingLists(userId: string | undefined) {
    const [state, setState] = useState<{ owner?: string; lists: ShoppingList[]; loading: boolean; error: string | null }>({ lists: [], loading: true, error: null });
    const generation = useRef(0);
    const refresh = useCallback(async () => {
        const gen = ++generation.current;
        setState(previous => ({ owner: userId, lists: previous.owner === userId ? previous.lists : [], loading: true, error: null }));
        if (!userId) { setState({ lists: [], loading: false, error: null }); return; }
        try {
            const lists = await fetchShoppingLists(userId);
            if (gen === generation.current) setState({ owner: userId, lists, loading: false, error: null });
        } catch (e) {
            if (gen === generation.current) setState({ owner: userId, lists: [], loading: false, error: e instanceof Error ? e.message : 'Unable to load shopping lists.' });
        }
    }, [userId]);
    useFocusEffect(useCallback(() => { void refresh(); return () => { generation.current++; }; }, [refresh]));
    return { lists: state.owner === userId ? state.lists : [], loading: state.owner !== userId || state.loading,
        error: state.owner === userId ? state.error : null, refresh };
}

/** Dashboard widget: one HEAD count per focus instead of every plan in full. */
export function useActiveShoppingListCount(userId: string | undefined) {
    const [state, setState] = useState<{ owner?: string; count: number | null; error: boolean }>({ count: null, error: false });
    const generation = useRef(0);
    useEffect(() => () => { generation.current++; }, []);
    useFocusEffect(useCallback(() => {
        const gen = ++generation.current;
        if (!userId) { setState({ count: null, error: false }); return; }
        fetchActiveShoppingListCount(userId)
            .then(count => { if (gen === generation.current) setState({ owner: userId, count, error: false }); })
            .catch(() => { if (gen === generation.current) setState({ owner: userId, count: null, error: true }); });
        return () => { generation.current++; };
    }, [userId]));
    return state.owner === userId ? state : { count: null, error: false };
}
