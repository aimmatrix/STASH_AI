import { requireOptionalNativeModule } from 'expo-modules-core';

export type DictationEvent = { id: string; text: string };
interface ExpenseDictationNative {
    addListener(event: 'transcript', listener: (event: DictationEvent) => void): { remove(): void };
    start(id: string): Promise<string>;
    finish(id: string): Promise<void>;
    cancel(id: string): Promise<void>;
}

// Older native builds and Android keep the manual expense path available.
export const ExpenseDictation = requireOptionalNativeModule<ExpenseDictationNative>('ExpenseDictation');
