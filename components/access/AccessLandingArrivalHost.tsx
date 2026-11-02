// components/access/AccessLandingArrivalHost.tsx
//
// Opens the 14-day start notice when a launch lands on a calm screen other than
// Home (hooks/useHomeAccessArrival useLandingAccessArrival; routes in
// lib/access/accessLandingRoutes). Renders nothing. Mounted at the root inside
// the Face ID vault, so it can tell when the vault, the splash or a quick-add
// sheet owns the screen; Home keeps its own arrival.

import { useSegments } from 'expo-router';
import { useAccess } from '../../context/accessValue';
import { useAuth } from '../../context/AuthContext';
import { useLandingAccessArrival } from '../../hooks/useHomeAccessArrival';
import { useVaultUnlocked } from '../BiometricVault';

export function AccessLandingArrivalHost({ busy }: { busy: boolean }): null {
    const { user } = useAuth();
    const access = useAccess();
    const segments = useSegments() as string[];
    const unlocked = useVaultUnlocked();
    const userId = user && user.is_anonymous !== true ? user.id : null;
    useLandingAccessArrival({ userId, access, segments, busy: busy || !unlocked });
    return null;
}
