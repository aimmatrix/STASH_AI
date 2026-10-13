import { SolonCharacterAvatar, type SolonCharacterAvatarProps } from './SolonCharacterAvatar';
import { SolonOrb } from './SolonOrb';
import { hasCharacterArt } from './solonAvatar/art';
import { avatarPoseForCall, type CallVisualState } from '../lib/solonAvatarPose';

export interface SolonCallVisualProps extends Pick<SolonCharacterAvatarProps,
    'character' | 'energy' | 'size' | 'reduceMotion' | 'mood' | 'cue' | 'onPoked'> {
    state: CallVisualState;
    muted?: boolean;
    checkingFinances?: boolean;
}

/** The call screen and native development lab use the same state-to-portrait wiring. */
export function SolonCallVisual({ state, muted = false, checkingFinances = false, ...props }: SolonCallVisualProps) {
    if (!hasCharacterArt(props.character)) {
        return <SolonOrb state={muted && state !== 'speaking' ? 'idle' : state}
            energy={props.energy} size={props.size} reduceMotion={props.reduceMotion}/>;
    }
    return <SolonCharacterAvatar {...props} presentation="call"
        pose={avatarPoseForCall(state, muted)}
        checkingFinances={checkingFinances && (state === 'speaking' || state === 'processing')}
        interactive={state !== 'speaking'}/>;
}
