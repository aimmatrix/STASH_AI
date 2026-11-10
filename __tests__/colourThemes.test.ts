/**
 * The colour theme rules (lib/theme). Stash must be a pure pass-through, repeat
 * passes must be safe because a style flows through several components, and text
 * has to stay readable on White.
 */
import { createElement } from 'react';
import { act, renderHook } from '@testing-library/react-native';
import { readFileSync } from 'fs';
import { join } from 'path';
import { getActiveTheme, keepColors, setActiveTheme, themeProps, themeStyle } from '../lib/theme/applyTheme';
import {
    BLACK_CARD, BLACK_FILL_GREEN, BLACK_PAGE, BLACK_RAISED, BLACK_TEXT,
    WHITE_CARD, WHITE_GREEN, WHITE_INK, WHITE_LINE, WHITE_ON_FILL, WHITE_PAGE, WHITE_QUIET, WHITE_RED,
    contrastOnWhite, parseColor, translateColor,
} from '../lib/theme/themeColors';

let mockNativeVersion: string | null = null;
jest.mock('expo-application', () => ({
    get nativeApplicationVersion() { return mockNativeVersion; },
}));

afterEach(() => setActiveTheme('stash'));

describe('translateColor', () => {
    it('leaves every colour alone on Stash', () => {
        for (const c of ['#111827', '#10B981', 'rgba(0,0,0,0.5)', 'transparent']) {
            expect(translateColor('stash', 'surface', c)).toBe(c);
        }
    });

    it('turns the dark surfaces white', () => {
        expect(translateColor('white', 'surface', '#111827')).toBe(WHITE_PAGE);
        expect(translateColor('white', 'surface', '#0B1220')).toBe(WHITE_PAGE);
        expect(translateColor('white', 'surface', '#1F2937')).toBe(WHITE_CARD);
    });

    it('treats one colour differently by what it is doing', () => {
        expect(translateColor('white', 'surface', '#10B981')).toBe(WHITE_INK);
        expect(translateColor('white', 'ink', '#10B981')).toBe(WHITE_GREEN);
        expect(translateColor('white', 'ink', '#F9FAFB')).toBe(WHITE_INK);
        expect(translateColor('white', 'ink', '#9CA3AF')).toBe(WHITE_QUIET);
        expect(translateColor('white', 'ink', '#EF4444')).toBe(WHITE_RED);
        expect(translateColor('white', 'line', '#374151')).toBe(WHITE_LINE);
    });

    it('keeps a dark scrim so sheets still dim the screen', () => {
        expect(translateColor('white', 'surface', 'rgba(0,0,0,0.6)')).toBe('rgba(0,0,0,0.3)');
        expect(translateColor('white', 'surface', 'rgba(2,5,10,0.72)')).toBe('rgba(0,0,0,0.36)');
    });

    it('keeps the alpha of a gradient fade', () => {
        const out = translateColor('white', 'gradient', 'rgba(17,24,39,0)');
        expect(parseColor(out)?.a).toBe(0);
        expect(parseColor(out)?.r).toBeGreaterThan(250);
    });

    it('is safe to apply twice', () => {
        for (const role of ['surface', 'ink', 'line', 'graphic', 'gradient'] as const) {
            for (const c of ['#111827', '#FFFFFF', '#10B981', '#38BDF8', '#064E3B', '#000000', 'rgba(255,255,255,0.08)']) {
                const once = translateColor('white', role, c);
                expect(translateColor('white', role, once)).toBe(once);
                const dark = translateColor('black', role, c);
                expect(translateColor('black', role, dark)).toBe(dark);
            }
        }
    });

    it('makes every picked colour readable as text on white', () => {
        for (const c of ['#38BDF8', '#60A5FA', '#818CF8', '#A78BFA', '#F472B6', '#2DD4BF', '#A3E635', '#10B981', '#FBBF24', '#EF4444']) {
            expect(contrastOnWhite(parseColor(translateColor('white', 'ink', c))!)).toBeGreaterThanOrEqual(4.5);
        }
    });

    it('keeps black labels readable after a shadow has been translated', () => {
        translateColor('white', 'shadow', '#10B981');
        translateColor('white', 'shadow', '#000');
        expect(translateColor('white', 'ink', '#000000')).toBe(WHITE_ON_FILL);
    });

    it('passes values it cannot read', () => {
        expect(translateColor('white', 'surface', 'transparent')).toBe('transparent');
    });

    it('softens Black: off-white text, no navy, a deeper green fill', () => {
        expect(translateColor('black', 'ink', '#10B981')).toBe('#10B981');
        expect(translateColor('black', 'surface', '#10B981')).toBe(BLACK_FILL_GREEN);
        expect(translateColor('black', 'ink', '#FFFFFF')).toBe(BLACK_TEXT);
        const quiet = parseColor(translateColor('black', 'ink', '#9CA3AF'))!;
        expect(Math.abs(quiet.b - quiet.r)).toBeLessThanOrEqual(2);
    });

    it('keeps the Black surface steps apart so tracks show on cards', () => {
        expect(translateColor('black', 'surface', '#111827')).toBe(BLACK_PAGE);
        expect(translateColor('black', 'surface', '#1F2937')).toBe(BLACK_CARD);
        expect(translateColor('black', 'surface', '#374151')).toBe(BLACK_RAISED);
        expect(translateColor('black', 'surface', '#101b2a')).toBe(BLACK_CARD);
    });

    it('keeps quiet Black text readable on a card', () => {
        const lum = (c: { r: number; g: number; b: number }) => {
            const f = (v: number) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
            return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
        };
        const card = lum(parseColor(BLACK_CARD)!);
        for (const c of ['#6B7280', '#666666', '#64748B', '#9CA3AF']) {
            const ink = lum(parseColor(translateColor('black', 'ink', c))!);
            expect((ink + 0.05) / (card + 0.05)).toBeGreaterThanOrEqual(4.5);
        }
    });

    it('removes coloured glows and keeps tinted tiles on Black', () => {
        expect(translateColor('black', 'shadow', '#10B981')).toBe('#010102');
        expect(translateColor('black', 'surface', '#1F3A2E')).toBe('#1F3A2E');
        expect(translateColor('black', 'surface', '#000000')).toBe(BLACK_PAGE);
    });
});

describe('themeStyle', () => {
    it('returns the same object when nothing changes', () => {
        const style = { padding: 4 };
        expect(themeStyle('white', style)).toBe(style);
    });

    it('caches by stylesheet object so memoised children stay stable', () => {
        const style = { backgroundColor: '#111827' };
        expect(themeStyle('white', style)).toBe(themeStyle('white', style));
    });

    it('walks arrays and pressed-state functions', () => {
        const out = themeStyle('white', [{ color: '#FFFFFF' }, false]) as object[];
        expect(out[0]).toEqual({ color: WHITE_INK });
        const fn = themeStyle('white', () => ({ backgroundColor: '#111827' })) as () => object;
        expect(fn()).toEqual({ backgroundColor: WHITE_PAGE });
    });

    it('leaves Reanimated styles and kept styles alone', () => {
        const animated = { backgroundColor: '#111827', viewDescriptors: {} };
        expect(themeStyle('white', animated)).toBe(animated);
        const swatch = keepColors({ backgroundColor: '#111827' });
        expect(themeStyle('white', swatch)).toBe(swatch);
    });
});

describe('themeProps', () => {
    it('translates colour props, gradients and every *Style prop', () => {
        const out = themeProps('white', {
            color: '#10B981',
            colors: ['#111827', 'rgba(17,24,39,0)'],
            contentContainerStyle: { backgroundColor: '#111827' },
            onPress: 'untouched',
        });
        expect(out.color).toBe(WHITE_GREEN);
        expect(out.colors[0]).toBe(WHITE_PAGE);
        expect(out.contentContainerStyle).toEqual({ backgroundColor: WHITE_PAGE });
        expect(out.onPress).toBe('untouched');
    });

    it('translates calendar themes and chart configs held in objects', () => {
        const out = themeProps('white', {
            theme: { calendarBackground: '#111827', textMonthFontSize: 18 },
            chartConfig: { backgroundGradientFrom: '#1F2937', color: () => '#10B981', decimalPlaces: 0 },
        });
        expect((out.theme as Record<string, unknown>).calendarBackground).toBe(WHITE_PAGE);
        const chart = out.chartConfig as { backgroundGradientFrom: string; color: () => string; decimalPlaces: number };
        expect(chart.backgroundGradientFrom).toBe(WHITE_CARD);
        expect(chart.color()).not.toBe('#10B981');
        expect(chart.decimalPlaces).toBe(0);
    });

    it('removes glows on White', () => {
        const glow = themeStyle('white', { shadowColor: '#10B981', shadowOpacity: 0.5, elevation: 8 }) as Record<string, unknown>;
        expect(glow.shadowOpacity).toBe(0);
        expect(glow.elevation).toBe(0);
        const blob = themeStyle('white', { position: 'absolute', borderRadius: 160, backgroundColor: 'rgba(16,185,129,0.22)' }) as Record<string, unknown>;
        expect(blob.backgroundColor).toBe('transparent');
        const stop = themeProps('white', { stopColor: '#10B981', stopOpacity: 0.35 });
        expect(stop.stopOpacity).toBe(0);
        const fade = themeProps('white', { colors: ['rgba(16,185,129,0.13)', 'rgba(16,185,129,0)'] });
        expect((fade.colors as string[]).every((c) => parseColor(c)?.a === 0)).toBe(true);
    });

    it('draws solid gradients flat on White', () => {
        const out = themeProps('white', { colors: ['#10B981', '#0EA472'] });
        expect((out.colors as string[])[0]).toBe((out.colors as string[])[1]);
    });

    it('keeps a soft grey shadow on White', () => {
        const soft = themeStyle('white', { shadowColor: '#000', shadowOpacity: 0.45 }) as Record<string, unknown>;
        expect(soft.shadowOpacity).toBe(0.08);
    });

    it('translates navigator options', () => {
        const out = themeProps('white', { screenOptions: { headerShown: false, contentStyle: { backgroundColor: '#111827' } } });
        expect(out.screenOptions).toEqual({ headerShown: false, contentStyle: { backgroundColor: WHITE_PAGE } });
    });

    it('keeps white text on a filled button readable', () => {
        // Built the way JSX builds it: the label first, then the button around it.
        const label = createElement('Text', themeProps('white', { style: { color: '#FFFFFF' } }));
        const button = themeProps('white', { style: { backgroundColor: '#10B981' }, children: label });
        expect((button.style as { backgroundColor: string }).backgroundColor).toBe(WHITE_INK);
        const child = button.children as unknown as { props: { style: { color: string } } }[];
        expect((Array.isArray(child) ? child[0] : (child as never as { props: { style: { color: string } } })).props.style.color).toBe(WHITE_ON_FILL);
    });

    it('keeps a nested status bar and blur readable on White', () => {
        expect(themeProps('white', { style: 'light' }).style).toBe('dark');
        expect(themeProps('black', { style: 'light' }).style).toBe('light');
        expect(themeProps('white', { tint: 'dark' }).tint).toBe('light');
    });

    it('themes slider colours', () => {
        const out = themeProps('white', { thumbTintColor: '#F9FAFB', maximumTrackTintColor: '#374151' });
        expect(out.thumbTintColor).toBe(WHITE_INK);
        expect(out.maximumTrackTintColor).toBe(WHITE_LINE);
    });

    it('leaves a plain options list as a list', () => {
        const options = ['a', 'b'];
        expect(themeProps('white', { options }).options).toBe(options);
    });
});

describe('wiring', () => {
    it('has no active theme by default, so Stash takes the untouched path', () => {
        expect(getActiveTheme()).toBeNull();
    });

    it('routes the JSX runtime through lib/theme in Metro', () => {
        const metro = readFileSync(join(__dirname, '../metro.config.js'), 'utf8');
        expect(metro).toContain("'react-native-css-interop/jsx-runtime': path.join(__dirname, 'lib/theme/jsxRuntime.js')");
        expect(metro).toContain("'react-native-css-interop/jsx-dev-runtime': path.join(__dirname, 'lib/theme/jsxDevRuntime.js')");
        // Metro caches resolutions per folder, so an opt-out by file path would
        // silently un-theme a whole folder. Opt-outs must use the pragma.
        expect(metro).not.toMatch(/originModulePath\.includes\('\/components/);
    });
});

describe('loading the stored theme', () => {
    it('does not hold first paint when the read stalls', async () => {
        const AsyncStorage = require('@react-native-async-storage/async-storage');
        const { __resetAppTheme, loadAppTheme } = require('../lib/theme/appTheme');
        __resetAppTheme();
        const read = jest.spyOn(AsyncStorage, 'getItem').mockReturnValue(new Promise(() => {}));
        jest.useFakeTimers();
        const loaded = loadAppTheme();
        jest.advanceTimersByTime(1000);
        jest.useRealTimers();
        await expect(loaded).resolves.toBe('stash');
        read.mockRestore();
        __resetAppTheme();
    });

    const stalledRead = () => {
        const AsyncStorage = require('@react-native-async-storage/async-storage');
        const theme = require('../lib/theme/appTheme');
        theme.__resetAppTheme();
        let land: (v: string | null) => void = () => {};
        const read = jest.spyOn(AsyncStorage, 'getItem').mockReturnValue(new Promise((resolve) => { land = resolve; }));
        return { theme, land: (v: string | null) => land(v), read };
    };
    const flush = () => new Promise((resolve) => setImmediate(resolve));

    it('applies a stored theme that arrives after first paint, like a theme change', async () => {
        const { theme, land, read } = stalledRead();
        jest.useFakeTimers();
        const loaded = theme.loadAppTheme();
        jest.advanceTimersByTime(1000);
        jest.useRealTimers();
        await expect(loaded).resolves.toBe('stash');
        // Subscribed the way the root layout is, after first paint went ahead on Stash.
        const hook = renderHook(() => theme.useAppTheme());
        expect(hook.result.current).toBe('stash');
        await act(async () => {
            land('black');
            await flush();
        });
        expect(theme.getAppTheme()).toBe('black');
        expect(getActiveTheme()).toBe('black');
        expect(hook.result.current).toBe('black');
        read.mockRestore();
        theme.__resetAppTheme();
    });

    // Fake clock for the whole run (Date.now included), but setImmediate stays real so flush() works.
    const landAfter = async (totalMs: number, stored: string) => {
        const { theme, land, read } = stalledRead();
        jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] });
        const loaded = theme.loadAppTheme();
        jest.advanceTimersByTime(1000);
        await expect(loaded).resolves.toBe('stash');
        jest.advanceTimersByTime(totalMs - 1000);
        const hook = renderHook(() => theme.useAppTheme());
        await act(async () => {
            land(stored);
            await flush();
        });
        jest.useRealTimers();
        const applied = theme.getAppTheme();
        const hookValue = hook.result.current;
        read.mockRestore();
        theme.__resetAppTheme();
        return { applied, hookValue };
    };

    it('still applies a stored theme that lands within 3 s of the start', async () => {
        const out = await landAfter(2900, 'black');
        expect(out.applied).toBe('black');
        expect(out.hookValue).toBe('black');
    });

    it('leaves the session on the default when the stored theme lands after 3 s', async () => {
        const out = await landAfter(3500, 'black');
        // A remount that late would wipe a half-typed login email or chat draft;
        // the next launch picks the stored theme up instead.
        expect(out.applied).toBe('stash');
        expect(out.hookValue).toBe('stash');
    });

    it('lets a theme picked in the meantime win over a late stored one', async () => {
        const { theme, land, read } = stalledRead();
        jest.useFakeTimers();
        const loaded = theme.loadAppTheme();
        jest.advanceTimersByTime(1000);
        jest.useRealTimers();
        await loaded;
        await theme.setAppTheme('white');
        land('black');
        await flush();
        expect(theme.getAppTheme()).toBe('white');
        read.mockRestore();
        theme.__resetAppTheme();
    });
});

describe('store build only', () => {
    const setup = (version: string | null) => {
        const dev = (global as { __DEV__?: boolean }).__DEV__;
        (global as { __DEV__?: boolean }).__DEV__ = false;
        mockNativeVersion = version;
        const AsyncStorage = require('@react-native-async-storage/async-storage');
        const read = jest.spyOn(AsyncStorage, 'getItem').mockResolvedValue('white');
        const theme = require('../lib/theme/appTheme');
        theme.__resetAppTheme();
        return {
            theme,
            read,
            done: () => {
                read.mockRestore();
                (global as { __DEV__?: boolean }).__DEV__ = dev;
            },
        };
    };

    it.each(['2.3.5', '2.3.4', 'beta', null])('keeps binary %s on Stash, whatever is stored', async (version) => {
        const { theme, read, done } = setup(version);
        expect(theme.themesAvailable()).toBe(false);
        await expect(theme.loadAppTheme()).resolves.toBe('stash');
        expect(read).not.toHaveBeenCalled();
        done();
    });

    it('opens themes on the next store version', async () => {
        const { theme, done } = setup('2.3.10');
        expect(theme.themesAvailable()).toBe(true);
        await expect(theme.loadAppTheme()).resolves.toBe('white');
        done();
    });
});
