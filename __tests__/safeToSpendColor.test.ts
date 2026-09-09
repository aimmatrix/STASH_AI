import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    __resetSafeToSpendColorCache,
    DEFAULT_SAFE_TO_SPEND_COLOR,
    darkenHex,
    getSafeToSpendColorSync,
    isSafeToSpendSwatch,
    loadSafeToSpendColor,
    onSafeToSpendColorChange,
    SAFE_TO_SPEND_COLOR_SWATCHES,
    safeToSpendTone,
    setSafeToSpendColor,
} from '../lib/safeToSpendColor';

describe('safeToSpendColor', () => {
    beforeEach(async () => {
        __resetSafeToSpendColorCache();
        await AsyncStorage.clear();
    });

    it('offers no amber/orange/red swatch — those are the warning tones', () => {
        for (const s of SAFE_TO_SPEND_COLOR_SWATCHES) {
            const n = parseInt(s.hex.slice(1), 16);
            const r = (n >> 16) & 0xff;
            const g = (n >> 8) & 0xff;
            const b = n & 0xff;
            // Warning tones are red-dominant with a weak blue channel.
            expect(r > g && r > b && b < 0x80).toBe(false);
        }
        expect(SAFE_TO_SPEND_COLOR_SWATCHES.some((s) => s.hex === DEFAULT_SAFE_TO_SPEND_COLOR)).toBe(false);
    });

    it('darkenHex scales every channel and keeps the #RRGGBB shape', () => {
        expect(darkenHex('#FFFFFF', 0.5)).toBe('#808080');
        expect(darkenHex('#10B981', 1)).toBe('#10B981');
        expect(darkenHex('#10B981', 0)).toBe('#000000');
        expect(darkenHex('#000010', 0.5)).toBe('#000008');
        expect(darkenHex('not-a-colour', 0.5)).toBe('not-a-colour');
    });

    it('safeToSpendTone uses the swatch for text and the bright gradient end', () => {
        const tone = safeToSpendTone('#38BDF8');
        expect(tone.to).toBe('#38BDF8');
        expect(tone.text).toBe('#38BDF8');
        expect(tone.from).toBe(darkenHex('#38BDF8', 0.6));
        expect(tone.from).not.toBe(tone.to);
    });

    it('defaults to null and round-trips a swatch through storage', async () => {
        expect(await loadSafeToSpendColor()).toBeNull();
        await setSafeToSpendColor('#A78BFA');
        expect(getSafeToSpendColorSync()).toBe('#A78BFA');
        expect(await AsyncStorage.getItem('safe_to_spend_color')).toBe('#A78BFA');

        __resetSafeToSpendColorCache();
        expect(await loadSafeToSpendColor()).toBe('#A78BFA');

        await setSafeToSpendColor(null);
        expect(getSafeToSpendColorSync()).toBeNull();
        expect(await AsyncStorage.getItem('safe_to_spend_color')).toBeNull();
    });

    it('rejects a value that is not an offered swatch (corrupt storage / bad caller)', async () => {
        await AsyncStorage.setItem('safe_to_spend_color', '#EF4444');
        expect(await loadSafeToSpendColor()).toBeNull();

        await setSafeToSpendColor('#EF4444');
        expect(getSafeToSpendColorSync()).toBeNull();
        expect(isSafeToSpendSwatch('#EF4444')).toBe(false);
        expect(isSafeToSpendSwatch('#38BDF8')).toBe(true);
        expect(isSafeToSpendSwatch(undefined)).toBe(false);
    });

    it('notifies listeners synchronously on change and stops after unsubscribe', async () => {
        const seen: (string | null)[] = [];
        const off = onSafeToSpendColorChange((v) => seen.push(v));
        const p = setSafeToSpendColor('#2DD4BF');
        expect(seen).toEqual(['#2DD4BF']);
        await p;
        off();
        await setSafeToSpendColor(null);
        expect(seen).toEqual(['#2DD4BF']);
    });
});
