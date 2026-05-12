import { Platform, TextInput as RNTextInput } from 'react-native';

if (Platform.OS === 'web') {
  const RNTextInputState = (RNTextInput as unknown as { State?: Record<string, unknown> }).State;
  if (RNTextInputState && typeof RNTextInputState.currentlyFocusedInput !== 'function') {
    RNTextInputState.currentlyFocusedInput = () => {
      const field = RNTextInputState.currentlyFocusedField as (() => unknown) | undefined;
      return field?.() ?? null;
    };
  }
}
