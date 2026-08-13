export type StretchHorizonUnit = 'days' | 'weeks';

export function stretchHorizonDisplay(days: number, unit: StretchHorizonUnit): string {
    if (days === 0) return '';
    if (unit === 'weeks') return String(Math.max(1, Math.round(days / 7)));
    return String(days);
}

export function parseStretchHorizonInput(text: string, unit: StretchHorizonUnit): number | null {
    const cleaned = text.replace(/[^0-9]/g, '');
    if (cleaned === '') return 0;
    const n = parseInt(cleaned, 10);
    if (!Number.isFinite(n)) return null;
    if (unit === 'weeks') {
        if (n < 1 || n > 52) return null;
        return n * 7;
    }
    if (n < 1 || n > 365) return null;
    return n;
}

export function daysForStretchUnit(days: number, nextUnit: StretchHorizonUnit): number {
    if (nextUnit === 'weeks' && days > 0) {
        return Math.max(1, Math.round(days / 7)) * 7;
    }
    return days;
}

export function inferStretchHorizonUnit(days: number): StretchHorizonUnit {
    return days > 0 && days % 7 === 0 ? 'weeks' : 'days';
}
