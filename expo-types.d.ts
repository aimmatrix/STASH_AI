// Expo generates `expo-env.d.ts` containing this same reference, but that file
// is gitignored — so a pristine checkout (CI, a fresh clone, a new worktree)
// runs `tsc` WITHOUT expo/types loaded.
//
// That is not cosmetic: expo/types/react-native-web.d.ts augments
// `declare module 'react-native'` with the web-only members, including the
// required `readonly hovered: boolean` on PressableStateCallbackType that
// components/Pressable.tsx and its hover-styled call sites depend on. Without
// the reference the type falls back to RN's bare `{ pressed }` and those call
// sites fail with TS2339/TS2353.
//
// Keeping the reference in a tracked file (same pattern as nativewind-env.d.ts)
// makes the typecheck deterministic instead of depending on whether anyone has
// run `expo start` in that working directory.
/// <reference types="expo/types" />
