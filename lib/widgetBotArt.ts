// lib/widgetBotArt.ts — the pictures the Stash Bot Home Screen widget draws.
//
// WidgetKit has no WebGL, so the widget shows still pictures of the bot. The art the
// app ships (Assets.xcassets/bot_stashbot_*) is the default look at one stage; the
// user's own bot (shell, light, face, outfit, growth stage) is photographed on the
// phone: components/stashBot/WidgetBotArtist.tsx poses a hidden copy of the 3D scene in
// every pose (stash-pet/scene.js, "Widget art") and hands the frames to this file, which
// stores them in the App Group for the extension to read.
//
// Storage, all in group.com.ammadd04.stashai:
//   widget_bot_art_v1              {"key","poses":[...],"at"}: which set is current
//   widget_bot_art_<key>_<pose>    one PNG as base64 (no "data:" prefix)
// Frames are written under the new key first and the meta switches last, so the widget
// never mixes two looks. Swift draws a pose from this set when it has it and from the
// bundled default otherwise (targets/widget/StashBotWidget.swift).

import { ExtensionStorage } from '@bacons/apple-targets';
import { Platform } from 'react-native';
import { SLOTS, type StashLook, type StashStage } from './stashPet/catalog';

/** Mirrors of lib/widgetBot.ts (redeclared so this file and that one don't import each other; a jest test keeps them equal). */
export const ART_APP_GROUP = 'group.com.ammadd04.stashai';
export const ART_WIDGET_KIND = 'StashBotWidget';

export const WIDGET_ART_META_KEY = 'widget_bot_art_v1';
export const WIDGET_ART_FRAME_PREFIX = 'widget_bot_art_';

/** Every picture, by name. Must match ART_POSES in stash-pet/scene.js (a jest test compares them). */
export const WIDGET_ART_POSES = ['idle', 'wave', 'lookL', 'lookR', 'happy', 'sad', 'angry', 'shocked', 'sleepy', 'tired', 'asleep'] as const;
export type WidgetArtPose = (typeof WIDGET_ART_POSES)[number];

/** Pixels per side. A Home Screen picture is at most ~130pt: 224 is sharp at @2x and keeps the set near 600 KB. */
export const WIDGET_ART_SIZE = 224;

/** Bump to retake everyone's pictures after a change that is not in the scene's source (which is part of the key already). */
export const WIDGET_ART_VERSION = 1;

export interface WidgetArtMeta {
    key: string;
    poses: string[];
    at: number;
}

function fnv1a(s: string): string {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16).padStart(8, '0');
}

/**
 * Identity of one set of pictures: the look, the growth stage and the scene that draws them.
 * Same look and stage in the same scene = same key, so nothing is retaken.
 */
export function widgetArtKey(look: StashLook, stage: StashStage, sceneHash: string): string {
    const wear = SLOTS.map((s) => `${s.id}=${look.wear?.[s.id] ?? ''}`).join(',');
    return fnv1a(`${WIDGET_ART_VERSION}|${sceneHash}|${stage}|${look.colour}|${look.led}|${look.face}|${wear}`);
}

const frameKey = (key: string, pose: string) => `${WIDGET_ART_FRAME_PREFIX}${key}_${pose}`;

export function readWidgetArtMeta(): WidgetArtMeta | null {
    if (Platform.OS !== 'ios') return null;
    try {
        const raw = new ExtensionStorage(ART_APP_GROUP).get(WIDGET_ART_META_KEY);
        const m = raw ? JSON.parse(raw) : null;
        if (!m || typeof m.key !== 'string' || !Array.isArray(m.poses)) return null;
        return { key: m.key, poses: m.poses.filter((p: unknown): p is string => typeof p === 'string'), at: Number(m.at) || 0 };
    } catch {
        return null;
    }
}

/** True when this key's pictures are all stored: nothing to take. */
export function widgetArtUpToDate(key: string): boolean {
    const meta = readWidgetArtMeta();
    return !!meta && meta.key === key && WIDGET_ART_POSES.every((p) => meta.poses.includes(p));
}

const PNG_PREFIX = 'data:image/png;base64,';

/**
 * Store a set of frames (pose → PNG data URL) as the current pictures and reload the widget.
 * Needs at least the calm picture; a pose that is missing is drawn from the bundled art.
 * Returns whether the set was committed.
 */
export function writeWidgetArt(key: string, frames: Record<string, string>): boolean {
    if (Platform.OS !== 'ios') return false;
    try {
        const poses = WIDGET_ART_POSES.filter((p) => typeof frames[p] === 'string' && frames[p].startsWith(PNG_PREFIX) && frames[p].length > PNG_PREFIX.length + 100);
        if (!poses.includes('idle')) return false;
        const previous = readWidgetArtMeta();
        const storage = new ExtensionStorage(ART_APP_GROUP);
        for (const pose of poses) storage.set(frameKey(key, pose), frames[pose].slice(PNG_PREFIX.length));
        storage.set(WIDGET_ART_META_KEY, JSON.stringify({ key, poses, at: Date.now() } satisfies WidgetArtMeta));
        if (previous && previous.key !== key) for (const pose of previous.poses) storage.remove(frameKey(previous.key, pose));
        ExtensionStorage.reloadWidget(ART_WIDGET_KIND);
        return true;
    } catch {
        return false;
    }
}

/** Sign-out, a lost entitlement, or no living bot: remove the pictures with the bot. */
export function clearWidgetArt(): void {
    if (Platform.OS !== 'ios') return;
    try {
        const meta = readWidgetArtMeta();
        const storage = new ExtensionStorage(ART_APP_GROUP);
        if (meta) for (const pose of meta.poses) storage.remove(frameKey(meta.key, pose));
        storage.remove(WIDGET_ART_META_KEY);
    } catch { /* best-effort */ }
}
