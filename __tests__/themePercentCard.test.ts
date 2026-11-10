// A card sized in percent (the half-width Home tiles) is a surface, not a progress fill:
// on White it must get the same colour as the full-width cards beside it.
import { themeStyle } from '../lib/theme/applyTheme';

const bg = (style: Record<string, unknown>) => (themeStyle('white', style) as { backgroundColor: string }).backgroundColor;

describe('White theme: percent-sized fills', () => {
    const card = '#1F2937';

    it('colours a padded half-width card like any other card', () => {
        expect(bg({ backgroundColor: card, width: '47%', padding: 20, minHeight: 150 })).toBe(bg({ backgroundColor: card, padding: 20 }));
    });

    it('still treats a bare percent fill as a progress bar', () => {
        expect(bg({ backgroundColor: card, width: '60%', height: '100%' })).not.toBe(bg({ backgroundColor: card, padding: 20 }));
    });
});
