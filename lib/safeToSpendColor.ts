import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

// Device-local colour for the daily safe-to-spend hero (ring gradient + amount
// text). Same shape as lib/shakePrefs.ts: AsyncStorage + a listener set, plus
// a hook so BalanceHeader re-renders the moment a swatch is tapped.
//
// The colour is the same on every page — the Total gauge's healthy tone and
// every account ring / chip dot — and in the widget. Whatever swatch shows
// the tick is the colour on the ring; nothing is page-dependent. Amber (running low / at the line) and
// red (overspent / overdrawn) are warnings and stay as they are — a user who
// picks pink must still be told when they're out of money.

const STORAGE_KEY = 'safe_to_spend_color';

/** Swatches offered in the picker. Deliberately no amber/orange/red — those
 *  are the ring's warning tones and a healthy figure must never wear them. */
export const SAFE_TO_SPEND_COLOR_SWATCHES: readonly { hex: string; label: string }[] = [
    { hex: '#FFFFFF', label: 'White' },
    { hex: '#38BDF8', label: 'Sky' },
    { hex: '#60A5FA', label: 'Blue' },
    { hex: '#818CF8', label: 'Indigo' },
    { hex: '#A78BFA', label: 'Violet' },
    { hex: '#F472B6', label: 'Pink' },
    { hex: '#2DD4BF', label: 'Teal' },
    { hex: '#A3E635', label: 'Lime' },
];

export const DEFAULT_SAFE_TO_SPEND_COLOR = '#10B981';

/** The plain swatch: white on dark themes, and drawn black by the White theme. */
export const PLAIN_SAFE_TO_SPEND_COLOR = '#FFFFFF';

/**
 * The colour the hero actually uses. On the White theme the number is black until
 * the user picks otherwise, so emerald has to be a stored choice there rather
 * than the null default it is everywhere else.
 */
export function effectiveSafeToSpendColor(custom: string | null, theme: string): string | null {
    if (custom) return custom;
    return theme === 'white' ? PLAIN_SAFE_TO_SPEND_COLOR : null;
}

export const RING_OVERDRAWN = '#F87171';

/** Solid colour for a non-overdrawn account ring / chip dot: the picked
 *  swatch, else the same emerald the Total gauge uses.
 *
 *  Account rings used to fall back to a per-type "identity" colour
 *  (sky/violet/teal) when nothing was picked. Once the picker existed that
 *  made the default swatch a lie: a single-account dashboard only ever
 *  shows the account page, so the tick sat on green while the ring stayed
 *  sky-blue and tapping green visibly did nothing. */
export function heroRingColor(customColor: string | null): string {
    return customColor ?? DEFAULT_SAFE_TO_SPEND_COLOR;
}

export function isSafeToSpendSwatch(hex: unknown): hex is string {
    return typeof hex === 'string'
        && (hex === DEFAULT_SAFE_TO_SPEND_COLOR || SAFE_TO_SPEND_COLOR_SWATCHES.some((s) => s.hex === hex));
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
