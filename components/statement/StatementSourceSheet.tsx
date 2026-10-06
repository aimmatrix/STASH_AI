// components/statement/StatementSourceSheet.tsx
//
// "Where is your statement?" — the one question behind the single
// "Add statement" button on the Money Scan screen. Three doors (a file,
// photos, the camera); a door that can take nothing more is left out rather
// than shown disabled.
//
// In-tree via ScreenOverlay, never a transparent native Modal (see
// components/ScreenOverlay.tsx for the orphaned-window freeze this avoids).
// Mount it as a direct child of the screen root, outside any ScrollView.

import { Camera, ChevronRight, FileText, Image as ImageIcon } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable } from '../Pressable';
import { ScreenOverlay } from '../ScreenOverlay';
import { Text } from '../Text';
import { translateUiString } from '../../lib/i18n/translationStore';
import type { AddableSources } from '../../lib/statementBatch';

interface Props {
    visible: boolean;
    onClose: () => void;
    sources: AddableSources;
    onPickFile: () => void;
    onPickLibrary: () => void;
    onTakePhoto: () => void;
}

interface RowProps {
    icon: React.ReactNode;
    title: string;
    subtitle: string;
    onPress: () => void;
    testID: string;
    last?: boolean;
}

function Row({ icon, title, subtitle, onPress, testID, last }: RowProps) {
    return (
        <Pressable
            style={[styles.row, !last && styles.rowDivider]}
            onPress={onPress}
            testID={testID}
            accessibilityRole="button"
            accessibilityLabel={translateUiString(title)}
        >
            <View style={styles.rowIcon}>{icon}</View>
            <View style={styles.rowText}>
                <Text style={styles.rowTitle}>{title}</Text>
                <Text style={styles.rowSubtitle}>{subtitle}</Text>
            </View>
            <ChevronRight color="#9CA3AF" size={20} />
        </Pressable>
    );
}

export function StatementSourceSheet({ visible, onClose, sources, onPickFile, onPickLibrary, onTakePhoto }: Props) {
    // Close first, then open the picker: two things on screen at once is how a
    // tap lands on the wrong layer.
    const choose = (action: () => void) => () => {
        onClose();
        action();
    };

    const rows: { key: string; node: (last: boolean) => React.ReactNode }[] = [];
    if (sources.file) {
        rows.push({
            key: 'file',
            node: (last) => (
                <Row
                    key="file"
                    testID="statement-source-file"
                    icon={<FileText color="#10B981" size={22} />}
                    title="A file"
                    subtitle="PDF or CSV from Files"
                    onPress={choose(onPickFile)}
                    last={last}
                />
            ),
        });
    }
    if (sources.library) {
        rows.push({
            key: 'library',
            node: (last) => (
                <Row
                    key="library"
                    testID="statement-source-photos"
                    icon={<ImageIcon color="#10B981" size={22} />}
                    title="Photos"
                    subtitle="Screenshots or pictures of a statement"
                    onPress={choose(onPickLibrary)}
                    last={last}
                />
            ),
        });
    }
    if (sources.camera) {
        rows.push({
            key: 'camera',
            node: (last) => (
                <Row
                    key="camera"
                    testID="statement-source-camera"
                    icon={<Camera color="#10B981" size={22} />}
                    title="Take a photo"
                    subtitle="Of a paper statement"
                    onPress={choose(onTakePhoto)}
                    last={last}
                />
            ),
        });
    }

    return (
        <ScreenOverlay
            visible={visible}
            onRequestClose={onClose}
            animationType="fade"
            testID="statement-source-sheet"
        >
            <Pressable
                style={styles.backdrop}
                onPress={onClose}
                testID="statement-source-backdrop"
                accessibilityLabel={translateUiString('Cancel')}
            >
                {/* Swallow taps inside the sheet so they don't dismiss it. */}
                <Pressable style={styles.sheet} onPress={() => { }}>
                    <View style={styles.grabber} />
                    <Text style={styles.title}>Where is your statement?</Text>
                    {rows.map((row, i) => row.node(i === rows.length - 1))}
                    <Pressable
                        style={styles.cancel}
                        onPress={onClose}
                        testID="statement-source-cancel"
                        accessibilityRole="button"
                    >
                        <Text style={styles.cancelText}>Cancel</Text>
                    </Pressable>
                </Pressable>
            </Pressable>
        </ScreenOverlay>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.62)',
        justifyContent: 'flex-end',
    },
    sheet: {
        backgroundColor: '#1F2937',
        borderTopLeftRadius: 22,
        borderTopRightRadius: 22,
        paddingHorizontal: 20,
        paddingTop: 12,
        // Fixed, like BankNameSheet: the overlay already stops above the tab
        // bar / home indicator at every mount of this screen.
        paddingBottom: 32,
    },
    grabber: {
        alignSelf: 'center',
        width: 40,
        height: 5,
        borderRadius: 3,
        backgroundColor: '#4B5563',
        marginBottom: 18,
    },
    title: {
        fontSize: 20,
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        marginBottom: 8,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        minHeight: 68,
    },
    rowDivider: {
        borderBottomWidth: 1,
        borderBottomColor: '#374151',
    },
    rowIcon: {
        width: 44,
        height: 44,
        borderRadius: 12,
        backgroundColor: 'rgba(16, 185, 129, 0.14)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    rowText: {
        flex: 1,
        gap: 2,
    },
    rowTitle: {
        fontSize: 17,
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
    },
    rowSubtitle: {
        fontSize: 14,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    cancel: {
        marginTop: 12,
        height: 52,
        borderRadius: 14,
        backgroundColor: '#374151',
        alignItems: 'center',
        justifyContent: 'center',
    },
    cancelText: {
        fontSize: 17,
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
    },
});
