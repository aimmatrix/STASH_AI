// Renders one journal `file` block's attachment: an image thumbnail (tap →
// full-screen viewer) or a document chip (tap → open in the system viewer).
// Files live in the PRIVATE goal-journal-attachments bucket, so each resolves a
// short-lived signed URL (cached in lib/journalAttachments).
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Linking, Modal, StyleSheet, View } from 'react-native';
import { Pressable } from '../Pressable';
import { FileText, X } from 'lucide-react-native';
import { Text } from '../Text';
import { getSignedJournalUrl, type JournalAttachment } from '../../lib/journalAttachments';

function formatBytes(n?: number | null): string {
    if (!n || n <= 0) return '';
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function JournalAttachmentBlock({ attachment }: { attachment: JournalAttachment }) {
    const [url, setUrl] = useState<string | null>(null);
    const [viewerOpen, setViewerOpen] = useState(false);

    useEffect(() => {
        let alive = true;
        getSignedJournalUrl(attachment.path).then((u) => {
            if (alive) setUrl(u);
        });
        return () => {
            alive = false;
        };
    }, [attachment.path]);

    const isImage = attachment.type === 'image';

    if (isImage) {
        const ratio = attachment.width && attachment.height ? attachment.width / attachment.height : 4 / 3;
        const W = 200;
        const H = Math.max(120, Math.min(W / ratio, 280));
        return (
            <>
                <Pressable
                    onPress={() => url && setViewerOpen(true)}
                    style={[styles.imgWrap, { width: W, height: H }]}
                    accessibilityRole="imagebutton"
                    accessibilityLabel={`Open image ${attachment.name ?? ''}`}
                    testID="journal-attachment-image"
                >
                    {url ? (
                        <Image source={{ uri: url }} style={styles.img} resizeMode="cover" />
                    ) : (
                        <ActivityIndicator color="#9CA3AF" />
                    )}
                </Pressable>

                <Modal
                    visible={viewerOpen}
                    transparent
                    animationType="fade"
                    onRequestClose={() => setViewerOpen(false)}
                >
                    <Pressable style={styles.viewerBackdrop} onPress={() => setViewerOpen(false)}>
                        <Pressable
                            style={styles.viewerClose}
                            onPress={() => setViewerOpen(false)}
                            hitSlop={12}
                            accessibilityRole="button"
                            accessibilityLabel="Close image"
                        >
                            <X size={26} color="#fff" />
                        </Pressable>
                        {url ? <Image source={{ uri: url }} style={styles.viewerImg} resizeMode="contain" /> : null}
                    </Pressable>
                </Modal>
            </>
        );
    }

    return (
        <Pressable
            onPress={() => url && Linking.openURL(url).catch(() => {})}
            style={styles.fileChip}
            accessibilityRole="button"
            accessibilityLabel={`Open document ${attachment.name ?? ''}`}
            testID="journal-attachment-file"
        >
            <View style={styles.fileIcon}>
                <FileText size={18} color="#10B981" />
            </View>
            <View style={{ flex: 1 }}>
                <Text style={styles.fileName} numberOfLines={1}>
                    {attachment.name || 'Document'}
                </Text>
                {attachment.size ? <Text style={styles.fileSize}>{formatBytes(attachment.size)}</Text> : null}
            </View>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    imgWrap: {
        borderRadius: 12,
        overflow: 'hidden',
        backgroundColor: '#111827',
        alignItems: 'center',
        justifyContent: 'center',
    },
    img: { width: '100%', height: '100%' },
    fileChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#111827',
        borderRadius: 12,
        padding: 10,
        flex: 1,
    },
    fileIcon: {
        width: 36,
        height: 36,
        borderRadius: 8,
        backgroundColor: '#1F2937',
        alignItems: 'center',
        justifyContent: 'center',
    },
    fileName: { color: '#F9FAFB', fontSize: 14, fontFamily: 'Inter_600SemiBold' },
    fileSize: { color: '#9CA3AF', fontSize: 11, marginTop: 1 },

    viewerBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.92)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    viewerImg: { width: '92%', height: '80%' },
    viewerClose: { position: 'absolute', top: 52, right: 20, zIndex: 2 },
});
