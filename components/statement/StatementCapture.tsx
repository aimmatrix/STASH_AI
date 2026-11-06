// components/statement/StatementCapture.tsx
//
// The capture half of the Money Scan screen: one door for PDF, CSV and photos.
//
//   nothing staged → a calm start (one picture, one button: "Add statement")
//   something staged → one list (files and photos together), one account
//                      question, one button: "Read my statement"
//
// Presentational only. BankImportScreen owns the pickers, the batch and the
// analysis; this renders them. Design bar: docs/design/PRINCIPLES.md.

import { FileSpreadsheet, FileText, Image as ImageIcon, Lock, Plus, X } from 'lucide-react-native';
import { isWhiteTheme, keepColors } from '../../lib/theme/applyTheme';
import { WHITE_INK } from '../../lib/theme/themeColors';
import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { fillTokens, translateUiString } from '../../lib/i18n/translationStore';
import { formatFileSize, statementFileKind, type AddableSources } from '../../lib/statementBatch';

export interface CaptureFile {
    name: string;
    size?: number | null;
}

export interface CapturePhoto {
    uri: string;
}

interface Props {
    files: CaptureFile[];
    photos: CapturePhoto[];
    sources: AddableSources;
    /** Opens the "Where is your statement?" sheet. */
    onAdd: () => void;
    onRemoveFile: (index: number) => void;
    onRemovePhoto: (index: number) => void;
    /** The one account question for the whole batch (null when signed out). */
    accountSlot: React.ReactNode;
    onRead: () => void;
}

const KIND_LABEL = { pdf: 'PDF', csv: 'CSV', text: 'Text' } as const;

function FileRow({ file, onRemove }: { file: CaptureFile; onRemove: () => void }) {
    const kind = statementFileKind(file.name);
    const size = formatFileSize(file.size);
    const Icon = kind === 'csv' ? FileSpreadsheet : FileText;
    return (
        <View style={styles.row} testID="statement-file-row">
            <View style={styles.rowIcon}><Icon color="#10B981" size={20} /></View>
            <View style={styles.rowText}>
                <Text style={styles.rowTitle} numberOfLines={1} translate={false}>{file.name}</Text>
                <Text style={styles.rowSubtitle} translate={false}>
                    {size ? `${KIND_LABEL[kind]} · ${size}` : KIND_LABEL[kind]}
                </Text>
            </View>
            <Pressable
                style={styles.removeBtn}
                onPress={onRemove}
                accessibilityRole="button"
                accessibilityLabel={fillTokens(translateUiString('Remove {name}'), { '{name}': file.name })}
            >
                <X color="#9CA3AF" size={18} />
            </Pressable>
        </View>
    );
}

function PhotosRow({ photos, onRemove }: { photos: CapturePhoto[]; onRemove: (index: number) => void }) {
    const title = photos.length === 1
        ? translateUiString('1 photo')
        : fillTokens(translateUiString('{n} photos'), { '{n}': String(photos.length) });
    return (
        <View style={styles.photosCard} testID="statement-photos-row">
            <View style={styles.photosHead}>
                <View style={styles.rowIcon}><ImageIcon color="#10B981" size={20} /></View>
                <Text style={styles.rowTitle} translate={false}>{title}</Text>
            </View>
            <View style={styles.thumbRow}>
                {photos.map((photo, idx) => (
                    <View key={photo.uri} style={styles.thumbWrap}>
                        <Image source={{ uri: photo.uri }} style={styles.thumb} />
                        <Pressable
                            style={styles.thumbRemove}
                            onPress={() => onRemove(idx)}
                            hitSlop={10}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Remove screenshot')}
                        >
                            <X color="#FFFFFF" size={12} />
                        </Pressable>
                    </View>
                ))}
            </View>
        </View>
    );
}

/** Three tilted pages: a PDF, a CSV grid, a photo. Decoration — hidden from VoiceOver. */
function StartArt() {
    return (
        <View style={styles.art} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <View style={[styles.artCard, styles.artPdf, isWhiteTheme() && PDF_PAGE_WHITE]}>
                <Text style={[styles.artPdfLabel, isWhiteTheme() && { color: WHITE_INK }]} translate={false}>PDF</Text>
                <View style={[styles.artLine, { width: '70%', backgroundColor: isWhiteTheme() ? WHITE_INK : '#111827' }]} />
                {[100, 100, 80, 100, 60, 100].map((w, i) => (
                    <View key={i} style={[styles.artLine, { width: `${w}%` }]} />
                ))}
            </View>
            <View style={[styles.artCard, styles.artCsv]}>
                <Text style={styles.artCsvLabel} translate={false}>CSV</Text>
                {[0, 1, 2, 3, 4, 5].map((i) => <View key={i} style={styles.artRule} />)}
            </View>
            <View style={styles.artPhoto}>
                <ImageIcon color="#10B981" size={34} />
            </View>
        </View>
    );
}

export function StatementCapture({
    files, photos, sources, onAdd, onRemoveFile, onRemovePhoto, accountSlot, onRead,
}: Props) {
    const staged = files.length + photos.length > 0;

    if (!staged) {
        return (
            <View style={styles.start}>
                <StartArt />
                <Text style={styles.startLine}>PDF, CSV or photos of your statement.</Text>
                <Pressable
                    style={styles.primary}
                    onPress={onAdd}
                    testID="statement-add"
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Add statement')}
                >
                    <Text style={styles.primaryText}>Add statement</Text>
                </Pressable>
                <View style={styles.privacy}>
                    <Lock color="#10B981" size={14} />
                    <Text style={styles.privacyText}>Read in memory, never stored.</Text>
                </View>
            </View>
        );
    }

    return (
        <View>
            <View style={styles.list}>
                {files.map((file, idx) => (
                    <FileRow key={file.name} file={file} onRemove={() => onRemoveFile(idx)} />
                ))}
                {photos.length > 0 ? <PhotosRow photos={photos} onRemove={onRemovePhoto} /> : null}
            </View>

            {sources.any ? (
                <Pressable
                    style={styles.addMore}
                    onPress={onAdd}
                    testID="statement-add-more"
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Add more')}
                >
                    <Plus color="#10B981" size={18} />
                    <Text style={styles.addMoreText}>Add more</Text>
                </Pressable>
            ) : null}

            {accountSlot ? <View style={styles.account}>{accountSlot}</View> : null}

            <Pressable
                style={styles.primary}
                onPress={onRead}
                testID="statement-read"
                accessibilityRole="button"
                accessibilityLabel={translateUiString('Read my statement')}
            >
                <Text style={styles.primaryText}>Read my statement</Text>
            </Pressable>
            <View style={styles.privacy}>
                <Lock color="#10B981" size={14} />
                <Text style={styles.privacyText}>Read in memory, never stored.</Text>
            </View>
        </View>
    );
}

// A sheet of paper, not a black slab.
const PDF_PAGE_WHITE = keepColors({ backgroundColor: '#FFFFFE', borderWidth: 1, borderColor: '#E8E8EA' });

const styles = StyleSheet.create({
    start: {
        paddingTop: 8,
    },
    art: {
        alignSelf: 'center',
        width: 300,
        height: 250,
        marginBottom: 20,
    },
    artCard: {
        position: 'absolute',
        borderRadius: 10,
        padding: 14,
        gap: 9,
        shadowColor: '#000000',
        shadowOpacity: 0.35,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 6 },
    },
    artPdf: {
        left: 14,
        top: 28,
        width: 150,
        height: 190,
        backgroundColor: '#F9FAFB',
        transform: [{ rotate: '-8deg' }],
    },
    artPdfLabel: {
        fontSize: 13,
        color: '#111827',
        fontFamily: 'Inter_700Bold',
    },
    artLine: {
        height: 6,
        borderRadius: 3,
        backgroundColor: '#D1D5DB',
    },
    artCsv: {
        right: 8,
        top: 6,
        width: 150,
        height: 170,
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: '#374151',
        transform: [{ rotate: '7deg' }],
    },
    artCsvLabel: {
        fontSize: 13,
        color: '#10B981',
        fontFamily: 'Inter_700Bold',
    },
    artRule: {
        height: 1,
        backgroundColor: '#374151',
    },
    artPhoto: {
        position: 'absolute',
        right: 44,
        bottom: 0,
        width: 92,
        height: 120,
        borderRadius: 14,
        borderWidth: 2,
        borderColor: '#10B981',
        backgroundColor: '#111827',
        alignItems: 'center',
        justifyContent: 'center',
        transform: [{ rotate: '-3deg' }],
    },
    startLine: {
        fontSize: 16,
        lineHeight: 23,
        color: '#9CA3AF',
        textAlign: 'center',
        fontFamily: 'Inter_400Regular',
        marginBottom: 20,
    },
    primary: {
        height: 56,
        borderRadius: 14,
        backgroundColor: '#10B981',
        alignItems: 'center',
        justifyContent: 'center',
    },
    primaryText: {
        fontSize: 17,
        color: '#000000',
        fontFamily: 'Inter_700Bold',
    },
    privacy: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        marginTop: 16,
    },
    privacyText: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    list: {
        gap: 10,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 68,
        paddingVertical: 12,
        paddingLeft: 14,
        paddingRight: 4,
        backgroundColor: '#1F2937',
        borderRadius: 14,
    },
    rowIcon: {
        width: 40,
        height: 40,
        borderRadius: 10,
        backgroundColor: 'rgba(16, 185, 129, 0.14)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    rowText: {
        flex: 1,
        minWidth: 0,
        gap: 2,
    },
    rowTitle: {
        fontSize: 16,
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
    },
    rowSubtitle: {
        fontSize: 14,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    removeBtn: {
        width: 44,
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
    },
    photosCard: {
        backgroundColor: '#1F2937',
        borderRadius: 14,
        padding: 14,
        gap: 12,
    },
    photosHead: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    // Wraps rather than scrolling horizontally — a nested horizontal
    // ScrollView inside the screen's vertical one swallows drags.
    thumbRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    thumbWrap: {
        width: 64,
        height: 64,
    },
    thumb: {
        width: 64,
        height: 64,
        borderRadius: 10,
        backgroundColor: '#374151',
    },
    thumbRemove: {
        position: 'absolute',
        top: -6,
        right: -6,
        width: 22,
        height: 22,
        borderRadius: 11,
        backgroundColor: '#111827',
        borderWidth: 1,
        borderColor: '#4B5563',
        alignItems: 'center',
        justifyContent: 'center',
    },
    addMore: {
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        minHeight: 48,
        paddingHorizontal: 4,
        marginTop: 4,
    },
    addMoreText: {
        fontSize: 16,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    account: {
        marginTop: 12,
        marginBottom: 16,
    },
});
