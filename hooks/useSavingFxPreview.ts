// hooks/useSavingFxPreview.ts
//
// The goal-currency equivalent of an amount typed in the wallet currency, shown
// in the savings review before anything is recorded. Moved out of the goal
// screen so every entry point previews the same way.
//   null      nothing to convert (same currency, or no amount yet)
//   'failed'  the rate could not be fetched
//   { goalAmount }  about what lands in the goal

import { useEffect, useState } from 'react';
import { convertAmount } from '../lib/exchangeRates';

export type SavingFxPreview = { goalAmount: number } | 'failed' | null;

const DEBOUNCE_MS = 300;

export function useSavingFxPreview(typed: number, from: string, to: string): SavingFxPreview {
    const [preview, setPreview] = useState<SavingFxPreview>(null);

    useEffect(() => {
        if (!from || !to || from === to || !(typed > 0)) {
            setPreview(null);
            return;
        }
        let cancelled = false;
        const timer = setTimeout(async () => {
            const conv = await convertAmount(typed, from, to);
            if (!cancelled) setPreview(conv ? { goalAmount: conv.converted } : 'failed');
        }, DEBOUNCE_MS);
        return () => { cancelled = true; clearTimeout(timer); };
    }, [typed, from, to]);

    return preview;
}
