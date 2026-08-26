// Student-oriented goal presets for the create-goal template picker.
// Amounts are GBP anchors; applyTemplate converts to the viewer's currency via the
// cached FX rate (peekExchangeRate) and rounds to a friendly figure. Everything a
// template pre-fills stays fully editable in the existing form.

import { peekExchangeRate } from './exchangeRates';

export type GoalTemplateCategory = 'fashion' | 'tech' | 'going_out' | 'education' | 'lifestyle';

export interface GoalTemplate {
    id: string;
    category: GoalTemplateCategory;
    emoji: string;
    /** English source string — pass through translateUiString at render time. */
    name: string;
    /** GBP anchor amount; converted to the viewer's currency on apply. */
    suggestedAmountGbp: number;
    /** Deadline offset from today. */
    suggestedWeeks: number;
}

export const GOAL_TEMPLATE_CATEGORIES: { key: GoalTemplateCategory; label: string }[] = [
    { key: 'fashion', label: 'Fashion' },
    { key: 'tech', label: 'Tech' },
    { key: 'going_out', label: 'Going out' },
    { key: 'education', label: 'Education' },
    { key: 'lifestyle', label: 'Lifestyle' },
];

export const GOAL_TEMPLATES: GoalTemplate[] = [
    // Fashion
    { id: 'trainers', category: 'fashion', emoji: '👟', name: 'Trainers', suggestedAmountGbp: 120, suggestedWeeks: 6 },
    { id: 'new_fit', category: 'fashion', emoji: '👗', name: 'New Fit', suggestedAmountGbp: 80, suggestedWeeks: 4 },
    { id: 'bag', category: 'fashion', emoji: '👜', name: 'Bag', suggestedAmountGbp: 65, suggestedWeeks: 3 },
    { id: 'coat', category: 'fashion', emoji: '🧥', name: 'Coat', suggestedAmountGbp: 110, suggestedWeeks: 5 },
    { id: 'watch', category: 'fashion', emoji: '⌚', name: 'Watch', suggestedAmountGbp: 200, suggestedWeeks: 8 },
    // Tech
    { id: 'new_phone', category: 'tech', emoji: '📱', name: 'New Phone', suggestedAmountGbp: 800, suggestedWeeks: 16 },
    { id: 'headphones', category: 'tech', emoji: '🎧', name: 'Headphones', suggestedAmountGbp: 250, suggestedWeeks: 10 },
    { id: 'laptop', category: 'tech', emoji: '💻', name: 'Laptop', suggestedAmountGbp: 900, suggestedWeeks: 18 },
    { id: 'gaming_setup', category: 'tech', emoji: '🎮', name: 'Gaming Setup', suggestedAmountGbp: 350, suggestedWeeks: 12 },
    // Going out
    { id: 'concert', category: 'going_out', emoji: '🎫', name: 'Concert', suggestedAmountGbp: 80, suggestedWeeks: 4 },
    { id: 'festival', category: 'going_out', emoji: '🎪', name: 'Festival', suggestedAmountGbp: 200, suggestedWeeks: 8 },
    { id: 'holiday', category: 'going_out', emoji: '✈️', name: 'Holiday', suggestedAmountGbp: 500, suggestedWeeks: 12 },
    { id: 'night_out', category: 'going_out', emoji: '🍾', name: 'Night Out', suggestedAmountGbp: 60, suggestedWeeks: 2 },
    // Education
    { id: 'textbooks', category: 'education', emoji: '📚', name: 'Textbooks', suggestedAmountGbp: 60, suggestedWeeks: 4 },
    { id: 'driving_lessons', category: 'education', emoji: '🚗', name: 'Driving Lessons', suggestedAmountGbp: 400, suggestedWeeks: 12 },
    { id: 'course', category: 'education', emoji: '🎓', name: 'Course', suggestedAmountGbp: 100, suggestedWeeks: 4 },
    // Lifestyle
    { id: 'gym', category: 'lifestyle', emoji: '💪', name: 'Gym', suggestedAmountGbp: 40, suggestedWeeks: 2 },
    { id: 'birthday_gift', category: 'lifestyle', emoji: '🎁', name: 'Birthday Gift', suggestedAmountGbp: 50, suggestedWeeks: 3 },
    { id: 'skincare', category: 'lifestyle', emoji: '🌸', name: 'Skincare', suggestedAmountGbp: 60, suggestedWeeks: 4 },
];

export interface AppliedTemplate {
    emoji: string;
    name: string;
    /** In the viewer's currency, rounded to a friendly figure. */
    targetAmount: number;
    /** YYYY-MM-DD, suggestedWeeks from today in local time. */
    targetDate: string;
}

/** Round a converted amount to a figure a human would type (2 significant digits, min 1). */
export function roundToFriendlyAmount(value: number): number {
    if (!Number.isFinite(value) || value <= 0) return 0;
    if (value < 10) return Math.max(1, Math.round(value));
    const magnitude = Math.pow(10, Math.floor(Math.log10(value)) - 1);
    return Math.round(value / magnitude) * magnitude;
}

export function applyTemplate(
    template: GoalTemplate,
    currencyCode: string,
    today: Date = new Date(),
): AppliedTemplate {
    const code = (currencyCode || 'GBP').toUpperCase();
    let amount = template.suggestedAmountGbp;
    if (code !== 'GBP') {
        const rate = peekExchangeRate('GBP', code);
        // No cached rate → keep the GBP figure; the field stays editable.
        if (rate != null && rate > 0) amount = roundToFriendlyAmount(template.suggestedAmountGbp * rate);
    }
    const target = new Date(today.getFullYear(), today.getMonth(), today.getDate() + template.suggestedWeeks * 7);
    const yyyy = target.getFullYear();
    const mm = String(target.getMonth() + 1).padStart(2, '0');
    const dd = String(target.getDate()).padStart(2, '0');
    return {
        emoji: template.emoji,
        name: template.name,
        targetAmount: amount,
        targetDate: `${yyyy}-${mm}-${dd}`,
    };
}

export function templatesForCategory(category: GoalTemplateCategory): GoalTemplate[] {
    return GOAL_TEMPLATES.filter((t) => t.category === category);
}
