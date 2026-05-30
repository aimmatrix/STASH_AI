import AsyncStorage from '@react-native-async-storage/async-storage';

const UK_TAX_CHAT_CONTEXT_KEY = '@stashai:uk_tax_chat_context';

export async function persistUkTaxChatContext(context?: string): Promise<void> {
    if (!context?.trim()) {
        await AsyncStorage.removeItem(UK_TAX_CHAT_CONTEXT_KEY);
        return;
    }
    await AsyncStorage.setItem(UK_TAX_CHAT_CONTEXT_KEY, context);
}

export async function readUkTaxChatContext(): Promise<string | undefined> {
    try {
        const value = await AsyncStorage.getItem(UK_TAX_CHAT_CONTEXT_KEY);
        return value?.trim() ? value : undefined;
    } catch {
        return undefined;
    }
}
