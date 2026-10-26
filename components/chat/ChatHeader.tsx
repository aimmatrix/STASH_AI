// Rich group-chat header: back, goal emoji, title + savings-progress subtitle,
// and an overlapping member-avatar stack ("+N" overflow). A compact journal
// button is preserved (it is the screen's existing secondary action).
import { Image, StyleSheet, View } from 'react-native';
import { Pressable } from '../Pressable';
import { ChevronLeft, NotebookPen } from 'lucide-react-native';
import { Text } from '../Text';
import { C, MONO, RADIUS } from './chatTokens';
import { avatarColor, avatarInitial } from '../../lib/avatarColor';

export interface HeaderMember {
    id: string;
    uri?: string | null;
    label: string;
}

/** Saved / target for the header progress rail. Both formatted, e.g. "£2,480". */
export interface HeaderProgress {
    saved: string;
    target: string;
    /** 0–1. Clamped here so a goal that overshot its target can't overflow the rail. */
    fraction: number;
}

export function ChatHeader({
    emoji,
    title,
    subtitle,
    progress,
    members = [],
    memberCount,
    onBack,
    onOpenJournal,
    onPressMembers,
}: {
    emoji?: string | null;
    title: string;
    subtitle?: string | null;
    progress?: HeaderProgress | null;
    members?: HeaderMember[];
    memberCount?: number;
    /** Omitted when the chat sits beside the list (wide Chat tab): no back button. */
    onBack?: () => void;
    onOpenJournal?: () => void;
    onPressMembers?: () => void;
}) {
    const clamp01 = (n: number) => (isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);
    const shown = members.slice(0, 3);
    const total = memberCount ?? members.length;
    const extra = total - shown.length;

    return (
        <View style={styles.header}>
            {onBack ? (
                <Pressable
                    onPress={onBack}
                    style={styles.iconBtn}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Back"
                >
                    <ChevronLeft size={26} color={C.mint} />
                </Pressable>
            ) : null}

            <View style={styles.emojiAvatar}>
                <Text style={styles.emoji}>{emoji || '🎯'}</Text>
            </View>

            <View style={styles.titleCol}>
                <Text style={styles.title} numberOfLines={1}>
                    {title}
                </Text>
                {progress ? (
                    // The pot IS the subtitle: a hairline rail plus "saved of
                    // target". Every message in this room is about that number,
                    // so it stays on screen rather than living a tap away.
                    <View style={styles.progressRow} testID="header-progress">
                        <View style={styles.progressTrack}>
                            <View
                                style={[
                                    styles.progressFill,
                                    { width: `${Math.round(clamp01(progress.fraction) * 100)}%` },
                                ]}
                            />
                        </View>
                        <Text style={styles.progressLabel} numberOfLines={1}>
                            <Text style={styles.progressFigure}>{progress.saved}</Text> of{' '}
                            <Text style={styles.progressFigure}>{progress.target}</Text>
                        </Text>
                    </View>
                ) : subtitle ? (
                    <Text style={styles.subtitle} numberOfLines={1}>
                        {subtitle}
                    </Text>
                ) : null}
            </View>

            {onOpenJournal ? (
                <Pressable
                    onPress={onOpenJournal}
                    style={styles.iconBtn}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityLabel="Open journal"
                    testID="open-journal-btn"
                >
                    <NotebookPen size={20} color={C.muted} />
                </Pressable>
            ) : null}

            {shown.length > 0 ? (
                <Pressable
                    onPress={onPressMembers}
                    disabled={!onPressMembers}
                    style={styles.stack}
                    accessibilityRole="button"
                    accessibilityLabel={`View ${total} members`}
                    testID="member-stack"
                    hitSlop={6}
                >
                    {shown.map((m, i) => (
                        <View
                            key={m.id}
                            style={[styles.avatar, { marginLeft: i === 0 ? 0 : -10, zIndex: 10 - i }]}
                        >
                            {m.uri ? (
                                <Image source={{ uri: m.uri }} style={styles.avatarImg} accessibilityIgnoresInvertColors />
                            ) : (
                                <View style={[styles.avatarFallback, { backgroundColor: avatarColor(m.id) }]}>
                                    <Text style={styles.avatarInit}>{avatarInitial(m.label)}</Text>
                                </View>
                            )}
                        </View>
                    ))}
                    {extra > 0 ? (
                        <View style={[styles.avatar, styles.extra, { marginLeft: -10 }]}>
                            <Text style={styles.extraTxt}>+{extra}</Text>
                        </View>
                    ) : null}
                </Pressable>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 10,
        paddingTop: 6,
        paddingBottom: 12,
        backgroundColor: C.bg,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: C.hairline,
    },
    iconBtn: { width: 30, height: 36, alignItems: 'center', justifyContent: 'center' },
    emojiAvatar: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: C.surfaceHigh,
        alignItems: 'center',
        justifyContent: 'center',
    },
    emoji: { fontSize: 20, lineHeight: 24 },
    titleCol: { flex: 1, minWidth: 0 },
    title: { color: C.onSurface, fontSize: 17, fontWeight: '700', letterSpacing: -0.2 },
    subtitle: { color: C.muted, fontSize: 12, marginTop: 1 },

    progressRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
    // Shrinkable rather than the comp's fixed 104pt: this header also carries a
    // journal button, so on a narrow device the rail gives ground before the
    // figures do (the numbers are the part you actually read).
    progressTrack: {
        flex: 1,
        maxWidth: 104,
        minWidth: 40,
        height: 3,
        borderRadius: RADIUS.pill,
        backgroundColor: C.hairline,
        overflow: 'hidden',
    },
    progressFill: { height: '100%', borderRadius: RADIUS.pill, backgroundColor: C.userBubble },
    progressLabel: { color: C.muted, fontSize: 11, flexShrink: 0 },
    progressFigure: { fontFamily: MONO, color: C.muted, letterSpacing: -0.2 },

    stack: { flexDirection: 'row', alignItems: 'center' },
    avatar: {
        width: 30,
        height: 30,
        borderRadius: 15,
        borderWidth: 2,
        borderColor: C.bg,
        overflow: 'hidden',
        backgroundColor: C.surfaceHigh,
    },
    avatarImg: { width: '100%', height: '100%' },
    avatarFallback: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    avatarInit: { color: '#fff', fontSize: 11, fontWeight: '700' },
    extra: { alignItems: 'center', justifyContent: 'center', backgroundColor: C.surfaceHighest },
    extraTxt: { color: C.onSurface, fontSize: 11, fontWeight: '700' },
});
