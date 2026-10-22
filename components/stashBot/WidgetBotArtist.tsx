// Takes the pictures the Stash Bot Home Screen widget shows (lib/widgetBotArt.ts).
//
// The widget can't run the 3D scene, so this photographs the user's own bot, in its own
// look and growth stage, once for every pose the widget uses. It runs only when those
// pictures are missing or out of date (a new outfit, a new stage, a newer scene), a couple
// of seconds after the dashboard has settled, in a hidden copy of the scene that is thrown
// away afterwards. Nothing is shown. Any failure leaves the bundled default pictures in
// place, and a look is tried once per app launch so a failing phone isn't asked again and
// again.
//
// Same gate as the widget itself: iOS, Pro (the bot is Pro only), a living bot, a build
// that has the 3D module.

import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { InteractionManager, Platform, StyleSheet, View } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { useProStatus } from '../../context/ProStatusContext';
import { canUseStashBot } from '../../lib/stashBot/access';
import { readNudgeCaches } from '../../lib/stashBot/nudgeSources';
import type { StashLook, StashStage } from '../../lib/stashPet/catalog';
import { STASH_PET_DEMO } from '../../lib/stashPet/demoServer';
import { STASH_SCENE_SOURCE_HASH } from '../../lib/stashPet/sceneHtml.generated';
import { WIDGET_ART_SIZE, widgetArtKey, widgetArtUpToDate, writeWidgetArt } from '../../lib/widgetBotArt';
import { StashScene, canShowStash3D, type StashSceneEvent, type StashSceneHandle } from '../stashPet/StashScene';

/** Wait for the dashboard to settle before starting a second WebGL scene. */
const START_DELAY_MS = 2500;
/** Software rendering of eleven poses on an old phone: well inside this. */
const GIVE_UP_MS = 30_000;
const SIDE = 160; // CSS px; the scene renders at the screen's pixel ratio (at most 2) and the picture is resampled to WIDGET_ART_SIZE

interface Job {
    key: string;
    look: StashLook;
    stage: StashStage;
}

export function WidgetBotArtist(): React.ReactElement | null {
    const { user } = useAuth();
    const { viewerIsPro, proStatusLoading } = useProStatus();
    const userId = user?.id ?? null;
    const allowed = canUseStashBot({ isPro: viewerIsPro, proStatusLoading, isDemo: STASH_PET_DEMO });
    const [job, setJob] = useState<Job | null>(null);
    const tried = useRef(new Set<string>());

    useFocusEffect(useCallback(() => {
        if (Platform.OS !== 'ios' || !userId || !allowed || !canShowStash3D()) return;
        let cancelled = false;
        const timer = setTimeout(() => {
            InteractionManager.runAfterInteractions(async () => {
                const { pet } = await readNudgeCaches(userId);
                if (cancelled || !pet || pet.dead || pet.life === 'dead') return;
                const key = widgetArtKey(pet.look, pet.stage, STASH_SCENE_SOURCE_HASH);
                if (tried.current.has(key) || widgetArtUpToDate(key)) return;
                setJob({ key, look: pet.look, stage: pet.stage });
            });
        }, START_DELAY_MS);
        return () => { cancelled = true; clearTimeout(timer); };
    }, [userId, allowed]));

    if (!job) return null;
    return (
        <Photographer
            job={job}
            onDone={(stored) => {
                if (!stored) tried.current.add(job.key); // a failing phone is not asked again this launch
                setJob(null);
            }}
        />
    );
}

function Photographer({ job, onDone }: { job: Job; onDone: (stored: boolean) => void }): React.ReactElement {
    const scene = useRef<StashSceneHandle>(null);
    const frames = useRef<Record<string, string>>({});
    const finished = useRef(false);

    const finish = useCallback((commit: boolean) => {
        if (finished.current) return;
        finished.current = true;
        onDone(commit ? writeWidgetArt(job.key, frames.current) : false);
    }, [job.key, onDone]);

    useEffect(() => {
        const timer = setTimeout(() => finish(false), GIVE_UP_MS);
        return () => clearTimeout(timer);
    }, [finish]);

    const onEvent = useCallback((e: StashSceneEvent) => {
        if (e.type === 'ready') {
            scene.current?.widget(true);
            scene.current?.widgetArt(job.key, WIDGET_ART_SIZE);
        } else if (e.type === 'widgetArtFrame' && e.key === job.key) {
            frames.current[e.pose] = e.png;
        } else if (e.type === 'widgetArtDone' && e.key === job.key) {
            finish(true);
        } else if (e.type === 'error') {
            finish(false);
        }
    }, [job.key, finish]);

    return (
        <View
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={styles.hidden}
        >
            <StashScene
                ref={scene}
                look={job.look}
                status={{ stage: job.stage, life: 'ok', mood: 'happy' }}
                sound={false}
                onEvent={onEvent}
                style={styles.scene}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    // Present but invisible: a WebView that is not on screen at all can stop running its scripts.
    hidden: { position: 'absolute', left: 0, top: 0, width: SIDE, height: SIDE, opacity: 0.01, zIndex: -1 },
    scene: { width: SIDE, height: SIDE },
});
