/**
 * hooks/useSolonSwearingSwitch.ts
 *
 * The "Let Solon swear" switch as the user sees it, on every screen that shows
 * one (Profile row, Solon chat sheet, Solon call sheet).
 *
 * gemini-proxy only reads solon_swearing_confirmed_at while the stored style is
 * Roast me, so a switch that only wrote the timestamp would sit on and do
 * nothing for anyone on Gentle or Balanced. This hook closes that gap:
 *
 *   • `on` is what Solon will actually do: confirmed AND on Roast me. Picking
 *     Gentle afterwards shows the switch off (the confirmation is kept, so going
 *     back to Roast me turns it on again without asking twice).
 *   • `setOn(true)` moves the style to Roast me first, then stores the 18+
 *     confirmation. If the style write fails nothing else is written.
 *   • `setOn(false)` clears the confirmation and leaves the style alone.
 *
 * The caller asks "Are you 18 or over?" before `setOn(true)`
 * (confirmSwearingThen in components/SolonCharacterPicker.tsx).
 */

import { useCallback, useState } from 'react';
import type { CoachIntensitySource } from '@/lib/coachIntensity';
import { useCoachIntensity } from './useCoachIntensity';
import { useSolonSwearing } from './useSolonSwearing';

export function useSolonSwearingSwitch(
    userId: string | null | undefined,
    source: CoachIntensitySource,
): {
    on: boolean;
    saving: boolean;
    /** Resolves `true` once stored; `false` if a write failed (the user was already told). */
    setOn: (on: boolean) => Promise<boolean>;
} {
    const { level, setLevel } = useCoachIntensity(userId);
    const { on: stored, saving: storedSaving, setOn: setStored } = useSolonSwearing(userId);
    // Held from the tap until both writes settle, so the switch flips at once
    // instead of sitting off while the style write runs.
    const [pending, setPending] = useState<boolean | null>(null);

    const setOn = useCallback(
        async (next: boolean): Promise<boolean> => {
            if (!next) return setStored(false);
            setPending(true);
            try {
                if (level !== 'roast' && !(await setLevel('roast', source))) return false;
                return await setStored(true);
            } finally {
                setPending(null);
            }
        },
        [level, setLevel, setStored, source],
    );

    return {
        on: pending ?? (stored && level === 'roast'),
        saving: pending !== null || storedSaving,
        setOn,
    };
}
