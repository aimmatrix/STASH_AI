/**
 * lib/solonAvatarPose.ts
 *
 * Pure rules behind the Solon character avatar (components/SolonCharacterAvatar):
 * which pose the call state shows, and which mouth shape a moment of speech
 * gets. Kept free of React so they are unit-tested directly.
 */

import type { SolonCharacter } from './solonCharacter';

/** The characters the avatar can draw. Android 2.3.1 still lists the retired
 * 'recap' character, which has no art; the avatar never receives it. */
export type AvatarCharacter = Exclude<SolonCharacter, 'recap'>;

export type AvatarPose = 'idle' | 'listening' | 'thinking' | 'talking' | 'offline';
export type Viseme = 'rest' | 'a' | 'e' | 'o' | 'm' | 'f';

/** The voice-call states (lib/solonSculpture SolonVisualState). */
export type CallVisualState = 'connecting' | 'listening' | 'processing' | 'speaking' | 'idle' | 'error';

/**
 * Call state → avatar pose.
 *   speaking              → talking
 *   connecting/processing → thinking (working out the answer)
 *   listening             → listening (hand cupped to the ear)
 *   idle                  → idle (breathing, blinking)
 *   error                 → offline (no connection / the call failed)
 * Mute is mic-only: Solon still talks while muted, so muted only quiets the
 * non-speaking states, exactly like the orb did: a muted mic isn't heard, so
 * the character stops cupping its ear.
 */
export function avatarPoseForCall(state: CallVisualState, muted = false): AvatarPose {
    if (state === 'speaking') return 'talking';
    if (state === 'error') return 'offline';
    if (muted) return 'idle';
    if (state === 'connecting' || state === 'processing') return 'thinking';
    if (state === 'listening') return 'listening';
    return 'idle';
}

// Within one loudness band the shapes rotate so the mouth never sits on a
// single shape for a whole sentence.
const QUIET: readonly Viseme[] = ['m', 'rest', 'f', 'm'];
const MID: readonly Viseme[] = ['e', 'o', 'e', 'f'];
const LOUD: readonly Viseme[] = ['a', 'o', 'a', 'e'];

/**
 * Speech loudness (0..1) → mouth shape. `step` advances once per mouth frame
 * (~140 ms), which is about the pace of syllables in speech.
 *
 * This is amplitude-driven, not phoneme-accurate: the call has no per-sound
 * timing yet (expo-av exposes no playback amplitude and tts-stream returns
 * no alignment), so loud moments open the mouth and quiet ones close it.
 */
export function visemeForEnergy(energy: number, step: number): Viseme {
    const e = Number.isFinite(energy) ? Math.max(0, Math.min(1, energy)) : 0;
    const i = Math.abs(Math.trunc(step)) % 4;
    if (e < 0.3) return QUIET[i];
    if (e < 0.62) return MID[i];
    return LOUD[i];
}

/** Fixed talking loop for previews that have no live voice (picker, demos). */
export const PREVIEW_VISEMES: readonly Viseme[] = ['a', 'm', 'e', 'o', 'a', 'f', 'e', 'rest'];
