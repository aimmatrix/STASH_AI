/**
 * lib/plan/firstUseCard.ts
 *
 * Whether Home draws the vNext first-use card, and what that means for the floating
 * "Add expense" button. Pure, so the one rule is written (and tested) once and Home
 * reads the same answer for both places.
 *
 * The card sits directly under the daily number (Home passes it to PlanHomeRow, which
 * draws it between the number's qualifier and "Improve your plan"), so on a small phone
 * its title and button are on screen on arrival.
 *
 * The floating button and the card share the bottom right of the screen, and the button
 * used to sit on top of the card's own buttons and links (and, in the done state, on the
 * "How did you hear about Stash?" chips; on an iPhone SE, on the morning card's buttons).
 * So the card carries its own way to add spending in EVERY mode, and the button is not
 * drawn while the card is:
 *   scan, checking      "Scan bank screenshot" (filled) and the quiet "Enter an expense instead";
 *   manual_offline,
 *   manual_no_scans     the outlined "Enter an expense";
 *   morning, done       the quiet last-row link "Add an expense".
 * All of them open the same expense form (Home's `onManual`). The map below is the
 * single list of modes, typed over FirstUseMode so a new mode cannot be added without
 * deciding this; __tests__/homeFirstUseFab.test.tsx renders the card in each mode and
 * fails if a mode in the map has no button or link, or if the button and the card can
 * be on screen together. Once the card is gone (answered, hidden, or past day 7) the
 * button is back. Home's scroll padding (86pt button + air) stays for that case.
 */

import type { FirstUseMode, FirstUseView } from '../../hooks/useFirstUse';

/**
 * Every mode the card can draw, and whether the card in that mode has its own button or link for adding an expense.
 * Typed as a Record over FirstUseMode: adding a mode is a compile error until it is listed here, and the drift test
 * (__tests__/homeFirstUseFab.test.tsx) checks each `true` against what FirstMoneyActionCard really draws.
 */
const CARD_EXPENSE_ENTRY: Readonly<Record<FirstUseMode, boolean>> = {
    scan: true,
    checking: true,
    manual_offline: true,
    manual_no_scans: true,
    morning: true,
    done: true,
};

/** Every mode the first-use card can render. */
export const FIRST_USE_CARD_MODES: readonly FirstUseMode[] = Object.keys(CARD_EXPENSE_ENTRY) as FirstUseMode[];

/** Card modes that carry their own way to add an expense (Home hides the floating button there): all of them. */
export const FIRST_USE_MODES_WITH_EXPENSE_ENTRY: readonly FirstUseMode[] = FIRST_USE_CARD_MODES.filter((mode) => CARD_EXPENSE_ENTRY[mode]);

/** The card in `mode` has its own button or link for adding an expense. */
export function firstUseCardOffersExpenseEntry(mode: FirstUseMode): boolean {
    return CARD_EXPENSE_ENTRY[mode] === true;
}

export interface FirstUseCardInput {
    /** Dashboard edit mode: no automatic cards are drawn. */
    editMode: boolean;
    /** The dashboard has nothing to show but its unavailable state. */
    unavailableOnly: boolean;
    /** useFirstUse().eligible: only `true` draws the card ('unknown' holds it back). */
    firstUseEligible: boolean | 'unknown';
    /** Focused Home: the card only draws while it wins the one next-step slot. */
    focusedHome: boolean;
    /** The next-step slot's winner on focused Home (null when none). */
    slotWinner: string | null;
}

/**
 * The done card only asks (owner, 25 Oct): the "logged" toast and the ring already say the expense counted, so
 * a card with no question left is space wasted. It stays eligible while it has something to say: where they heard
 * about Stash (not answered yet), a reminder question, the confirmation of an answer given on this visit, or the
 * one sentence a scan needs when its rows were already in the balance. Otherwise it is not drawn at all.
 * `sourcePending` is 'unknown' until the device record is read, so the card never flashes up and away.
 */
export function doneCardEligibility(
    eligible: boolean | 'unknown',
    view: Pick<FirstUseView, 'mode' | 'reminderAsk' | 'reminderAnswered' | 'action'>,
    sourcePending: boolean | 'unknown',
): boolean | 'unknown' {
    if (view.mode !== 'done' || eligible === false) return eligible;
    const historyNote = view.action?.kind === 'scan' && view.action.alreadyCounted > 0;
    if (view.reminderAnswered !== null || view.reminderAsk === 'ask' || view.reminderAsk === 'settings' || historyNote) return eligible;
    if (sourcePending === 'unknown') return 'unknown';
    return sourcePending ? eligible : false;
}

/** true when Home draws the first-use card in the scroll view. */
export function firstUseCardRenders({ editMode, unavailableOnly, firstUseEligible, focusedHome, slotWinner }: FirstUseCardInput): boolean {
    return !editMode && !unavailableOnly && firstUseEligible === true && (!focusedHome || slotWinner === 'first_money_action');
}

/**
 * The floating Add expense button: never in edit mode (Home draws its own edit chrome), and not while the first-use
 * card is on screen (every mode of the card has its own expense entry). `firstUseCardMode` is the card's mode while
 * the card is on screen, null when it is not (Home passes `firstUseCardShown ? firstUse.mode : null`). A mode that
 * (in future) declared no entry would keep the button, so a person is never left without a way to add spending.
 */
export function floatingAddExpenseRenders({ editMode, firstUseCardMode, scanFirstShown = false }: {
    editMode: boolean;
    firstUseCardMode: FirstUseMode | null;
    /** Home's scan-first card (components/plan/ScanFirstCard) is on screen: it carries "Add one manually", so the button yields to its filled scan button. */
    scanFirstShown?: boolean;
}): boolean {
    return !editMode && !scanFirstShown && !(firstUseCardMode !== null && firstUseCardOffersExpenseEntry(firstUseCardMode));
}
