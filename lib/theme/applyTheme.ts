// Applies the active theme to element props as JSX is created.
//
// Every element in the app already passes through one JSX runtime (see
// lib/theme/jsxRuntime.js), so this is the one place colours can be changed
// without editing the screens. With the default Stash theme `getActiveTheme()`
// is null and nothing here runs: the runtime hands props straight through.

import { Children, cloneElement, isValidElement, type ReactNode } from 'react';
import {
    BLACK_FAINT,
    BLACK_FILL_GREEN,
    BLACK_FILL_LIGHT,
    BLACK_TRACK_OFF,
    flipInkOnFill,
    isDarkFill,
    isTinted,
    parseColor,
    quietInk,
    translateColor,
    WHITE_OFF,
    WHITE_ON_FILL,
    type ColorRole,
    type ThemeId,
} from './themeColors';

let active: Exclude<ThemeId, 'stash'> | null = null;

export function getActiveTheme(): Exclude<ThemeId, 'stash'> | null {
    return active;
}

/** For the few White-only touches a rule can't make. Theme changes remount the app. */
export function isWhiteTheme(): boolean {
    return active === 'white';
}

export function setActiveTheme(theme: ThemeId): void {
    active = theme === 'stash' ? null : theme;
}

const STYLE_ROLES: Record<string, ColorRole> = {
    backgroundColor: 'surface',
    color: 'ink',
    tintColor: 'ink',
    textDecorationColor: 'ink',
    borderColor: 'line',
    borderTopColor: 'line',
    borderBottomColor: 'line',
    borderLeftColor: 'line',
    borderRightColor: 'line',
    borderStartColor: 'line',
    borderEndColor: 'line',
    outlineColor: 'line',
    shadowColor: 'shadow',
};

const PROP_ROLES: Record<string, ColorRole> = {
    color: 'ink',
    tintColor: 'ink',
    placeholderTextColor: 'ink',
    selectionColor: 'ink',
    cursorColor: 'ink',
    iconColor: 'ink',
    minimumTrackTintColor: 'ink',
    maximumTrackTintColor: 'line',
    thumbTintColor: 'ink',
    stopColor: 'gradient',
    backgroundColor: 'surface',
    ios_backgroundColor: 'surface',
    stroke: 'graphic',
    fill: 'graphic',
};

// `keepColors` styles are drawn as written: a swatch showing another theme, or
// art with its own colours.
const kept = new WeakSet<object>();

export function keepColors<T extends object>(style: T): T {
    kept.add(style);
    return style;
}

// Stylesheets are module constants, so caching by object keeps memoised children
// from re-rendering and makes a repeat pass free. Keyed per theme: the map is
// rebuilt only when the theme itself changes.
let cache = new WeakMap<object, unknown>();
let cacheTheme: ThemeId | null = null;

function styleCache(theme: ThemeId): WeakMap<object, unknown> {
    if (cacheTheme !== theme) {
        cache = new WeakMap();
        cacheTheme = theme;
    }
    return cache;
}

/** Your own message bubble on White: a soft mint, not a black slab. */
export const WHITE_OWN_BUBBLE = keepColors({ backgroundColor: '#E3F4EC' });

const DISABLED_FILL = keepColors({ backgroundColor: WHITE_OFF, opacity: 1 });

const SOFT_SHADOW = 0.08;
const SOFT_ELEVATION = 2;

function isGlowBlob(style: Record<string, unknown>): boolean {
    if (style.position !== 'absolute' || !isTinted(style.backgroundColor)) return false;
    const c = parseColor(style.backgroundColor as string);
    return !!c && c.a < 0.5 && typeof style.borderRadius === 'number' && style.borderRadius >= 24;
}

/** What a fill is, from its size: a 1px "fill" is a divider, a 6px one a bar. */
function fillRole(style: Record<string, unknown>): ColorRole {
    const small = (v: unknown, max: number) => typeof v === 'number' && v <= max;
    if (small(style.height, 2) || small(style.width, 2)) return 'line';
    if (small(style.height, 12)) return 'mark';
    // A progress fill: its size is a percentage of the track around it. A fill has nothing
    // inside it, so anything padded or with a minimum height is a card that happens to be
    // sized in percent (the half-width Home tiles), and stays a surface.
    const percent = (v: unknown) => typeof v === 'string' && v.endsWith('%');
    const holdsContent = style.minHeight !== undefined || Object.keys(style).some((k) => k.startsWith('padding'));
    if (!holdsContent && (percent(style.height) || percent(style.width))) return 'mark';
    return 'surface';
}

export function themeStyle(theme: ThemeId, style: unknown): unknown {
    if (!style) return style;
    if (typeof style === 'function') {
        return (...args: unknown[]) => themeStyle(theme, (style as (...a: unknown[]) => unknown)(...args));
    }
    if (typeof style !== 'object') return style;
    if (kept.has(style)) return style;
    if (Array.isArray(style)) {
        let changed = false;
        const out = style.map((s) => {
            const next = themeStyle(theme, s);
            if (next !== s) changed = true;
            return next;
        });
        return changed ? out : style;
    }
    // Reanimated's animated styles are live objects owned by the worklet runtime.
    if ('viewDescriptors' in style) return style;
    const memo = styleCache(theme);
    if (memo.has(style)) return memo.get(style);
    let out: Record<string, unknown> | null = null;
    const source = style as Record<string, unknown>;
    // A bare `opacity` is a disabled state. At half strength on black the fill turns
    // to mud and its dark label sinks, so Black holds it a little brighter.
    if (theme === 'black' && Object.keys(source).length === 1 && typeof source.opacity === 'number'
        && source.opacity >= 0.35 && source.opacity < 0.65) {
        out = { opacity: 0.72 };
    }
    for (const key of Object.keys(source)) {
        const role = key === 'backgroundColor' && theme === 'white' ? fillRole(source) : STYLE_ROLES[key];
        const v = source[key];
        if (!role || typeof v !== 'string') continue;
        const next = translateColor(theme, role, v);
        if (next !== v) {
            if (!out) out = { ...source };
            out[key] = next;
        }
    }
    if (theme === 'white') {
        // A soft round blob of colour behind something is a glow, not a surface.
        if (isGlowBlob(source)) {
            if (!out) out = { ...source };
            out.backgroundColor = 'transparent';
        }
        // A coloured shadow is a glow too: gone. Grey ones stay barely there.
        if (isTinted(source.shadowColor)) {
            if (!out) out = { ...source };
            out.shadowOpacity = 0;
            out.elevation = 0;
        } else if (typeof source.shadowOpacity === 'number' && source.shadowOpacity > SOFT_SHADOW) {
            if (!out) out = { ...source };
            out.shadowOpacity = SOFT_SHADOW;
        }
        if (isTinted(source.textShadowColor)) {
            if (!out) out = { ...source };
            out.textShadowRadius = 0;
            out.textShadowColor = 'transparent';
        }
        if (typeof source.elevation === 'number' && source.elevation > SOFT_ELEVATION && !isTinted(source.shadowColor)) {
            if (!out) out = { ...source };
            out.elevation = SOFT_ELEVATION;
        }
    }
    const result = out ?? style;
    memo.set(style, result);
    return result;
}

function backgroundOf(style: unknown): unknown {
    if (!style || typeof style !== 'object') return undefined;
    if (Array.isArray(style)) {
        for (let i = style.length - 1; i >= 0; i--) {
            const found = backgroundOf(style[i]);
            if (found !== undefined) return found;
        }
        return undefined;
    }
    return (style as Record<string, unknown>).backgroundColor;
}

type InkFlip = (color: string) => string | null;

function flipStyle(style: unknown, flip: InkFlip): unknown {
    if (!style || typeof style !== 'object') return style;
    if (Array.isArray(style)) return style.map((s) => flipStyle(s, flip));
    const color = (style as Record<string, unknown>).color;
    const flipped = typeof color === 'string' ? flip(color) : null;
    return flipped ? { ...style, color: flipped } : style;
}

function opacityOf(style: unknown): number | undefined {
    if (!style || typeof style !== 'object') return undefined;
    if (Array.isArray(style)) {
        for (let i = style.length - 1; i >= 0; i--) {
            const found = opacityOf(style[i]);
            if (found !== undefined) return found;
        }
        return undefined;
    }
    const o = (style as Record<string, unknown>).opacity;
    return typeof o === 'number' ? o : undefined;
}

/**
 * Text inside a filled button was translated before the button existed (JSX
 * children are created first), so white-on-green became black-on-black. Once the
 * dark fill is known, walk the children written inline and flip their ink back.
 */
function flipChildren(children: ReactNode, flip: InkFlip): ReactNode {
    let changed = false;
    const out = Children.map(children, (child) => {
        if (!isValidElement(child)) return child;
        const props = child.props as Record<string, unknown>;
        // A child with its own fill was already handled against that fill.
        if (backgroundOf(props.style) !== undefined) return child;
        const next: Record<string, unknown> = {};
        if (props.style !== undefined && typeof props.style !== 'function') {
            const style = flipStyle(props.style, flip);
            if (style !== props.style) next.style = style;
        }
        if (typeof props.color === 'string') {
            const color = flip(props.color);
            if (color) next.color = color;
        }
        if (props.children !== undefined) {
            const kids = flipChildren(props.children as ReactNode, flip);
            if (kids !== props.children) next.children = kids;
        }
        if (Object.keys(next).length === 0) return child;
        changed = true;
        return cloneElement(child, next);
    });
    return changed ? out : children;
}

/** Navigator options hold colours too: `contentStyle`, `headerTintColor` and so on. */
function themeOptions(theme: ThemeId, options: unknown): unknown {
    if (typeof options === 'function') {
        return (...args: unknown[]) => themeOptions(theme, (options as (...a: unknown[]) => unknown)(...args));
    }
    // Only navigators hold colours here. A plain `options` list belongs to a picker.
    if (!options || typeof options !== 'object' || Array.isArray(options)) return options;
    const source = options as Record<string, unknown>;
    const out: Record<string, unknown> = { ...source };
    for (const key of Object.keys(source)) {
        const v = source[key];
        if (key.endsWith('Style')) out[key] = themeStyle(theme, v);
        else if (key.endsWith('TintColor') && typeof v === 'string') out[key] = translateColor(theme, 'ink', v);
    }
    return out;
}

/** Returns props with colours translated, or the same object if nothing changed. */
export function themeProps<P extends Record<string, unknown>>(theme: ThemeId, props: P): P {
    let out: Record<string, unknown> | null = null;
    const set = (key: string, value: unknown) => {
        if (!out) out = { ...props };
        out[key] = value;
    };
    for (const key of Object.keys(props)) {
        const v = props[key];
        if (v === undefined || v === null || key === 'children') continue;
        // <StatusBar style="light" />: white clock and battery on a white page.
        if (key === 'style' && v === 'light' && theme === 'white') {
            set(key, 'dark');
            continue;
        }
        // style, contentContainerStyle, backgroundStyle, handleIndicatorStyle...
        if (key === 'style' || key.endsWith('Style')) {
            const next = themeStyle(theme, v);
            if (next !== v) set(key, next);
            continue;
        }
        if (key === 'options' || key === 'screenOptions') {
            set(key, themeOptions(theme, v));
            continue;
        }
        if (key === 'colors' && Array.isArray(v)) {
            const stops = v.map((c) => (typeof c === 'string' ? translateColor(theme, 'gradient', c) : c));
            // White is flat: a solid gradient is drawn as its first colour. Fades keep
            // their shape, because they blend content into the page.
            const solid = theme === 'white' && stops.every((c) => (parseColor(String(c))?.a ?? 0) >= 1);
            set(key, solid ? stops.map(() => stops[0]) : stops);
            continue;
        }
        if (key === 'trackColor' && typeof v === 'object') {
            const track = v as { true?: string; false?: string };
            set(key, {
                ...track,
                // Green "on" reads softer than a stack of black pills.
                // On Black an on switch is always green, and off must stay visible on a card.
                true: track.true && theme === 'black'
                    ? BLACK_FILL_GREEN
                    : track.true ? translateColor(theme, theme === 'white' ? 'ink' : 'surface', track.true) : track.true,
                false: theme === 'white' ? WHITE_OFF : track.false ? BLACK_TRACK_OFF : track.false,
            });
            continue;
        }
        // iOS date pickers draw their own digits: dark ones vanish on a white page.
        if (key === 'themeVariant' && v === 'dark' && theme === 'white') {
            set(key, 'light');
            continue;
        }
        // expo-blur: a dark blur is a heavy scrim on a white page.
        if (key === 'tint' && v === 'dark' && theme === 'white') {
            set(key, 'light');
            continue;
        }
        if (key === 'thumbColor' && theme === 'white') {
            set(key, WHITE_ON_FILL);
            continue;
        }
        if (key === 'stopColor' && typeof v === 'string' && typeof props.stopOpacity === 'number' && props.stopOpacity < 0.6) {
            set(key, translateColor(theme, 'tint', v));
            if (theme === 'white' && isTinted(v)) set('stopOpacity', 0); // No glows on White.
            continue;
        }
        // react-native-chart-kit: colours in an object, some as functions of opacity.
        if (key === 'chartConfig' && typeof v === 'object') {
            const source = v as Record<string, unknown>;
            const next: Record<string, unknown> = { ...source };
            for (const k of Object.keys(source)) {
                const c = source[k];
                if (typeof c === 'string' && k.startsWith('backgroundGradient') && !k.endsWith('Opacity')) {
                    next[k] = translateColor(theme, 'surface', c);
                } else if (typeof c === 'string' && k.startsWith('fillShadowGradient') && !k.endsWith('Opacity')) {
                    next[k] = translateColor(theme, 'tint', c);
                } else if (typeof c === 'function' && /color/i.test(k)) {
                    next[k] = (...args: unknown[]) => {
                        const out = (c as (...a: unknown[]) => unknown)(...args);
                        return typeof out === 'string' ? translateColor(theme, 'graphic', out) : out;
                    };
                }
            }
            set(key, next);
            continue;
        }
        if (key === 'ios_backgroundColor' && theme === 'black') {
            set(key, BLACK_TRACK_OFF);
            continue;
        }
        // react-native-calendars takes its colours in a `theme` object.
        if (key === 'theme' && typeof v === 'object') {
            const source = v as Record<string, unknown>;
            const next: Record<string, unknown> = { ...source };
            for (const k of Object.keys(source)) {
                const c = source[k];
                if (typeof c !== 'string' || !/color|background/i.test(k)) continue;
                next[k] = theme === 'black' && /disabled/i.test(k)
                    ? BLACK_FAINT
                    : translateColor(theme, /background/i.test(k) ? 'surface' : 'ink', c);
            }
            set(key, next);
            continue;
        }
        const role = PROP_ROLES[key];
        if (role && typeof v === 'string') {
            const next = translateColor(theme, role, v);
            if (next !== v) set(key, next);
        }
    }
    // A Switch left on its OS colours: a white thumb on a track that vanishes on black.
    if (theme === 'black' && typeof props.value === 'boolean' && props.onValueChange) {
        if (!props.trackColor) set('trackColor', { false: BLACK_TRACK_OFF, true: BLACK_FILL_GREEN });
        if (!props.ios_backgroundColor) set('ios_backgroundColor', BLACK_TRACK_OFF);
        set('thumbColor', BLACK_FILL_LIGHT);
    }
    const result = (out ?? props) as Record<string, unknown>;
    if (theme === 'white' && result.children !== undefined) {
        const gradient = Array.isArray(result.colors) ? result.colors[0] : undefined;
        const fill = backgroundOf(result.style);
        const dark = isDarkFill(fill) || isDarkFill(gradient);
        if (dark) {
            // A dimmed black button is a grey slab that shouts as loud as a live
            // one. Disabled reads better as a quiet pale button.
            const disabled = isDarkFill(fill) && (opacityOf(result.style) ?? 1) <= 0.6;
            const kids = flipChildren(result.children as ReactNode, disabled ? quietInk : flipInkOnFill);
            if (!out) out = { ...props };
            const next = out as Record<string, unknown>;
            if (kids !== result.children) next.children = kids;
            if (disabled) next.style = [result.style, DISABLED_FILL];
        }
    }
    return (out ?? props) as P;
}
