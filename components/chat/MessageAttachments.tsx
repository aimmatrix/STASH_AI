// Renders a message's uploaded attachments: image thumbnails (tap → full-screen
// viewer) and file chips (tap → open). Images live in a PRIVATE bucket, so each
// thumbnail resolves a short-lived signed URL (cached in lib/chatAttachments).
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Linking, Modal, StyleSheet, View } from 'react-native';
import { Pressable } from '../Pressable';
import { FileText, X } from 'lucide-react-native';
import { Text } from '../Text';
import { C, RADIUS } from './chatTokens';
import { getSignedChatUrl } from '../../lib/chatAttachments';
import type { ChatAttachment } from '../../hooks/useGoalChat';

// Returns [url, retry]. `retry` re-requests a signed URL bypassing the
// cache — call it from an Image's onError when the cached URL 404s/expired.
// Guarded to one retry per path so a persistently-broken attachment doesn't
// loop network requests forever.
function useSignedUrl(path: string): [string | null, () => void] {
    const [url, setUrl] = useState<string | null>(null);
    const retriedRef = useRef(false);

    useEffect(() => {
        let alive = true;
        retriedRef.current = false;
        getSignedChatUrl(path).then((u) => {
            if (alive) setUrl(u);
        });
        return () => {
            alive = false;
        };
    }, [path]);

    const retry = useCallback(() => {
        if (retriedRef.current) return;
        retriedRef.current = true;
        getSignedChatUrl(path, { forceRefresh: true }).then((u) => setUrl(u));
    }, [path]);

    return [url, retry];
}

function formatBytes(n?: number | null): string {
    if (!n || n <= 0) return '';
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function SignedImage({ att, onOpen }: { att: ChatAttachment; onOpen: (url: string) => void }) {
    const [url, retryUrl] = useSignedUrl(att.path);
    const ratio = att.width && att.height ? att.width / att.height : 4 / 3;
    const W = 220;
    const H = Math.max(120, Math.min(W / ratio, 300));
    return (
        <Pressable
            onPress={() => url && onOpen(url)}
            style={[styles.imgWrap, { width: W, height: H }]}
            accessibilityRole="imagebutton"
            accessibilityLabel="Open image"
        >
            {url ? (
                <Image source={{ uri: url }} style={styles.img} resizeMode="cover" onError={retryUrl} />
            ) : (
                <ActivityIndicator color={C.muted} />
            )}
        </Pressable>
    );
}

function FileChip({ att }: { att: ChatAttachment }) {
    const [url] = useSignedUrl(att.path);
    return (
        <Pressable
            onPress={() => url && Linking.openURL(url).catch(() => {})}
            style={styles.fileChip}
            accessibilityRole="button"
            accessibilityLabel={`Open file ${att.name ?? ''}`}
        >
            <View style={styles.fileIcon}>
                <FileText size={18} color={C.mint} />
            </View>
            <View style={{ flex: 1 }}>
                <Text style={styles.fileName} numberOfLines={1}>
                    {att.name || 'Attachment'}
                </Text>
                {att.size ? <Text style={styles.fileSize}>{formatBytes(att.size)}</Text> : null}
            </View>
        </Pressable>
    );
}

export function MessageAttachments({ attachments }: { attachments?: ChatAttachment[] | null }) {
    const [viewerUrl, setViewerUrl] = useState<string | null>(null);
    if (!attachments || attachments.length === 0) return null;

    const images = attachments.filter((a) => a.type === 'image');
    const files = attachments.filter((a) => a.type !== 'image');

    return (
        <View style={styles.wrap} testID="message-attachments">
            {images.map((a, i) => (
                <SignedImage key={`${a.path}-${i}`} att={a} onOpen={setViewerUrl} />
            ))}
            {files.map((a, i) => (
                <FileChip key={`${a.path}-${i}`} att={a} />
            ))}

            <Modal
                visible={!!viewerUrl}
                transparent
                animationType="fade"
                onRequestClose={() => setViewerUrl(null)}
            >
                <Pressable style={styles.viewerBackdrop} onPress={() => setViewerUrl(null)}>
                    <Pressable
                        style={styles.viewerClose}
                        onPress={() => setViewerUrl(null)}
                        hitSlop={12}
                        accessibilityRole="button"
                        accessibilityLabel="Close image"
                    >
                        <X size={26} color="#fff" />
                    </Pressable>
                    {viewerUrl ? (
                        <Image source={{ uri: viewerUrl }} style={styles.viewerImg} resizeMode="contain" />
                    ) : null}
                </Pressable>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: { gap: 6, marginTop: 6 },
    imgWrap: {
        borderRadius: RADIUS.card,
        overflow: 'hidden',
        backgroundColor: C.surfaceHigh,
        alignItems: 'center',
        justifyContent: 'center',
    },
    img: { width: '100%', height: '100%' },
    fileChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: C.surfaceHigh,
        borderRadius: 10,
        padding: 8,
        minWidth: 180,
        maxWidth: 240,
    },
    fileIcon: {
        width: 36,
        height: 36,
        borderRadius: 8,
        backgroundColor: C.surfaceHighest,
        alignItems: 'center',
        justifyContent: 'center',
    },
    fileName: { color: C.onSurface, fontSize: 14, fontWeight: '600' },
    fileSize: { color: C.muted, fontSize: 11, marginTop: 1 },

    viewerBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.92)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    viewerImg: { width: '92%', height: '80%' },
    viewerClose: { position: 'absolute', top: 52, right: 20, zIndex: 2 },
});
