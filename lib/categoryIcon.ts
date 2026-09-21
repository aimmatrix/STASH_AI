// lib/categoryIcon.ts
//
// Category → line icon, for surfaces that draw a category rather than list it.
//
// The app has two ways of marking a category: the emoji in constants/Categories
// (lib/transactionEmoji) for dense rows and anything the user can edit, and this
// one-colour line icon for designed surfaces where a row of emoji reads as
// clip-art. Both cover the same canonical list, so a category never shows a
// mark on one screen and a blank on another.

import {
    ArrowLeftRight,
    Banknote,
    Clapperboard,
    CreditCard,
    HeartPulse,
    House,
    Lightbulb,
    Package,
    PiggyBank,
    Receipt,
    Repeat,
    ShoppingBag,
    Target,
    TrainFront,
    Utensils,
    type LucideIcon,
} from 'lucide-react-native';

import { canonicalizeTransactionCategory } from './budgetCategories';

/** The ten canonical spend categories (constants/Categories.ts). */
const CATEGORY_ICONS: Record<string, LucideIcon> = {
    Food: Utensils,
    Transport: TrainFront,
    Housing: House,
    Bills: Lightbulb,
    Shopping: ShoppingBag,
    Entertainment: Clapperboard,
    Health: HeartPulse,
    Subscriptions: Repeat,
    Savings: PiggyBank,
    Other: Package,
};

/**
 * Categories the app writes itself, which never appear in the budget list but
 * do appear in a transaction log. Mirrors SYSTEM_EMOJIS in transactionEmoji.ts.
 */
const SYSTEM_ICONS: Record<string, LucideIcon> = {
    'Manual Stash': PiggyBank,
    Goal: Target,
    Income: Banknote,
    Transfer: ArrowLeftRight,
    TRANSFER: ArrowLeftRight,
    'Split bill': Receipt,
    'Split Bill': Receipt,
    'Debt Payment': CreditCard,
};

/**
 * The icon for a category name, canonicalised first so a freeform label from an
 * import ("Groceries", "eating out") lands on the same icon as the canonical
 * category it belongs to. Falls back to the Other icon, never to nothing: a
 * missing icon leaves a hole in a row of them.
 */
export function iconForCategory(category: string | null | undefined): LucideIcon {
    if (!category) return Package;
    const system = SYSTEM_ICONS[category];
    if (system) return system;
    return CATEGORY_ICONS[canonicalizeTransactionCategory(category)] ?? Package;
}

export default iconForCategory;
