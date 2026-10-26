// context/ChatPaneContext.tsx
//
// On a wide screen (an unfolded foldable held like a book, an iPad in
// landscape) the Chat tab shows the open conversation beside the list instead
// of pushing it. The Atlas and group chat screens read their route params
// through usePaneParams, so the same screen works pushed (params from the URL)
// or embedded in the tab (params from here). Embedded, a screen draws no back
// button and no top safe-area padding: the tab's own header is above it.

import { createContext, useContext } from 'react';
import { useLocalSearchParams } from 'expo-router';

export type ChatPane = {
    embedded: boolean;
    /** The params the embedded screen would have had in its URL. */
    params?: Record<string, string | undefined>;
    /** Embedded Atlas switches persona in place instead of replacing the route. */
    onSwitchPersona?: (persona: string) => void;
};

const NOT_EMBEDDED: ChatPane = { embedded: false };

export const ChatPaneContext = createContext<ChatPane>(NOT_EMBEDDED);

export function useChatPane(): ChatPane {
    return useContext(ChatPaneContext);
}

/** useLocalSearchParams, unless the screen is embedded in the Chat tab's pane. */
export function usePaneParams<T extends Record<string, string | undefined>>(): T {
    const pane = useContext(ChatPaneContext);
    const routeParams = useLocalSearchParams();
    return (pane.embedded ? (pane.params ?? {}) : routeParams) as unknown as T;
}
