import AsyncStorage from '@react-native-async-storage/async-storage';

const REGION_TAX_CHAT_CONTEXT_KEY = '@stashai:region_tax_chat_context';

/** Persist the calculator estimate so the tax chat can reference it on the next screen. */
export async function persistRegionTaxChatContext(context?: string): Promise<void> {
  if (!context?.trim()) {
    await AsyncStorage.removeItem(REGION_TAX_CHAT_CONTEXT_KEY);
    return;
  }
  await AsyncStorage.setItem(REGION_TAX_CHAT_CONTEXT_KEY, context);
}

export async function readRegionTaxChatContext(): Promise<string | undefined> {
  try {
    const value = await AsyncStorage.getItem(REGION_TAX_CHAT_CONTEXT_KEY);
    return value?.trim() ? value : undefined;
  } catch {
    return undefined;
  }
}
