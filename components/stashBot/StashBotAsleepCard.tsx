// Today, after Pro ends: the bot this account named at sign-up stays, asleep (botOnboarding
// flag; owner decision 26 Oct 2026). One small card: the flat bot with its eyes shut, its
// name, and one line, "Pro wakes it up.", which opens the paywall. Its name, colour and
// outfits are kept, and its 7-day clock is stopped while it sleeps
// (20261027120000_stash_bot_name_and_sleep.sql), so paying brings back the same bot.
//
// Shown only to someone who can't use Stash Bot now (canUseStashBot false, status known)
// and who named a bot on this phone (lib/stashBot/botIdentity.ts). One stash_pet_sleep per
// visit tells the server it is asleep and says whether it is still there: a bot that was
// gone before Pro ended shows nothing, and so does a server without that function. The flat drawing, not the 3D scene: the dashboard keeps
// no WebView (the mood card was removed on 22 Oct for taking a row for one line). Hidden
// while the free-Pro "has ended" banner is showing: one Pro message at a time.

import { useFocusEffect } from '@react-navigation/native';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { border, surface, text as textToken } from '../../constants/designTokens';
import { useAuth } from '../../context/AuthContext';
import { useAccess } from '../../context/accessValue';
import { useProStatus } from '../../context/ProStatusContext';
import { isBotOnboardingEnabled } from '../../lib/featureFlags';
import { fillTokens, translateUiString } from '../../lib/i18n/translationStore';
import { canUseStashBot } from '../../lib/stashBot/access';
import { persistBotIdentity, readBotName, rememberBotName } from '../../lib/stashBot/botIdentity';
import { setStashBotName, sleepStashPet } from '../../lib/stashPet/api';
import type { StashLook } from '../../lib/stashPet/catalog';
import { STASH_PET_DEMO } from '../../lib/stashPet/demoServer';
import { Pressable } from '../Pressable';
import { StashFlat } from '../stashPet/StashFlat';
import { Text } from '../Text';
import { useIsRtl } from '../onboarding/plan/ui/useIsRtl';

interface Sleeper { name: string; look: StashLook }

const flagOnNow = () => isBotOnboardingEnabled();

export function StashBotAsleepCard() {
    const { user } = useAuth();
    const { viewerIsPro, proStatusLoading, openPaywall } = useProStatus();
    const userId = user?.id ?? null;
    const locked = !proStatusLoading && !canUseStashBot({ isPro: viewerIsPro, proStatusLoading, isDemo: STASH_PET_DEMO });
    const show = flagOnNow() && !!userId && locked;
    const [sleeper, setSleeper] = useState<Sleeper | null>(null);
    const freeProEndedBanner = useAccess().phase === 'expired'; // components/access/AccessStatusBanner.tsx
    const Chevron = useIsRtl() ? ChevronLeft : ChevronRight;

    // A sign-up choice still waiting on this phone (offline when the plan saved) goes to the
    // account on any visit to Today, Pro or not. Nothing waiting = no call at all.
    const flagOn = isBotOnboardingEnabled();
    useFocusEffect(useCallback(() => {
        if (flagOn && userId) void persistBotIdentity(userId);
    }, [flagOn, userId]));

    useFocusEffect(useCallback(() => {
        if (!show || !userId) { setSleeper(null); return; }
        let alive = true;
        void (async () => {
            const cached = await readBotName(userId);
            if (!cached) return; // never named a bot on this phone: nothing to put to sleep
            const pet = await sleepStashPet();
            if (!alive) return;
            // No answer (no bot, offline, server not ready) or a bot that is gone: no card.
            if (!pet || pet.dead) { setSleeper(null); return; }
            const name = pet.name ?? cached;
            if (pet.name) void rememberBotName(userId, pet.name);
            // Named before the server could keep names: give it the one this phone kept.
            else void setStashBotName(cached);
            setSleeper({ name, look: pet.look });
        })();
        return () => { alive = false; };
    }, [show, userId]));

    // One Pro message at a time (P-G14, owner 27 Oct): while "Your free Pro has ended" is on
    // Today, it is the Pro message and the card stays out of sight. The bot is still put to
    // sleep above, so its 7-day clock stays stopped either way.
    if (!show || !sleeper || freeProEndedBanner) return null;
    const title = fillTokens(translateUiString('{name} is asleep'), { '{name}': sleeper.name });
    return (
        <Pressable
            onPress={() => openPaywall('stash_bot_asleep')}
            style={s.card}
            accessibilityRole="button"
            accessibilityLabel={`${title}. ${translateUiString('Pro wakes it up.')}`}
            testID="stash-bot-asleep-card"
        >
            <View style={s.bot} pointerEvents="none">
                <StashFlat look={sleeper.look} status={{ stage: 'baby', life: 'low', mood: 'happy' }} size={64} />
            </View>
            <View style={s.copy}>
                <Text style={s.title} translate={false} maxFontSizeMultiplier={1.8}>{title}</Text>
                <Text style={s.line} maxFontSizeMultiplier={1.8}>Pro wakes it up.</Text>
            </View>
            <Chevron size={20} color={textToken.muted} />
        </Pressable>
    );
}

const s = StyleSheet.create({
    card: {
        marginTop: 12, marginBottom: 4, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 20,
        borderWidth: 1, borderColor: border.hairline, backgroundColor: surface.card,
        flexDirection: 'row', alignItems: 'center', gap: 12,
    },
    bot: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center' },
    copy: { flex: 1, minWidth: 0, gap: 2 },
    title: { color: textToken.primary, fontSize: 16, lineHeight: 22, fontWeight: '700' },
    line: { color: textToken.secondary, fontSize: 14, lineHeight: 20 },
});
