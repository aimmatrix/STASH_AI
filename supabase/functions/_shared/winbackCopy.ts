// Copy + link signing for the monthly dormant win-back. Deno-free so Jest
// imports it directly (same reason emailTemplates.ts is).
//
// Tone note: this email asks a favour from someone who already voted with their
// feet. It does not sell, does not list features, and does not pretend they
// were busy. One question, one honest reason to answer it.

export type WinbackSend = 1 | 2 | 3;

export type WinbackCopy = {
    subject: string;
    heading: string;
    paragraphs: string[];
    cta: string;
};

function greeting(name?: string | null): string {
    const trimmed = (name ?? '').trim();
    return trimmed.length > 0 ? `Hi ${trimmed},` : 'Hi there,';
}

/**
 * Three escalating asks. Each is shorter than the last — someone who ignored
 * two emails is not going to read a longer third one, and the honest move on
 * the final send is to say it is the final send.
 */
export function getWinbackCopy(send: WinbackSend, name?: string | null): WinbackCopy {
    const hi = greeting(name);

    switch (send) {
        case 1:
            return {
                subject: 'What made you stop using Stash?',
                heading: 'We miss you.',
                paragraphs: [
                    `${hi} you have not opened Stash in a while, and we would rather know why than guess.`,
                    'It is one question and there is no wrong answer. Tell us what did not work — too complicated, did not trust it, did not need it, something broke — and we will read every word.',
                    'For your trouble: answer and we will switch Stash Pro back on for a month, free. No card, no catch. It applies the moment you hit send.',
                ],
                cta: 'Tell us what went wrong',
            };

        case 2:
            return {
                subject: 'Still curious what we got wrong',
                heading: 'One question, still open.',
                paragraphs: [
                    `${hi} we asked last month why you stopped using Stash. The offer stands: one honest answer, one free month of Pro.`,
                    'Even a few words help. The things people quit over are almost never the things we would have guessed.',
                ],
                cta: 'Tell us what went wrong',
            };

        case 3:
            return {
                subject: 'Last one from us',
                heading: 'We will stop asking.',
                paragraphs: [
                    `${hi} this is the last time we will email you about this.`,
                    'The link below is open for 30 days if you want to tell us what pushed you away and claim your free month.',
                    'Either way, thanks for giving Stash a go.',
                ],
                cta: 'Tell us what went wrong',
            };
    }
}

export const WINBACK_TOUCH_PREFIX = 'winback_monthly';

/** `winback_monthly:1` … `:3`. The suffix is the send number, so the ledger
 *  itself records how many asks it took (or that none of them worked). */
export function winbackTouchKey(send: WinbackSend): string {
    return `${WINBACK_TOUCH_PREFIX}:${send}`;
}

/**
 * Domain-separated signing payload. Deliberately NOT the bare user id: the
 * unsubscribe endpoint signs that, and an unsubscribe URL must not be
 * replayable against an endpoint that grants a subscription.
 */
export function winbackSigningPayload(userId: string): string {
    return `winback:${userId}`;
}
