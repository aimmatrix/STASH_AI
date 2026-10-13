/**
 * lib/solonCallFinger.ts
 *
 * When the Solon call's character may flip off a user who is fighting him.
 * The call screen (app/solon-call.tsx) owns one gate per call and tells it
 * three things; everything the finger depends on lives here, so it is tested
 * without the screen's native audio:
 *
 *   userTurn      what the user just said → the reaction while Solon thinks
 *   reply         a Solon reply landed: the server's swearing state, his mood
 *   settingsChanged  the user changed Roast me or the swearing switch mid-call
 *
 * Is the call swearing? The server's latest word (`solon_swearing` on the
 * reply) wins, because it knows about the owner's test allowlist and the
 * stored style; the app's own reading stands in before the first reply and
 * after a mid-call change (solonSwearingForFinger).
 *
 * Has the roast ended? Once the user asks Solon to stop or talks about a
 * struggle (endsTheRoast), or Solon answers gently (a 'concerned' reply), the
 * server's prompt ends the roast for the rest of the conversation, so the
 * finger is off for the rest of the call. A settings change does not undo it.
 *
 * A reply to a turn that started BEFORE the latest settings change carries the
 * server's old answer (its request read the old profile), so its swearing
 * state is ignored: turning swearing off mid-reply never brings the finger back.
 */
import { cueForUserTurn, endsTheRoast, type AvatarMood, type AvatarReaction } from './solonAvatarMood';
import { solonSwearingForFinger } from './solonSwearing';

export interface CallFingerGate {
    userTurn(transcript: string, local: { swearing: boolean; nativeVersion: string | null | undefined }): AvatarReaction | null;
    reply(reply: { serverSwearing: boolean | null | undefined; mood: AvatarMood | null | undefined }): void;
    settingsChanged(): void;
}

export function createCallFingerGate(): CallFingerGate {
    let server: boolean | null = null;
    let roastEnded = false;
    // Bumped by every settings change; turnEpoch is the epoch the current turn started in.
    let epoch = 0;
    let turnEpoch = 0;
    return {
        userTurn(transcript, local) {
            turnEpoch = epoch;
            if (endsTheRoast(transcript)) roastEnded = true;
            const swearing = !roastEnded && solonSwearingForFinger({ server, local: local.swearing, nativeVersion: local.nativeVersion });
            return cueForUserTurn(transcript, { swearing });
        },
        reply({ serverSwearing, mood }) {
            if (typeof serverSwearing === 'boolean' && turnEpoch === epoch) server = serverSwearing;
            if (mood === 'concerned') roastEnded = true;
        },
        settingsChanged() {
            epoch += 1;
            server = null;
        },
    };
}
