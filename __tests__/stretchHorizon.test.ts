import {
    daysForStretchUnit,
    inferStretchHorizonUnit,
    parseStretchHorizonInput,
    stretchHorizonDisplay,
} from '../lib/stretchHorizon';

describe('stretchHorizon', () => {
    it('shows an empty field when the stored value is 0', () => {
        expect(stretchHorizonDisplay(0, 'days')).toBe('');
        expect(stretchHorizonDisplay(0, 'weeks')).toBe('');
    });

    it('shows days as-is and weeks as a rounded week count', () => {
        expect(stretchHorizonDisplay(30, 'days')).toBe('30');
        expect(stretchHorizonDisplay(30, 'weeks')).toBe('4');
        expect(stretchHorizonDisplay(28, 'weeks')).toBe('4');
        expect(stretchHorizonDisplay(7, 'weeks')).toBe('1');
    });

    it('parses day and week input into stored days', () => {
        expect(parseStretchHorizonInput('', 'days')).toBe(0);
        expect(parseStretchHorizonInput('30', 'days')).toBe(30);
        expect(parseStretchHorizonInput('4', 'weeks')).toBe(28);
        expect(parseStretchHorizonInput('53', 'weeks')).toBeNull();
        expect(parseStretchHorizonInput('366', 'days')).toBeNull();
    });

    it('snaps to whole weeks when switching unit without changing days back', () => {
        expect(daysForStretchUnit(30, 'weeks')).toBe(28);
        expect(daysForStretchUnit(28, 'days')).toBe(28);
        expect(daysForStretchUnit(0, 'weeks')).toBe(0);
    });

    it('infers weeks when the stored horizon is an exact week multiple', () => {
        expect(inferStretchHorizonUnit(30)).toBe('days');
        expect(inferStretchHorizonUnit(28)).toBe('weeks');
        expect(inferStretchHorizonUnit(0)).toBe('days');
    });
});
