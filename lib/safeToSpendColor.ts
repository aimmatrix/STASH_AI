import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

// Device-local colour for the daily safe-to-spend hero (ring gradient + amount
// text). Same shape as lib/shakePrefs.ts: AsyncStorage + a listener set, plus
// a hook so BalanceHeader re-renders the moment a swatch is tapped.
//
// The custom colour replaces the healthy emerald tone AND the per-account
// identity ring colour (violet/sky/teal by account kind), so the hero is one
// colour whichever page is showing. Amber (running low / at the line) and
// red (overspent / overdrawn) are warnings and stay as they are — a user who
// picks pink must still be told when they're out of money.

const STORAGE_KEY = 'safe_to_spend_color';

/** Swatches offered in the picker. Deliberately no amber/orange/red — those
 *  are the ring's warning tones and a healthy figure must never wear them. */
export const SAFE_TO_SPEND_COLOR_SWATCHES: readonly { hex: string; label: string }[] = [
    { hex: '#38BDF8', label: 'Sky' },
    { hex: '#60A5FA', label: 'Blue' },
    { hex: '#818CF8', label: 'Indigo' },
    { hex: '#A78BFA', label: 'Violet' },
    { hex: '#F472B6', label: 'Pink' },
    { hex: '#2DD4BF', label: 'Teal' },
    { hex: '#A3E635', label: 'Lime' },
];

export const DEFAULT_SAFE_TO_SPEND_COLOR = '#10B981';

// Per-account "identity" ring: a full, non-draining SOLID colour encoding
// the account kind. Deliberately outside the emerald/amber/red gauge family
// so a full account ring never reads as "100% good" or as an alarm.
export const ACCOUNT_RING_COLORS: Record<string, string> = {
    CREDIT_CARD: '#A78BFA', // violet
    TRANSACTION: '#38BDF8', // sky
    SAVINGS: '#2DD4BF', // teal
};
export const ACCOUNT_RING_FALLBACK = '#38BDF8';
export const RING_OVERDRAWN = '#F87171';

/** Solid colour for a non-overdrawn account identity ring / chip dot. A
 *  user-picked hero colour wins over the type colour — one colour across
 *  the hero and the widget, whichever page is showing. */
export function accountIdentityColor(customColor: string | null, accountType: string | undefined): string {
    return customColor ?? ACCOUNT_RING_COLORS[accountType ?? ''] ?? ACCOUNT_RING_FALLBACK;
}

export function isSafeToSpendSwatch(hex: unknown): hex is string {
    return typeof hex === 'string' && SAFE_TO_SPEND_COLOR_SWATCHES.some((s) => s.hex === hex);
}

/** Scale each RGB channel of a #RRGGBB hex towards black. `factor` 1 = same
 *  colour, 0 = black. Used to derive the gradient's dark end from the picked
 *  swatch, mirroring the emerald default's `#0B8C63 → #34D8A4` ramp. */
export function darkenHex(hex: string, factor: number): string {
    const m = /^#([0-9a-f]{6})$/i.exec(hex);
    if (!m) return hex;
    const f = Math.min(1, Math.max(0, factor));
    const n = parseInt(m[1], 16);
    const ch = (shift: number) => Math.round(((n >> shift) & 0xff) * f);
    const out = (ch(16) << 16) | (ch(8) << 8) | ch(0);
    return `#${out.toString(16).padStart(6, '0').toUpperCase()}`;
}

/** Ring gradient + text colours for a healthy figure in the given accent. */
export function safeToSpendTone(hex: string): { from: string; to: string; text: string } {
    return { from: darkenHex(hex, 0.6), to: hex, text: hex };
}

// undefined = not yet read from disk; null = default (emerald).
let cached: string | null | undefined;
let loading: Promise<string | null> | null = null;
const listeners = new Set<(hex: string | null) => void>();

export async function loadSafeToSpendColor(): Promise<string | null> {
    if (cached !== undefined) return cached;
    if (!loading) {
        loading = (async () => {
            try {
                const v = await AsyncStorage.getItem(STORAGE_KEY);
                // A tap that landed while this read was in flight already
                // wrote `cached` — the stale disk value must not undo it.
                if (cached === undefined) cached = isSafeToSpendSwatch(v) ? v : null;
            } catch {
                if (cached === undefined) cached = null;
            } finally {
                loading = null;
            }
            return cached ?? null;
        })();
    }
    return loading;
}

/** Last known value without touching disk (null until loaded). */
export function getSafeToSpendColorSync(): string | null {
    return cached ?? null;
}

export async function setSafeToSpendColor(hex: string | null): Promise<void> {
    const next = isSafeToSpendSwatch(hex) ? hex : null;
    cached = next;
    listeners.forEach((cb) => cb(next));
    try {
        if (next) await AsyncStorage.setItem(STORAGE_KEY, next);
        else await AsyncStorage.removeItem(STORAGE_KEY);
    } catch {
        // ignore — the in-memory value still drives this session
    }
}

export function onSafeToSpendColorChange(cb: (hex: string | null) => void): () => void {
    listeners.add(cb);
    return () => {
        listeners.delete(cb);
    };
}

/** Test-only: forget the in-memory cache so the next load hits storage. */
export function __resetSafeToSpendColorCache(): void {
    if (process.env.NODE_ENV !== 'test') return;
    cached = undefined;
    loading = null;
    listeners.clear();
}

// Kick the disk read off at bundle load so the hero's first frame already
// has the user's colour instead of flashing emerald and then flipping.
if (process.env.NODE_ENV !== 'test') void loadSafeToSpendColor();

/** Current custom colour, or null for the default emerald. Live-updates. */
export function useSafeToSpendColor(): string | null {
    const [color, setColor] = useState<string | null>(() => getSafeToSpendColorSync());
    useEffect(() => {
        let active = true;
        loadSafeToSpendColor().then((v) => {
            if (active) setColor(v);
        });
        const off = onSafeToSpendColorChange((v) => {
            if (active) setColor(v);
        });
        return () => {
            active = false;
            off();
        };
    }, []);
    return color;
}
