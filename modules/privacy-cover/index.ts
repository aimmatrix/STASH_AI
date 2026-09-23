// JS entry for the local privacy-cover Expo module (iOS only). Driven by
// components/BiometricVault.tsx.

import { requireOptionalNativeModule } from 'expo-modules-core';

interface PrivacyCoverNativeModule {
    setEnabled(enabled: boolean): void;
}

// Optional so JS never throws at import time (Jest, Android, or a binary that
// predates the module) — callers fall back to the JS cover when null.
export const PrivacyCover = requireOptionalNativeModule<PrivacyCoverNativeModule>('PrivacyCover');
