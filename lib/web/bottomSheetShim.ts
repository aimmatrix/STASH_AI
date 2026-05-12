import { Platform, TextInput as RNTextInput } from 'react-native';

// react-native-web's TextInputState exposes its methods unbound, so any caller
// that destructures them — `@gorhom/bottom-sheet`, `react-native-keyboard-
// controller`, etc. — loses the `this` binding and crashes with
// `undefined is not an object (evaluating 'this._currentlyFocusedNode')` on
// every keystroke. Bind the methods to the State object once at startup so
// every consumer is safe regardless of how they reach the API.
if (Platform.OS === 'web') {
  const state = (RNTextInput as unknown as { State?: Record<string, unknown> }).State;
  if (state) {
    if (state._currentlyFocusedNode === undefined) {
      state._currentlyFocusedNode = null;
    }
    for (const method of ['currentlyFocusedField', 'focusTextInput', 'blurTextInput', 'currentlyFocusedInput']) {
      const fn = state[method];
      if (typeof fn === 'function') {
        state[method] = (fn as (...args: unknown[]) => unknown).bind(state);
      }
    }
    if (typeof state.currentlyFocusedInput !== 'function') {
      const field = state.currentlyFocusedField as (() => unknown) | undefined;
      state.currentlyFocusedInput = () => field?.() ?? null;
    }
  }
}
