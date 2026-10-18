// The Stash Bot widget pictures, drawn from the app's own avatar art.
//
// WidgetKit can't run React Native, so render.mjs bundles this file for Node
// (with the stand-ins in ./shims) and rasterises what it returns.
//
// widgetSvg() is the in-app avatar held still on one face: the badge
// presentation of components/SolonCharacterAvatar.tsx (disc + bust, idle
// pose), with the same layers in the same order and every solid shape lit by
// components/solonAvatar/volume.tsx. It only swaps which face is shown — the
// component's `still` mode always shows the resting face, so the moods are
// built here from the same mood table the app uses (lib/solonAvatarMood.ts).
//
// appStillSvg() renders the real component (`still`, idle). render.mjs checks
// that the neutral widget picture matches it pixel for pixel, so if the
// component's layering changes, the script fails instead of drifting.

import { renderToStaticMarkup } from 'react-dom/server';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, RadialGradient, Rect, Stop } from 'react-native-svg';

import { SolonCharacterAvatar } from '../../components/SolonCharacterAvatar';
import { CHARACTER_ART, faceVolume } from '../../components/solonAvatar/art';
import { FlowBeard, FlowScarf } from '../../components/solonAvatar/flow';
import { bustFrameDefs, bustFrameProps } from '../../components/solonAvatar/frame';
import { marksArt } from '../../components/solonAvatar/marks';
import { darken, hex6, lighten, shade } from '../../components/solonAvatar/volume';
import { MOOD_FACE, reactionSpec } from '../../lib/solonAvatarMood';

export const CHARACTERS = ['solon', 'african_mum', 'desi_aunty', 'posh_banker', 'gen_z_bestie', 'wise_shifu'];
export const MOODS = ['happy', 'neutral', 'concerned', 'shocked', 'sleepy'];

const SIZE = 240;
const VIEW = '0 0 240 240';
const HEAD_ORIGIN = '50% 66.67%';
const AT_REST = { x: 0, y: 0 };

/**
 * The face for a widget mood. sleepy is the face Shifu dozes off with (closed
 * eyes, sleeping mouth, the z's); the rest are the app's own mood faces.
 */
function expression(mood) {
    if (mood === 'sleepy') return reactionSpec('quirk', 'wise_shifu').phases[0].face;
    return MOOD_FACE[mood];
}

/**
 * Where the head sits. Asleep it droops the way the avatar's offline pose
 * holds it when still (tipped 7°, dropped 4); otherwise it faces you.
 */
const headPose = (mood) => (mood === 'sleepy' ? { rot: 7, y: 4 } : { rot: 0, y: 0 });

const Layer = ({ defs, children }) => (
    <Svg width={SIZE} height={SIZE} viewBox={VIEW} style={StyleSheet.absoluteFill}>
        {defs ?? null}
        {children}
    </Svg>
);

const Lit = ({ part }) => <Layer defs={part.defs}>{part.node}</Layer>;

function Stage({ art }) {
    const color = art.disc;
    const hex = hex6(color) ?? '2a3448';
    return (
        <Layer
            defs={(
                <Defs>
                    <RadialGradient id={`stage${hex}`} cx="36%" cy="28%" r="80%">
                        <Stop offset="0" stopColor={lighten(hex, 0.3)} />
                        <Stop offset="0.55" stopColor={color} />
                        <Stop offset="1" stopColor={darken(hex, 0.32)} />
                    </RadialGradient>
                    <RadialGradient id="drop" cx="50%" cy="50%" r="50%">
                        <Stop offset="0" stopColor="#000" stopOpacity={0.32} />
                        <Stop offset="1" stopColor="#000" stopOpacity={0} />
                    </RadialGradient>
                </Defs>
            )}
        >
            <Circle cx={120} cy={120} r={112} fill={`url(#stage${hex})`} />
            <Ellipse cx={130} cy={150} rx={72} ry={80} fill="url(#drop)" />
            <Circle cx={120} cy={120} r={110.5} fill="none" stroke="#fff" strokeOpacity={0.14} strokeWidth={3} />
        </Layer>
    );
}

/** The ground shadow, at the opacity it rests at (0.65) when nothing hops. */
const Ground = () => (
    <View style={{ opacity: 0.65 }}>
        <Layer defs={<Defs><RadialGradient id="ground"><Stop offset="0" stopColor="#080D1C" stopOpacity={0.6} /><Stop offset="1" stopColor="#080D1C" stopOpacity={0} /></RadialGradient></Defs>}>
            <Ellipse cx={120} cy={230} rx={89} ry={10} fill="url(#ground)" />
        </Layer>
    </View>
);

function Body({ art }) {
    const body = shade(art.body);
    // Idle shows the resting prop (Shifu's tea, the Bestie's phone).
    const rest = art.armRest ? shade(art.armRest) : null;
    const chinY = art.face.cy + art.face.ry + 4;
    return (
        <Layer
            defs={(
                <>
                    {body.defs}
                    {rest?.defs ?? null}
                    {bustFrameDefs('disc')}
                    <Defs>
                        <RadialGradient id="chin" cx="50%" cy="50%" r="50%">
                            <Stop offset="0" stopColor="#000" stopOpacity={0.32} />
                            <Stop offset="1" stopColor="#000" stopOpacity={0} />
                        </RadialGradient>
                        <ClipPath id="neck">
                            <Rect x={106} y={chinY - 12} width={28} height={190 - chinY} />
                        </ClipPath>
                    </Defs>
                </>
            )}
        >
            <G {...bustFrameProps('disc')}>
                <G transform="translate(120 240) scale(0.94 0.96) translate(-120 -240)">{body.node}</G>
                <Ellipse cx={120} cy={chinY - 2} rx={20} ry={9} fill="url(#chin)" clipPath="url(#neck)" />
                {rest?.node ?? null}
            </G>
        </Layer>
    );
}

function Features({ art, face }) {
    const state = { eyes: face.eyes, brows: face.brows, mouth: face.mouth ?? 'smile', gaze: face.gaze ?? AT_REST };
    const shaded = shade(
        <G>
            {face.blush === 2 ? (
                <G fill="#FF6B8B" opacity={0.32}>
                    <Ellipse cx={92} cy={122} rx={10} ry={6.5} />
                    <Ellipse cx={148} cy={122} rx={10} ry={6.5} />
                </G>
            ) : null}
            {faceVolume(art.face)}
            {art.features(state)}
        </G>,
    );
    return <Lit part={shaded} />;
}

function WidgetBot({ character, mood }) {
    const art = CHARACTER_ART[character];
    if (!art) throw new Error(`widget-bot: no art for ${character}`);
    const face = expression(mood);
    if (face.flush || face.marks.some(m => m === 'tears' || m === 'steam' || m === 'stars')) {
        // Those are separate animated layers in the component; no widget mood uses them.
        throw new Error(`widget-bot: mood ${mood} needs a layer this scene does not draw`);
    }
    const head = headPose(mood);
    const marks = marksArt(face.marks);
    return (
        <View style={{ width: SIZE, height: SIZE }}>
            <Stage art={art} />
            <Ground />
            <View>
                <Body art={art} />
                <View
                    style={{
                        transformOrigin: HEAD_ORIGIN,
                        transform: [{ translateX: 0 }, { translateY: head.y }, { rotate: `${head.rot}deg` }, { scaleX: 1.08 }, { scaleY: 1.015 }],
                    }}
                >
                    {art.back ? <Lit part={shade(art.back)} /> : null}
                    {character === 'desi_aunty' ? <FlowScarf size={SIZE} drive={{ value: 0 }} calm frame="disc" /> : null}
                    <Lit part={shade(art.skull)} />
                    <View>
                        <Features art={art} face={face} />
                        {character === 'wise_shifu' ? <FlowBeard size={SIZE} drive={{ value: 0 }} calm /> : null}
                    </View>
                    {art.crown ? <Lit part={shade(art.crown)} /> : null}
                </View>
            </View>
            {marks ? <Layer>{marks}</Layer> : null}
        </View>
    );
}

const doc = (markup) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="${VIEW}">${markup}</svg>`;

export const widgetSvg = (character, mood) => doc(renderToStaticMarkup(<WidgetBot character={character} mood={mood} />));

export const appStillSvg = (character) =>
    doc(renderToStaticMarkup(<SolonCharacterAvatar character={character} pose="idle" size={SIZE} still />));
