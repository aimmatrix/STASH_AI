// lib/subscriptionAuditParse.ts
//
// Sanitises the optional cheaper-alternative payload on a subscription audit
// item. The model is allowed to suggest substitutes, but a hallucinated name
// or a 2,000-character "why" must never reach the carousel.

export interface SubscriptionAlternative {
    name: string;
    typicalMonthly: number | null;
    saving: number | null;
    why: string;
}

const NAME_MAX = 80;
const WHY_MAX = 160;
const NEXT_STEP_MAX = 180;
const MAX_ALTERNATIVES = 3;

export function sanitizeSubscriptionAlternative(raw: unknown): SubscriptionAlternative | null {
    if (!raw || typeof raw !== 'object') return null;
    const o = raw as Record<string, unknown>;
    const name = typeof o.name === 'string' ? o.name.trim() : '';
    if (!name || name.length > NAME_MAX) return null;
    const typicalMonthly = Number(o.typicalMonthly);
    const saving = Number(o.saving);
    const why = typeof o.why === 'string' ? o.why.trim().slice(0, WHY_MAX) : '';
    return {
        name,
        typicalMonthly: Number.isFinite(typicalMonthly) && typicalMonthly >= 0 ? typicalMonthly : null,
        saving: Number.isFinite(saving) ? saving : null,
        why,
    };
}

export function sanitizeSubscriptionAlternatives(raw: unknown, max = MAX_ALTERNATIVES): SubscriptionAlternative[] {
    if (!Array.isArray(raw)) return [];
    const out: SubscriptionAlternative[] = [];
    for (const item of raw) {
        const next = sanitizeSubscriptionAlternative(item);
        if (next) out.push(next);
        if (out.length >= max) break;
    }
    return out;
}

export function sanitizeNextStep(raw: unknown): string {
    if (typeof raw !== 'string') return '';
    return raw.trim().slice(0, NEXT_STEP_MAX);
}
