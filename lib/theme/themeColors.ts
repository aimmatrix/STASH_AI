// Colour rules for the optional app themes.
//
// The app's screens hard-code a dark palette (thousands of literals across a few
// hundred files), so a theme is a set of RULES that turn any of those colours
// into the theme's equivalent, not a token table every screen must adopt. The
// rules depend on what the colour is doing: the same #10B981 is black as a
// button fill and deep green as text. Pure functions, no React.

export type ThemeId = 'stash' | 'white' | 'black';

/** What a colour is doing on screen, which decides how it is translated. */
export type ColorRole = 'surface' | 'ink' | 'line' | 'graphic' | 'gradient' | 'shadow' | 'mark' | 'tint';

type Rgba = { r: number; g: number; b: number; a: number };

// White follows what the best white-background apps share: pure white page, cards
// a whisper off it (#F7-#F8), near-black ink rather than black, colour only where
// it means something, and depth from tint and hairlines: no gradients, no glows.
//
// Outputs are deliberately one step off the obvious value (#FFFFFE, not #FFFFFF).
// A style can pass through several components on its way down, so translating
// must be safe to repeat, and that needs outputs that can never be mistaken for
// the dark palette's own white and near-black inputs. The difference is invisible.
export const WHITE_PAGE = '#FFFFFE';
export const WHITE_CARD = '#F7F7F8';
export const WHITE_RAISED = '#EFEFF0';
export const WHITE_LINE = '#E8E8EA';
export const WHITE_INK = '#1A1A1C';
/** Goal dots on the calendar: amber is already subscriptions. */
export const WHITE_GOAL_DOT = '#6D28D9';
export const WHITE_PRESSED = '#2B2B2D';
export const WHITE_QUIET = '#4B4B4D';
export const WHITE_FAINT = '#6C6C6E';
/** Disabled marks: seen, not read. */
export const WHITE_DISABLED = '#B4B4B5';
/** Off state of a switch, and outlines of unchecked controls. */
export const WHITE_OFF = '#D9D9DB';
export const WHITE_OUTLINE = '#949495';
export const WHITE_ON_FILL = '#FFFFFD';
export const WHITE_GREEN = '#03694C';
export const WHITE_TEAL = '#0F766E';
export const WHITE_AMBER = '#9A4A07';
export const WHITE_RED = '#C62828';

// Black is soft black, not #000: white type on true black glares, and cards need
// room to sit above the page. Four quiet surface steps, one line, grey (not navy)
// text, and an emerald a shade deeper for big fills.
export const BLACK_PAGE = '#0A0A0B';
export const BLACK_CARD = '#161617';
export const BLACK_RAISED = '#1F1F21';
export const BLACK_STRONG = '#303032';
export const BLACK_LINE = '#2A2A2C';
export const BLACK_LINE_STRONG = '#3A3A3C';
export const BLACK_TRACK_OFF = '#3A3A3C';
export const BLACK_TEXT = '#EDEDEE';
export const BLACK_MUTED = '#8A8A8E';
export const BLACK_FAINT = '#808084';
export const BLACK_FILL_LIGHT = '#CFCFD2';
export const BLACK_FILL_GREEN = '#0EA472';
export const BLACK_SOFT_LAVENDER = '#B8B8BC';

/** Colours on a filled dark control that need flipping to stay readable. */
const INK_NEEDING_FLIP = new Set([WHITE_INK, WHITE_QUIET, WHITE_FAINT, WHITE_DISABLED]);

const results = new Map<string, string>();
// What each theme has already produced, so a second pass leaves it alone. Per
// theme: Black keeps #10B981 as it is, and White must still translate it.
const outputs: Record<'white' | 'black', Set<string>> = {
    white: new Set(
        [
            WHITE_PAGE, WHITE_CARD, WHITE_RAISED, WHITE_LINE, WHITE_INK, WHITE_QUIET, WHITE_FAINT,
            WHITE_ON_FILL, WHITE_GREEN, WHITE_TEAL, WHITE_AMBER, WHITE_RED,
            WHITE_DISABLED, WHITE_OFF, WHITE_OUTLINE, WHITE_PRESSED, WHITE_GOAL_DOT,
        ].map((c) => c.toLowerCase()),
    ),
    black: new Set(
        [
            BLACK_PAGE, BLACK_CARD, BLACK_RAISED, BLACK_STRONG, BLACK_LINE, BLACK_LINE_STRONG,
            BLACK_TEXT, BLACK_MUTED, BLACK_FAINT, BLACK_FILL_LIGHT, BLACK_FILL_GREEN,
        ].map((c) => c.toLowerCase()),
    ),
};

const NAMED: Record<string, Rgba> = {
    white: { r: 255, g: 255, b: 255, a: 1 },
    black: { r: 0, g: 0, b: 0, a: 1 },
};

export function parseColor(input: string): Rgba | null {
    const s = input.trim().toLowerCase();
    if (NAMED[s]) return NAMED[s];
    const hex = /^#([0-9a-f]{3,8})$/.exec(s);
    if (hex) {
        const h = hex[1];
        if (h.length === 3 || h.length === 4) {
            const [r, g, b, a = 'f'] = h.split('').map((c) => c + c);
            return {
                r: parseInt(r, 16), g: parseInt(g, 16), b: parseInt(b, 16),
                a: parseInt(a.length === 1 ? a + a : a, 16) / 255,
            };
        }
        if (h.length === 6 || h.length === 8) {
            return {
                r: parseInt(h.slice(0, 2), 16),
                g: parseInt(h.slice(2, 4), 16),
                b: parseInt(h.slice(4, 6), 16),
                a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1,
            };
        }
        return null;
    }
    const fn = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/.exec(s);
    if (fn) {
        const alpha = fn[4] === undefined
            ? 1
            : fn[4].endsWith('%') ? parseFloat(fn[4]) / 100 : parseFloat(fn[4]);
        return { r: +fn[1], g: +fn[2], b: +fn[3], a: alpha };
    }
    return null;
}

function toCss({ r, g, b, a }: Rgba): string {
    if (a >= 1) {
        const h = (v: number) => Math.round(v).toString(16).padStart(2, '0');
        return `#${h(r)}${h(g)}${h(b)}`.toUpperCase();
    }
    return `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${+a.toFixed(3)})`;
}

const withAlpha = (css: string, a: number): string => {
    if (a >= 1) return css;
    const c = parseColor(css);
    return c ? toCss({ ...c, a }) : css;
};

function luminance({ r, g, b }: Rgba): number {
    const f = (v: number) => {
        const x = v / 255;
        return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

/** Contrast of a colour against white. */
export function contrastOnWhite(c: Rgba): number {
    return 1.05 / (luminance(c) + 0.05);
}

const value = (c: Rgba) => Math.max(c.r, c.g, c.b) / 255;
// The dark palette's greys are navy-tinted, so "neutral" has to allow some blue.
const isNeutral = (c: Rgba) => Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) < 48;

function hue({ r, g, b }: Rgba): number {
    const max = Math.max(r, g, b);
    const d = max - Math.min(r, g, b);
    if (d === 0) return 0;
    let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
    return h < 0 ? h + 360 : h;
}

const isGreen = (c: Rgba) => { const h = hue(c); return h >= 135 && h < 165; };
const isTeal = (c: Rgba) => { const h = hue(c); return h >= 165 && h <= 190; };
const isAmber = (c: Rgba) => { const h = hue(c); return h >= 22 && h <= 52; };
const isRed = (c: Rgba) => { const h = hue(c); return h >= 345 || h <= 12; };

/** Darken towards black until it reaches `target` on white, keeping the hue. */
function readableOnWhite(c: Rgba, target = 4.6): Rgba {
    let k = 1;
    let out = c;
    while (contrastOnWhite(out) < target && k > 0) {
        k -= 0.01;
        out = { ...c, r: c.r * k, g: c.g * k, b: c.b * k };
    }
    return out;
}

/**
 * Text colours for hues with no fixed band. Pastels tuned for a dark page go a
 * muddy grey if only darkened, so they gain saturation on the way down, and aim
 * past 4.5:1 because they often sit on a grey card rather than the page.
 */
function richOnWhite(c: Rgba): Rgba {
    const max = Math.max(c.r, c.g, c.b);
    const min = Math.min(c.r, c.g, c.b);
    const push = (v: number) => (max === min ? v : min * 0.35 + (v - min) * (max / (max - min)) * 0.65 + (min - min * 0.35) * 0);
    return readableOnWhite({ ...c, r: push(c.r), g: push(c.g), b: push(c.b) }, 5.2);
}

function paleTint(c: Rgba): string {
    // Teal panels would go cyan beside every other mint card.
    if (isTeal(c)) return withAlpha('#E7F8F1', c.a);
    const mix = (v: number) => 255 - (255 - v) * 0.12;
    const k = 255 / Math.max(c.r, c.g, c.b, 1);
    return toCss({ r: mix(c.r * k), g: mix(c.g * k), b: mix(c.b * k), a: c.a });
}

const chroma = (c: Rgba) => Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b);

function whiteSurface(c: Rgba): string {
    // The tab dock floats over the page, so it is page-white with a shadow.
    if (c.r === 0x1a && c.g === 0x23 && c.b === 0x35 && c.a === 1) return WHITE_PAGE;
    if (isNeutral(c)) {
        const v = value(c);
        if (c.a < 1) {
            if (v > 0.5) {
                // A light veil on dark becomes a dark veil on white, keeping its
                // rank: a stronger veil stays stronger, just never heavy.
                const a = c.a <= 0.15 ? Math.min(c.a, 0.12) : Math.min(0.12 + (c.a - 0.15) * 0.5, 0.28);
                return toCss({ r: 0, g: 0, b: 0, a });
            }
            // Dark scrims dim the page behind a sheet. White needs far less
            // dimming than navy did, and a toast at .9+ is a panel, not a scrim.
            if (v <= 0.165 && c.a < 0.9) {
                if (c.a < 0.3) return toCss(c);
                return toCss({ r: 0, g: 0, b: 0, a: Math.min(c.a * 0.5, 0.4) });
            }
        }
        // Dark tiles with a hint of warmth or green were tinted panels, not cards.
        const h = hue(c);
        if (v <= 0.3 && chroma(c) >= 18 && (h < 195 || h > 245)) return paleTint(c);
        let solid: string;
        if (v <= 0.165) solid = WHITE_PAGE;
        else if (v <= 0.3) solid = WHITE_CARD;
        else if (v <= 0.55) solid = WHITE_RAISED;
        else if (v <= 0.85) solid = WHITE_LINE;
        else if (c.r - c.b >= 10) solid = WHITE_RAISED; // Cream paper, not a control.
        else solid = WHITE_INK; // A light fill on dark is a strong control.
        return withAlpha(solid, c.a);
    }
    // Tints keep their hue, kept gentle so coloured text on them stays readable.
    if (c.a < 0.5) return toCss({ ...c, a: Math.min(c.a, 0.12) });
    if (value(c) < 0.4) return paleTint(c); // A dark coloured panel becomes a pale one.
    // The brand fill: main buttons. Its darker press state stays one step lighter
    // so a press still shows.
    if (isGreen(c)) return withAlpha(value(c) < 0.7 ? WHITE_PRESSED : WHITE_INK, c.a);
    if (isAmber(c)) return withAlpha(WHITE_AMBER, c.a);
    if (isRed(c)) return withAlpha(WHITE_RED, c.a);
    return toCss({ ...readableOnWhite(c), a: c.a });
}

function whiteInk(c: Rgba): string {
    const v = value(c);
    if (isNeutral(c)) {
        let solid: string;
        if (v > 0.85) solid = WHITE_INK;
        else if (v > 0.55) solid = WHITE_QUIET;
        else if (v >= 0.34) solid = WHITE_FAINT;
        else if (v >= 0.3) solid = WHITE_DISABLED;
        // Dim grey was disabled text or a placeholder; if it turns out to sit on
        // a filled control, the fill flips it.
        else if (v >= 0.18) solid = WHITE_FAINT;
        else solid = WHITE_ON_FILL; // Near-black text only ever sat on a bright fill.
        return withAlpha(solid, c.a);
    }
    if (v < 0.3) return withAlpha(WHITE_ON_FILL, c.a);
    if (isGreen(c)) return withAlpha(WHITE_GREEN, c.a);
    if (isTeal(c)) return withAlpha(WHITE_TEAL, c.a);
    if (isAmber(c)) return withAlpha(WHITE_AMBER, c.a);
    if (isRed(c)) return withAlpha(WHITE_RED, c.a);
    return toCss({ ...richOnWhite(c), a: c.a });
}

function whiteLine(c: Rgba): string {
    if (isNeutral(c)) {
        if (c.a < 1) {
            // Hairlines stay faint; control outlines must stay findable.
            const a = c.a <= 0.14 ? Math.min(c.a, 0.1) : Math.min(0.1 + (c.a - 0.14) * 0.75, 0.22);
            return toCss({ r: 0, g: 0, b: 0, a });
        }
        return value(c) >= 0.45 && value(c) <= 0.8 ? WHITE_OUTLINE : WHITE_LINE;
    }
    if (c.a < 1) return toCss(c);
    if (isGreen(c)) return WHITE_GREEN; // Matches the green label it surrounds.
    return toCss(readableOnWhite(c, 3));
}

/** Bars and dots: green stays green here, black is for buttons. */
function whiteMark(c: Rgba): string {
    if (isNeutral(c)) return value(c) <= 0.35 ? withAlpha(WHITE_RAISED, c.a) : whiteSurface(c);
    if (c.a >= 0.5 && isGreen(c)) return withAlpha(WHITE_GREEN, c.a);
    if (c.a >= 0.5 && isTeal(c)) return withAlpha(WHITE_TEAL, c.a);
    return whiteSurface(c);
}

function whiteGraphic(c: Rgba): string {
    if (isNeutral(c)) {
        if (value(c) >= 0.35) return whiteInk(c);
        return value(c) <= 0.165 ? whiteSurface({ ...c, a: 1 }) : withAlpha(WHITE_RAISED, c.a);
    }
    // Shapes need 3:1, not text contrast, so charts stay lighter and distinct.
    return value(c) < 0.3 ? paleTint(c) : toCss(readableOnWhite(c, 3));
}

function translateWhite(role: ColorRole, c: Rgba): string {
    switch (role) {
        case 'surface': return whiteSurface(c);
        case 'ink': return whiteInk(c);
        case 'line': return whiteLine(c);
        case 'mark': return whiteMark(c);
        case 'graphic': return whiteGraphic(c);
        // Gradient stops fade by alpha, so the alpha must survive untouched, and
        // a coloured fade stays that colour rather than turning into a grey smudge.
        case 'gradient':
            if (!isNeutral(c) && c.a < 0.5) return toCss({ ...c, a: 0 }); // No glows on White.
            return withAlpha(whiteSurface({ ...c, a: 1 }), c.a);
        // A svg stop that fades through stopOpacity: same idea, colour as written.
        // A pale glow simply fades into the page; it must never turn into a dark smudge.
        case 'tint':
            if (isNeutral(c) && value(c) > 0.85) return toCss(c);
            return isNeutral(c) ? withAlpha(whiteSurface({ ...c, a: 1 }), c.a) : toCss(c);
        // A coloured glow belongs on a dark page; on white a shadow is grey.
        case 'shadow': return isNeutral(c) ? toCss(c) : '#010102';
    }
}

/** The same lightness with the navy taken out. */
function grey(c: Rgba): Rgba {
    const y = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
    return { r: y, g: y, b: y + 2, a: c.a };
}

const isBrandGreen = (c: Rgba) => c.r === 0x10 && c.g === 0xb9 && c.b === 0x81;
const isViolet = (c: Rgba) => { const h = hue(c); return h >= 250 && h <= 285; };
// Muted tiles (deep green, plum, rust) count as neutral by chroma but are meant to
// be coloured. Only the navy family goes grey on Black.
const isMutedTile = (c: Rgba) => {
    const chroma = Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b);
    const h = hue(c);
    return chroma >= 18 && value(c) < 0.45 && !(h >= 190 && h <= 245);
};

// Fills a value rule can't place: panel sits a hair under the card threshold.
const BLACK_SURFACES: Record<string, string> = { '#101b2a': BLACK_CARD, '#4cc38a': BLACK_FILL_GREEN };
// Pale lavender accents read as a stray tint on neutral black.
const BLACK_INKS = new Set(['#c4b5fd', '#a5b4fc', '#ddd3fe']);

function blackSurface(c: Rgba): string {
    const exact = BLACK_SURFACES[toCss({ ...c, a: 1 }).toLowerCase()];
    if (exact) return withAlpha(exact, c.a);
    if (!isNeutral(c)) {
        if (c.a < 0.5) {
            return isViolet(c) ? toCss({ r: 255, g: 255, b: 255, a: Math.min(c.a, 0.1) }) : toCss(c);
        }
        if (isBrandGreen(c)) return withAlpha(BLACK_FILL_GREEN, c.a);
        const h = hue(c);
        // A navy slab keeps its depth but loses the blue.
        if (value(c) < 0.5 && h >= 200 && h <= 245) return withAlpha(BLACK_STRONG, c.a);
        return toCss(c);
    }
    if (isMutedTile(c)) return toCss(c);
    const v = value(c);
    if (c.a < 0.7) {
        if (v > 0.5) return toCss({ r: 255, g: 255, b: 255, a: c.a });
        if (v > 0.25) return toCss({ r: 255, g: 255, b: 255, a: c.a * 0.6 });
        return toCss({ r: 0, g: 0, b: 0, a: c.a });
    }
    const pureGrey = Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) < 6;
    let solid: string;
    if (v <= 0.09) solid = BLACK_PAGE;
    else if (v <= 0.165) solid = pureGrey ? BLACK_CARD : BLACK_PAGE;
    else if (v <= 0.235) solid = BLACK_CARD;
    else if (v <= 0.345) solid = BLACK_RAISED;
    else if (v <= 0.55) solid = BLACK_STRONG;
    else if (v <= 0.85) return toCss(grey(c));
    else solid = BLACK_FILL_LIGHT;
    return withAlpha(solid, c.a);
}

function blackInk(c: Rgba): string {
    if (BLACK_INKS.has(toCss({ ...c, a: 1 }).toLowerCase())) return withAlpha(BLACK_SOFT_LAVENDER, c.a);
    if (!isNeutral(c)) return toCss(c);
    const v = value(c);
    if (v < 0.3) return toCss(c); // Dark labels on bright fills stay dark.
    if (v < 0.395) return withAlpha(BLACK_FAINT, c.a);
    if (v <= 0.55) return withAlpha(BLACK_MUTED, c.a);
    if (v >= 0.93) return withAlpha(BLACK_TEXT, c.a);
    return toCss(grey(c));
}

function blackLine(c: Rgba): string {
    if (!isNeutral(c)) {
        if (isViolet(c) && c.a < 1) return toCss({ r: 255, g: 255, b: 255, a: Math.min(c.a, 0.2) });
        if (isBrandGreen(c) && c.a >= 0.9) return toCss({ ...c, a: 0.5 });
        if (c.a > 0.25 && c.a < 0.6) return toCss({ ...c, a: c.a * 0.7 });
        return toCss(c);
    }
    const v = value(c);
    if (c.a < 1) return v > 0.25 ? toCss({ r: 255, g: 255, b: 255, a: Math.min(c.a, 0.14) }) : toCss(c);
    if (v <= 0.345) return BLACK_LINE;
    if (v <= 0.5) return BLACK_LINE_STRONG;
    return v >= 0.85 ? BLACK_FILL_LIGHT : toCss(grey(c));
}

function translateBlack(role: ColorRole, c: Rgba): string {
    switch (role) {
        case 'surface':
        case 'tint': return blackSurface(c);
        case 'ink':
        case 'mark': return blackInk(c);
        case 'line': return blackLine(c);
        // Dark svg paints are tracks; the rest draw like text.
        case 'graphic': return isNeutral(c) && value(c) < 0.35 ? blackSurface({ ...c, a: 1 }) : blackInk(c);
        // Gradient stops fade by alpha, so the alpha must survive untouched.
        case 'gradient': return withAlpha(blackSurface({ ...c, a: 1 }), c.a);
        // No coloured glows on black. Not #000000: that is a real input colour.
        case 'shadow': return isNeutral(c) ? toCss(c) : '#010102';
    }
}

/** Translate one colour. Unparseable values and `stash` pass through untouched. */
export function translateColor(theme: ThemeId, role: ColorRole, color: string): string {
    if (theme === 'stash') return color;
    const key = color.toLowerCase();
    if (outputs[theme].has(key)) return color;
    const memo = `${theme}|${role}|${key}`;
    const known = results.get(memo);
    if (known !== undefined) return known;
    const parsed = parseColor(color);
    if (!parsed) return color;
    const out = theme === 'white' ? translateWhite(role, parsed) : translateBlack(role, parsed);
    results.set(memo, out);
    // Only real changes count: '#000' coming back as '#000000' is not an output,
    // and treating it as one would stop black text being translated.
    if (out !== toCss(parsed)) outputs[theme].add(out.toLowerCase());
    return out;
}

/** A coloured (not grey) value, such as a glow's shadow. */
export function isTinted(color: unknown): boolean {
    if (typeof color !== 'string') return false;
    const c = parseColor(color);
    return !!c && !isNeutral(c);
}

/** True when a translated fill is dark enough that its text must be light. */
export function isDarkFill(color: unknown): boolean {
    if (typeof color !== 'string') return false;
    const c = parseColor(color);
    return !!c && c.a >= 0.9 && luminance(c) < 0.18;
}

/** Text on a disabled button: quiet, whatever it was. */
export function quietInk(color: string): string | null {
    return color === WHITE_INK || color === WHITE_ON_FILL ? WHITE_FAINT : null;
}

/** Text sitting on a dark fill: the colour to use in place of `color`, if any. */
export function flipInkOnFill(color: string): string | null {
    return INK_NEEDING_FLIP.has(color) ? WHITE_ON_FILL : null;
}
