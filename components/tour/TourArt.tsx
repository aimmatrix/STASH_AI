// components/tour/TourArt.tsx
//
// The artwork above each swipe-tour slide: a small, moving picture of the
// feature doing its job, instead of an icon in a circle. Everything is drawn in
// a fixed 350 x 372 box (ART_W x ART_H); the carousel scales the box to fit the
// phone, so each scene is laid out once.
//
// What is real and what is a demo:
//  · The first scene shows the viewer's own daily number when the dashboard
//    passes `hero`; without it the scene shows a demo figure.
//  · Every other scene is a demo. The names and amounts in them are examples
//    (the currency symbol is the viewer's), not data about the viewer.
//
// Each scene takes `active` and replays its timeline whenever it becomes the
// current slide. Under Reduce Motion it is drawn finished and still.

import { Check, Coffee, Flame, MapPin, PhoneCall, ShoppingBag, Timer } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { accent, border, moneyFont, orb, surface, text as textToken } from '../../constants/designTokens';
import { Text } from '../Text';
import { Grow, Reveal, TIMELINE_MS, useLoop, useTimeline } from './tourMotion';

export const ART_W = 350;
export const ART_H = 372;

/** Ids the tour draws artwork for. Any other slide falls back to its icon. */
export type TourArtId = 'hero' | 'roast' | 'solon' | 'nearby' | 'afford' | 'log';

export interface TourHero {
    /** The hero's headline figure, in major units: what is left this week. */
    amount: number;
    /** Currency symbol, already resolved for the viewer. */
    symbol: string;
    /** Short end date, e.g. "24 Oct", when a plan has one. */
    endsLabel?: string;
    /** True when `amount` is the week's figure (the ordinary budget hero); false for a
     *  runway or weekly-plan hero, which still read per day. The demo is a week. */
    weekly?: boolean;
}

interface SceneProps {
    active: boolean;
    reduceMotion: boolean;
    symbol: string;
    hero?: TourHero;
}

const ORANGE = '#fb923c';
const AMBER = '#fbbf24';

export function TourArt({ id, ...scene }: SceneProps & { id: TourArtId }) {
    return (
        <View style={styles.frame}>
            {id === 'hero' ? <HeroScene {...scene} /> : null}
            {id === 'roast' ? <RoastScene {...scene} /> : null}
            {id === 'solon' ? <SolonScene {...scene} /> : null}
            {id === 'nearby' ? <NearbyScene {...scene} /> : null}
            {id === 'afford' ? <AffordScene {...scene} /> : null}
            {id === 'log' ? <LogScene {...scene} /> : null}
        </View>
    );
}

/* ------------------------------------------------------------- icon scene */

/**
 * The scene for a slide with no artwork of its own: its icon, popped in over
 * slow rings. Keeps those slides moving, in the same frame as the rest.
 */
export function IconScene({ Icon, tint, active, reduceMotion }: {
    Icon: React.ComponentType<{ size?: number; color?: string }>;
    tint: string;
    active: boolean;
    reduceMotion: boolean;
}) {
    const t = useTimeline(active, reduceMotion);
    const loop = useLoop(active, reduceMotion, 3000);
    return (
        <View style={[styles.frame, styles.iconCentre]}>
            <IconRing loop={loop} offset={0} tint={tint} />
            <IconRing loop={loop} offset={0.5} tint={tint} />
            <Reveal t={t} at={80} kind="pop" style={[styles.iconBubble, { backgroundColor: `${tint}1A`, borderColor: `${tint}44` }]}>
                <Icon size={44} color={tint} />
            </Reveal>
        </View>
    );
}

function IconRing({ loop, offset, tint }: { loop: SharedValue<number>; offset: number; tint: string }) {
    const style = useAnimatedStyle(() => {
        const p = (loop.value + offset) % 1;
        return { opacity: 0.5 * (1 - p), transform: [{ scale: 1 + 1.6 * p }] };
    });
    return <Animated.View style={[styles.iconRing, { borderColor: tint }, style]} />;
}

/* ------------------------------------------------------------------ hero */

function HeroScene({ active, reduceMotion, symbol, hero }: SceneProps) {
    const t = useTimeline(active, reduceMotion);
    const breathe = useLoop(active, reduceMotion, 3600);
    const weekly = hero ? hero.weekly === true : true;
    const target = hero?.amount ?? 99.4;
    const sym = hero?.symbol ?? symbol;
    const shown = useCountUp(active, reduceMotion, target, 300, 1300);
    const haloStyle = useAnimatedStyle(() => ({
        opacity: 0.55 + 0.45 * Math.abs(Math.sin(breathe.value * Math.PI)),
        transform: [{ scale: 1 + 0.04 * Math.abs(Math.sin(breathe.value * Math.PI)) }],
    }));
    return (
        <>
            <Animated.View style={[styles.halo, styles.haloOne, haloStyle]} />
            <Animated.View style={[styles.halo, styles.haloTwo, haloStyle]} />
            <Reveal t={t} at={60} style={styles.numCard}>
                <Text style={styles.label}>{hero ? (weekly ? 'Safe to spend this week' : 'Safe to spend today') : 'Safe to spend this week (example)'}</Text>
                <Text style={styles.bigNumber}>{`${shown < 0 ? '-' : ''}${sym}${Math.abs(shown).toFixed(2)}`}</Text>
                {hero?.endsLabel ? <Text style={styles.sub}>{`a day, until ${hero.endsLabel}`}</Text> : <Text style={styles.sub}>Updates every time you log a spend</Text>}
                <View style={styles.runwayTrack}>
                    <Grow t={t} at={280} style={styles.runwayFill} />
                </View>
            </Reveal>
            <Reveal t={t} at={1500} kind="pop" style={[styles.floatChip, { right: 26, bottom: 82 }]}>
                <View style={styles.chipDot}><Check size={13} color={accent.light} strokeWidth={2.4} /></View>
                <Text style={styles.chipText}>Bills covered</Text>
            </Reveal>
            <Reveal t={t} at={1800} kind="pop" style={[styles.floatChip, { left: 34, bottom: 34 }]}>
                <View style={styles.chipDot}><Timer size={13} color={accent.light} strokeWidth={2.4} /></View>
                <Text style={styles.chipText}>{weekly ? 'One number a week' : 'One number a day'}</Text>
            </Reveal>
        </>
    );
}

/** Eases from 0 to `target` over `ms`, starting `delay` after the scene becomes active. */
function useCountUp(active: boolean, reduceMotion: boolean, target: number, delay: number, ms: number): number {
    const [value, setValue] = useState(reduceMotion || !active ? target : 0);
    useEffect(() => {
        if (reduceMotion) { setValue(target); return undefined; }
        if (!active) { setValue(0); return undefined; }
        setValue(0);
        let raf = 0;
        const start = Date.now() + delay;
        const step = () => {
            const p = Math.min(1, Math.max(0, (Date.now() - start) / ms));
            setValue(target * (1 - Math.pow(1 - p, 3)));
            if (p < 1) raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
        return () => cancelAnimationFrame(raf);
    }, [active, reduceMotion, target, delay, ms]);
    return value;
}

/* ----------------------------------------------------------------- roast */

function RoastScene({ active, reduceMotion, symbol }: SceneProps) {
    const t = useTimeline(active, reduceMotion);
    return (
        <View style={styles.chat}>
            <Reveal t={t} at={200} style={[styles.bubble, styles.bubbleMe]}>
                <Text style={styles.bubbleMeText}>Roast my spending</Text>
            </Reveal>
            <Reveal t={t} at={500} style={styles.who}>
                <View style={styles.avatar}><Flame size={15} color={ORANGE} strokeWidth={2.2} /></View>
                <Text style={styles.whoText}>Atlas</Text>
            </Reveal>
            <View style={styles.replyWrap}>
                <TypingDots t={t} />
                <Reveal t={t} at={2000} style={[styles.bubble, styles.bubbleAi]}>
                    <Text style={styles.bubbleAiText}>Takeaways again? Your oven thinks you moved out.</Text>
                </Reveal>
            </View>
            <View style={styles.tagRow}>
                <Reveal t={t} at={2450} kind="pop" style={styles.roastTag}>
                    <Text style={styles.roastTagText}>{`Takeaway ${symbol}84`}</Text>
                </Reveal>
                <Reveal t={t} at={2650} kind="pop" style={styles.roastTag}>
                    <Text style={styles.roastTagText}>{`Coffee ${symbol}31`}</Text>
                </Reveal>
            </View>
        </View>
    );
}

function TypingDots({ t }: { t: SharedValue<number> }) {
    const box = useAnimatedStyle(() => ({
        opacity: interpolate(t.value, [650, 800, 1900, 2000], [0, 1, 1, 0], 'clamp'),
    }));
    return (
        <Animated.View style={[styles.typing, box]}>
            <Dot t={t} phase={0} />
            <Dot t={t} phase={150} />
            <Dot t={t} phase={300} />
        </Animated.View>
    );
}

function Dot({ t, phase }: { t: SharedValue<number>; phase: number }) {
    const style = useAnimatedStyle(() => {
        const wave = Math.abs(Math.sin(((t.value + phase) / 900) * Math.PI));
        return { opacity: 0.35 + 0.65 * wave, transform: [{ translateY: -3 * wave }] };
    });
    return <Animated.View style={[styles.typingDot, style]} />;
}

/* ----------------------------------------------------------------- solon */

const WAVE = [12, 22, 30, 18, 34, 24, 14, 28, 20, 32, 16, 24, 10];

function SolonScene({ active, reduceMotion }: SceneProps) {
    const t = useTimeline(active, reduceMotion);
    const loop = useLoop(active, reduceMotion, 2400);
    const orbStyle = useAnimatedStyle(() => ({
        transform: [{ scale: 1 + 0.05 * Math.abs(Math.sin(loop.value * Math.PI)) }],
    }));
    return (
        <View style={styles.call}>
            <Reveal t={t} at={60} kind="pop" style={styles.orbWrap}>
                <Ripple loop={loop} offset={0} />
                <Ripple loop={loop} offset={0.33} />
                <Ripple loop={loop} offset={0.66} />
                <Animated.View style={[styles.orb, orbStyle]}>
                    <View style={styles.orbShine} />
                    <PhoneCall size={30} color={accent.onAccent} strokeWidth={2.2} />
                </Animated.View>
            </Reveal>
            <Reveal t={t} at={300} style={styles.callMeta}>
                <Text style={styles.callName}>Solon</Text>
                <Text style={styles.callTime}>0:12</Text>
            </Reveal>
            <Reveal t={t} at={450} style={styles.wave}>
                {WAVE.map((h, i) => <WaveBar key={i} loop={loop} height={h} phase={(i % 5) / 5} />)}
            </Reveal>
            <Reveal t={t} at={1000} style={styles.caption}>
                <Text style={styles.captionText}>Those trainers? That is over 8 days of your number. Sleep on it.</Text>
            </Reveal>
            <Reveal t={t} at={2000} kind="pop" style={styles.verdict}>
                <Text style={styles.verdictText}>Verdict: wait a week</Text>
            </Reveal>
        </View>
    );
}

function Ripple({ loop, offset }: { loop: SharedValue<number>; offset: number }) {
    const style = useAnimatedStyle(() => {
        const p = (loop.value + offset) % 1;
        return { opacity: 0.8 * (1 - p), transform: [{ scale: 1 + 0.55 * p }] };
    });
    return <Animated.View style={[styles.ring, style]} />;
}

function WaveBar({ loop, height, phase }: { loop: SharedValue<number>; height: number; phase: number }) {
    const style = useAnimatedStyle(() => ({
        transform: [{ scaleY: 0.35 + 0.65 * Math.abs(Math.sin((loop.value * 2.667 + phase) * Math.PI)) }],
    }));
    return <Animated.View style={[styles.waveBar, { height }, style]} />;
}

/* ---------------------------------------------------------------- nearby */

function NearbyScene({ active, reduceMotion, symbol }: SceneProps) {
    const t = useTimeline(active, reduceMotion);
    const ping = useLoop(active, reduceMotion, 2000);
    const pingStyle = useAnimatedStyle(() => ({
        opacity: 0.9 * (1 - ping.value),
        transform: [{ scale: 0.4 + ping.value }],
    }));
    return (
        <View style={styles.map}>
            <View style={[styles.park, { left: 210, top: 250, width: 110, height: 90 }]} />
            <View style={[styles.road, { left: 0, right: 0, top: 200, height: 14 }]} />
            <View style={[styles.road, { left: 0, right: 0, top: 96, height: 8 }]} />
            <View style={[styles.road, { left: 0, right: 0, top: 300, height: 8 }]} />
            <View style={[styles.road, { left: 166, top: 0, bottom: 0, width: 14 }]} />
            <View style={[styles.road, { left: 60, top: 0, bottom: 0, width: 8 }]} />
            <View style={[styles.road, { left: 270, top: 0, bottom: 0, width: 8 }]} />
            <Animated.View style={[styles.meRing, pingStyle]} />
            <View style={styles.me} />
            <Pin t={t} at={700} left={30} top={118} label="Noodles" price={`${symbol}9`} />
            <Pin t={t} at={1000} left={196} top={132} label="Pizza" price={`${symbol}11`} />
            <Pin t={t} at={1300} left={74} top={248} label="Steak" price={`${symbol}48`} over />
            <Pin t={t} at={1600} left={226} top={286} label="Wrap" price={`${symbol}8`} />
            <Reveal t={t} at={100} style={styles.filter}>
                <MapPin size={14} color={accent.light} strokeWidth={2.4} />
                <Text style={styles.filterText}>Within budget, near you</Text>
            </Reveal>
        </View>
    );
}

function Pin({ t, at, left, top, label, price, over }: { t: SharedValue<number>; at: number; left: number; top: number; label: string; price: string; over?: boolean }) {
    return (
        <Reveal t={t} at={at} dur={620} kind="drop" style={[styles.pin, { left, top }, over ? styles.pinOver : null]}>
            <View style={[styles.pinTag, over ? styles.pinTagOver : null]}>
                <Text style={[styles.pinLabel, over ? styles.pinLabelOver : null]}>{label}</Text>
                <Text style={[styles.pinPrice, over ? styles.pinPriceOver : null]}>{price}</Text>
            </View>
            <View style={[styles.pinStem, over ? styles.pinStemOver : null]} />
            <View style={[styles.pinDot, over ? styles.pinStemOver : null]} />
        </Reveal>
    );
}

/* ---------------------------------------------------------------- afford */

function AffordScene({ active, reduceMotion, symbol }: SceneProps) {
    const t = useTimeline(active, reduceMotion);
    return (
        <View style={styles.afford}>
            <Reveal t={t} at={100} style={styles.prod}>
                <View style={styles.prodIcon}><ShoppingBag size={24} color={textToken.primary} strokeWidth={2} /></View>
                <View style={styles.flex}>
                    <Text style={styles.prodName}>Headphones</Text>
                    <Text style={styles.prodMeta}>You asked Atlas</Text>
                </View>
                <Text style={styles.price}>{`${symbol}229`}</Text>
            </Reveal>
            <Reveal t={t} at={500} style={styles.meter}>
                <View style={styles.rowBetween}>
                    <Text style={styles.meterLabel}>Left this month</Text>
                    <Text style={styles.meterValue}>{`${symbol}310`}</Text>
                </View>
                <View style={styles.meterTrack}>
                    <Grow t={t} at={900} to={0.74} style={styles.meterFill} />
                </View>
                <View style={styles.rowBetween}>
                    <Text style={styles.meterLabel}>After buying</Text>
                    <Text style={styles.meterValue}>{`${symbol}81`}</Text>
                </View>
            </Reveal>
            <Reveal t={t} at={2100} kind="pop" style={styles.answer}>
                <View style={styles.tick}><Check size={18} color={accent.onAccent} strokeWidth={3} /></View>
                <Text style={styles.answerText}>Yes. It fits your budget.</Text>
            </Reveal>
        </View>
    );
}

/* ------------------------------------------------------------------- log */

function LogScene({ active, reduceMotion, symbol }: SceneProps) {
    const t = useTimeline(active, reduceMotion);
    const blink = useLoop(active, reduceMotion, 1000);
    const caretStyle = useAnimatedStyle(() => ({ opacity: blink.value < 0.5 ? 1 : 0 }));
    return (
        <View style={styles.log}>
            <Reveal t={t} at={100} style={styles.sheet}>
                <Text style={styles.label}>How much?</Text>
                <View style={styles.amountRow}>
                    <Text style={styles.amount}>{`${symbol}4.50`}</Text>
                    <Animated.View style={[styles.caret, caretStyle]} />
                </View>
                <View style={styles.cats}>
                    <Reveal t={t} at={1000} kind="pop" style={[styles.cat, styles.catSelected]}>
                        <Coffee size={14} color={accent.light} strokeWidth={2.2} />
                        <Text style={styles.catSelectedText}>Coffee</Text>
                    </Reveal>
                    <View style={styles.cat}><Text style={styles.catText}>Food</Text></View>
                    <View style={styles.cat}><Text style={styles.catText}>Travel</Text></View>
                </View>
            </Reveal>
            <Reveal t={t} at={2700} kind="pop" style={styles.streak}>
                <Flame size={14} color={ORANGE} strokeWidth={2.2} />
                <Text style={styles.streakText}>Day 1 streak</Text>
            </Reveal>
            <Reveal t={t} at={2200} dur={600} kind="drop" style={styles.toast}>
                <Check size={18} color={accent.onAccent} strokeWidth={3} />
                <Text style={styles.toastText}>Logged</Text>
                <Text style={styles.toastSub}>on track today</Text>
            </Reveal>
        </View>
    );
}

/** The timeline's length, re-exported so the carousel can size things from it. */
export { TIMELINE_MS };

const styles = StyleSheet.create({
    frame: {
        width: ART_W,
        height: ART_H,
        borderRadius: 28,
        overflow: 'hidden',
        backgroundColor: '#101a2b',
        borderWidth: 1,
        borderColor: border.hairline,
    },
    flex: { flex: 1 },
    iconCentre: { alignItems: 'center', justifyContent: 'center' },
    iconBubble: { width: 104, height: 104, borderRadius: 52, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
    iconRing: { position: 'absolute', width: 104, height: 104, borderRadius: 52, borderWidth: 1.5 },
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    label: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: textToken.secondary },

    /* hero */
    halo: { position: 'absolute', borderRadius: 999, borderWidth: 1, borderColor: 'rgba(16,185,129,0.12)', left: '50%', top: 150 },
    haloOne: { width: 300, height: 300, marginLeft: -150, marginTop: -150 },
    haloTwo: { width: 420, height: 420, marginLeft: -210, marginTop: -210, borderColor: 'rgba(16,185,129,0.07)' },
    numCard: { position: 'absolute', left: 22, right: 22, top: 48, padding: 22, paddingBottom: 18, borderRadius: 22, backgroundColor: surface.card, borderWidth: 1, borderColor: 'rgba(16,185,129,0.22)', gap: 6 },
    bigNumber: { fontFamily: moneyFont, fontSize: 52, lineHeight: 60, letterSpacing: -0.5, color: textToken.bright },
    sub: { fontSize: 14, lineHeight: 20, color: textToken.secondary },
    runwayTrack: { marginTop: 10, height: 8, borderRadius: 4, backgroundColor: surface.track, overflow: 'hidden' },
    runwayFill: { height: 8, borderRadius: 4, backgroundColor: accent.base },
    floatChip: { position: 'absolute', height: 38, paddingLeft: 10, paddingRight: 14, borderRadius: 19, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#16233a', borderWidth: 1, borderColor: 'rgba(148,163,184,0.14)' },
    chipDot: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(16,185,129,0.16)' },
    chipText: { fontSize: 14, fontWeight: '600', color: textToken.primary },

    /* roast */
    chat: { padding: 20, paddingTop: 26, gap: 12 },
    bubble: { maxWidth: 260, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 20 },
    bubbleMe: { alignSelf: 'flex-end', backgroundColor: accent.base, borderBottomRightRadius: 6 },
    bubbleMeText: { fontSize: 16, lineHeight: 22, fontWeight: '600', color: accent.onAccent },
    bubbleAi: { alignSelf: 'flex-start', backgroundColor: '#16233a', borderBottomLeftRadius: 6, borderWidth: 1, borderColor: border.hairline },
    bubbleAiText: { fontSize: 16, lineHeight: 22, color: textToken.primary },
    who: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
    whoText: { fontSize: 13, fontWeight: '600', color: textToken.secondary },
    avatar: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(249,115,22,0.16)' },
    replyWrap: { minHeight: 96 },
    typing: { position: 'absolute', left: 0, top: 0, width: 72, height: 44, borderRadius: 20, borderBottomLeftRadius: 6, backgroundColor: '#16233a', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
    typingDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: textToken.secondary },
    tagRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
    roastTag: { height: 30, paddingHorizontal: 12, borderRadius: 15, justifyContent: 'center', backgroundColor: 'rgba(249,115,22,0.10)', borderWidth: 1, borderColor: 'rgba(249,115,22,0.28)' },
    roastTagText: { fontSize: 13, fontWeight: '600', color: '#fdba74' },

    /* solon */
    call: { alignItems: 'center', paddingTop: 22 },
    orbWrap: { width: 96, height: 96 },
    ring: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderRadius: 48, borderWidth: 2, borderColor: orb.ring },
    orb: { position: 'absolute', left: 6, top: 6, right: 6, bottom: 6, borderRadius: 42, backgroundColor: orb.body, alignItems: 'center', justifyContent: 'center', borderWidth: 8, borderColor: orb.glowMid },
    orbShine: { position: 'absolute', left: 14, top: 10, width: 30, height: 18, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.35)', transform: [{ rotate: '-24deg' }] },
    callMeta: { alignItems: 'center', marginTop: 20, gap: 2 },
    callName: { fontSize: 18, lineHeight: 24, fontWeight: '700', color: textToken.primary },
    callTime: { fontFamily: moneyFont, fontSize: 13, color: textToken.secondary },
    wave: { marginTop: 10, height: 34, flexDirection: 'row', alignItems: 'center', gap: 4 },
    waveBar: { width: 4, borderRadius: 2, backgroundColor: accent.light },
    caption: { marginTop: 12, marginHorizontal: 22, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 18, backgroundColor: '#16233a', borderWidth: 1, borderColor: border.hairline },
    captionText: { fontSize: 15, lineHeight: 21, textAlign: 'center', color: textToken.primary },
    verdict: { marginTop: 12, height: 34, paddingHorizontal: 14, borderRadius: 17, justifyContent: 'center', backgroundColor: 'rgba(251,191,36,0.12)', borderWidth: 1, borderColor: 'rgba(251,191,36,0.32)' },
    verdictText: { fontSize: 14, fontWeight: '700', color: AMBER },

    /* nearby */
    map: { flex: 1, backgroundColor: '#0f1a2a' },
    road: { position: 'absolute', backgroundColor: 'rgba(148,163,184,0.10)' },
    park: { position: 'absolute', borderRadius: 18, backgroundColor: 'rgba(16,185,129,0.07)' },
    filter: { position: 'absolute', left: 16, top: 16, height: 36, paddingHorizontal: 14, borderRadius: 18, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: surface.card, borderWidth: 1, borderColor: 'rgba(16,185,129,0.30)' },
    filterText: { fontSize: 14, fontWeight: '700', color: accent.light },
    me: { position: 'absolute', left: 164, top: 198, width: 16, height: 16, borderRadius: 8, backgroundColor: '#60a5fa', borderWidth: 3, borderColor: '#0f1a2a' },
    meRing: { position: 'absolute', left: 142, top: 176, width: 60, height: 60, borderRadius: 30, backgroundColor: 'rgba(96,165,250,0.18)' },
    pin: { position: 'absolute', alignItems: 'center' },
    pinOver: { opacity: 0.55 },
    pinTag: { height: 34, paddingHorizontal: 12, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: accent.base },
    pinTagOver: { backgroundColor: '#2a3448' },
    pinLabel: { fontSize: 14, fontWeight: '700', color: accent.onAccent },
    pinLabelOver: { color: '#9aa6b8' },
    pinPrice: { fontFamily: moneyFont, fontSize: 14, color: accent.onAccent },
    pinPriceOver: { color: '#9aa6b8', textDecorationLine: 'line-through' },
    pinStem: { width: 2, height: 10, backgroundColor: accent.base },
    pinStemOver: { backgroundColor: '#2a3448' },
    pinDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: accent.base },

    /* afford */
    afford: { padding: 20, paddingTop: 44, gap: 14 },
    prod: { padding: 16, borderRadius: 20, flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: surface.card, borderWidth: 1, borderColor: border.hairline },
    prodIcon: { width: 52, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#16233a' },
    prodName: { fontSize: 16, lineHeight: 22, fontWeight: '600', color: textToken.primary },
    prodMeta: { fontSize: 13, lineHeight: 18, color: textToken.secondary },
    price: { fontFamily: moneyFont, fontSize: 20, color: textToken.bright },
    meter: { padding: 16, borderRadius: 20, gap: 10, backgroundColor: surface.card, borderWidth: 1, borderColor: border.hairline },
    meterLabel: { fontSize: 13, lineHeight: 18, fontWeight: '500', color: textToken.secondary },
    meterValue: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: textToken.primary },
    meterTrack: { height: 12, borderRadius: 6, backgroundColor: surface.track, overflow: 'hidden' },
    meterFill: { height: 12, borderRadius: 6, backgroundColor: AMBER },
    answer: { padding: 14, paddingHorizontal: 16, borderRadius: 18, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: accent.washStrong, borderWidth: 1, borderColor: 'rgba(16,185,129,0.32)' },
    tick: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: accent.base },
    answerText: { flex: 1, fontSize: 16, lineHeight: 22, fontWeight: '600', color: textToken.primary },

    /* log */
    log: { padding: 20, paddingTop: 92, gap: 18 },
    sheet: { padding: 18, borderRadius: 22, gap: 14, backgroundColor: surface.card, borderWidth: 1, borderColor: border.hairline },
    amountRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    amount: { fontFamily: moneyFont, fontSize: 48, lineHeight: 56, letterSpacing: -0.5, color: textToken.bright },
    caret: { width: 3, height: 40, borderRadius: 2, backgroundColor: accent.base },
    cats: { flexDirection: 'row', gap: 8 },
    cat: { height: 40, paddingHorizontal: 14, borderRadius: 14, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: surface.subtle, borderWidth: 1, borderColor: border.hairline },
    catText: { fontSize: 14, fontWeight: '500', color: textToken.primary },
    catSelected: { backgroundColor: accent.washStrong, borderColor: 'rgba(16,185,129,0.40)' },
    catSelectedText: { fontSize: 14, fontWeight: '600', color: accent.light },
    streak: { alignSelf: 'center', height: 36, paddingHorizontal: 14, borderRadius: 18, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(249,115,22,0.12)', borderWidth: 1, borderColor: 'rgba(249,115,22,0.30)' },
    streakText: { fontSize: 14, fontWeight: '700', color: '#fdba74' },
    toast: { position: 'absolute', left: 16, right: 16, top: 14, height: 48, paddingHorizontal: 14, borderRadius: 16, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: accent.base },
    toastText: { fontSize: 15, fontWeight: '700', color: accent.onAccent },
    toastSub: { marginLeft: 'auto', fontSize: 13, fontWeight: '600', color: accent.onAccent, opacity: 0.8 },
});
