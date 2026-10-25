/**
 * lib/plan/firstUseCard.ts
 *
 * Whether Home draws the vNext first-use card, and what that means for the floating
 * "Add expense" button. Pure, so the one rule is written (and tested) once and Home
 * reads the same answer for both places.
 *
 * The card offers both ways to add spending itself (Scan bank screenshot, and
 * "Enter an expense instead"), in every mode: the task, the offline and no-scans
 * variants, the done state with its reminder question, and the morning reminder.
 * The floating button sits at the bottom right of the screen, exactly where the
 * card's buttons and links land on a new account's Home, so while the card is on
 * screen the button is not drawn at all (it came back as soon as the card is gone).
 */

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

/** true when Home draws the first-use card in the scroll view. */
export function firstUseCardRenders({ editMode, unavailableOnly, firstUseEligible, focusedHome, slotWinner }: FirstUseCardInput): boolean {
    return !editMode && !unavailableOnly && firstUseEligible === true && (!focusedHome || slotWinner === 'first_money_action');
}

/** The floating Add expense button: never in edit mode (Home draws its own edit chrome), never over the first-use card. */
export function floatingAddExpenseRenders({ editMode, firstUseCardShown }: { editMode: boolean; firstUseCardShown: boolean }): boolean {
    return !editMode && !firstUseCardShown;
}
