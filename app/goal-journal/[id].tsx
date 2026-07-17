// app/goal-journal/[id].tsx
// SHARED journal for the whole group — one row per goal in `goal_journals`.
// Any member (owner or contributor) can read, add, and remove blocks. The
// `user_id` column tracks the last editor (informational only). Realtime
// subscription lets peers see each other's edits live.
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ChevronLeft, List, ListOrdered, Paperclip, Plus, Trash2, Type as TypeIcon } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { TextInput } from '../../components/TextInput';
import { Text } from '../../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabase';
import {
    deleteJournalAttachment,
    pickJournalFile,
    pickJournalImage,
    uploadJournalAttachment,
    type JournalAttachment,
} from '../../lib/journalAttachments';
import { JournalAttachmentBlock } from '../../components/journal/JournalAttachmentBlock';

type BlockType = 'text' | 'bullet' | 'numbered' | 'file';
interface Block {
    id: string;          // client-side stable id for React keying
    type: BlockType;
    content: string;     // text body, or (for a `file` block) an optional label/caption
    attachment?: JournalAttachment; // present only on `file` blocks
}

const newId = () => `b-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

// Defensively normalize a persisted attachment descriptor (it travels through
// jsonb + realtime, so trust nothing). Returns null if it isn't a usable file ref.
const normalizeAttachment = (raw: unknown): JournalAttachment | null => {
    if (!raw || typeof raw !== 'object') return null;
    const a = raw as Record<string, unknown>;
    if (typeof a.path !== 'string' || !a.path) return null;
    return {
        path: a.path,
        type: a.type === 'image' ? 'image' : 'file',
        name: typeof a.name === 'string' ? a.name : null,
        mime: typeof a.mime === 'string' ? a.mime : null,
        size: typeof a.size === 'number' ? a.size : null,
        width: typeof a.width === 'number' ? a.width : null,
        height: typeof a.height === 'number' ? a.height : null,
    };
};

const DEFAULT_BLOCKS: Block[] = [{ id: newId(), type: 'text', content: '' }];

export default function GoalJournalScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const goalId = (id as string) || '';
    const router = useRouter();
    const { user } = useAuth();

    const [goalName, setGoalName] = useState<string>('Journal');
    const [blocks, setBlocks] = useState<Block[]>(DEFAULT_BLOCKS);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [uploading, setUploading] = useState(false);
    const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        if (!goalId) return;
        supabase
            .from('goals')
            .select('name')
            .eq('id', goalId)
            .maybeSingle()
            .then(({ data }: { data: { name?: string } | null }) =>
                setGoalName((data?.name as string) ? `${data!.name} — Journal` : 'Journal'),
            );
    }, [goalId]);

    // Track who edited last so we can ignore our own realtime echoes
    // (the upsert returns no payload to suppress, so we rely on a local
    // "last write" timestamp + sender id check from the realtime payload).
    const lastWriteAtRef = useRef<number>(0);

    const applyRowToState = useCallback((row: { blocks?: unknown } | null) => {
        if (!row?.blocks) {
            setBlocks(DEFAULT_BLOCKS);
            return;
        }
        const raw = (row.blocks ?? []) as { id?: string; type?: string; content?: string; attachment?: unknown }[];
        const normalized: Block[] = raw.map((b) => {
            const att = normalizeAttachment(b?.attachment);
            const type: BlockType =
                b?.type === 'file' && att
                    ? 'file'
                    : b?.type === 'bullet' || b?.type === 'numbered'
                      ? b.type
                      : 'text';
            return {
                id: typeof b?.id === 'string' && b.id ? b.id : newId(),
                type,
                content: typeof b?.content === 'string' ? b.content : '',
                ...(type === 'file' && att ? { attachment: att } : {}),
            };
        });
        setBlocks(normalized.length > 0 ? normalized : DEFAULT_BLOCKS);
    }, []);

    // Load existing journal row (one per goal, shared across members).
    useEffect(() => {
        if (!goalId || !user) return;
        let alive = true;
        (async () => {
            setLoading(true);
            const { data, error } = await supabase
                .from('goal_journals')
                .select('blocks, updated_at, user_id')
                .eq('goal_id', goalId)
                .maybeSingle();
            if (!alive) return;
            if (error) {
                Alert.alert('Could not load journal', error.message);
            } else {
                applyRowToState(data as { blocks?: unknown } | null);
            }
            setLoading(false);
        })();
        return () => {
            alive = false;
        };
    }, [goalId, user, applyRowToState]);

    // Realtime — when ANY member edits the journal, refresh.
    // Ignore echoes from our own writes within a small window so we don't
    // fight the user's cursor while they're typing.
    useEffect(() => {
        if (!goalId) return;
        const channel = supabase
            .channel(`goal-journal-${goalId}`)
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'goal_journals', filter: `goal_id=eq.${goalId}` },
                (payload: any) => {
                    const row = (payload?.new ?? null) as { blocks?: unknown; user_id?: string; updated_at?: string } | null;
                    if (!row) return;
                    // Suppress our own echo for ~1.5s after we wrote.
                    if (row.user_id && user?.id && row.user_id === user.id) {
                        if (Date.now() - lastWriteAtRef.current < 1500) return;
                    }
                    applyRowToState(row);
                },
            )
            .subscribe();
        return () => {
            supabase.removeChannel(channel);
        };
    }, [goalId, user?.id, applyRowToState]);

    // Debounced auto-save. Uses `goal_id` as the ON CONFLICT target (the
    // table now has UNIQUE (goal_id) — one shared journal per goal).
    const persist = useCallback(
        async (next: Block[]) => {
            if (!goalId || !user) return;
            setSaving(true);
            lastWriteAtRef.current = Date.now();
            const { error } = await supabase
                .from('goal_journals')
                .upsert(
                    {
                        user_id: user.id,    // last-editor pointer
                        goal_id: goalId,
                        blocks: next as unknown as object,
                    },
                    { onConflict: 'goal_id' },
                );
            setSaving(false);
            if (error) {
                Alert.alert('Could not save journal', error.message);
            }
        },
        [goalId, user],
    );

    const scheduleSave = useCallback(
        (next: Block[]) => {
            if (saveTimer.current) clearTimeout(saveTimer.current);
            saveTimer.current = setTimeout(() => {
                void persist(next);
            }, 600);
        },
        [persist],
    );

    const updateBlock = (idx: number, patch: Partial<Block>) => {
        setBlocks((prev) => {
            const next = prev.map((b, i) => (i === idx ? { ...b, ...patch } : b));
            scheduleSave(next);
            return next;
        });
    };

    const removeBlock = (idx: number) => {
        setBlocks((prev) => {
            const removed = prev[idx];
            // Best-effort: scrub the storage object when its block is deleted so
            // we don't accrue orphaned files. RLS allows the uploader to remove.
            if (removed?.type === 'file' && removed.attachment?.path) {
                void deleteJournalAttachment(removed.attachment.path);
            }
            const next = prev.filter((_, i) => i !== idx);
            const safe = next.length === 0 ? DEFAULT_BLOCKS : next;
            scheduleSave(safe);
            return safe;
        });
    };

    const addBlock = (type: 'text' | 'bullet' | 'numbered') => {
        setBlocks((prev) => {
            const next = [...prev, { id: newId(), type, content: '' }];
            scheduleSave(next);
            return next;
        });
    };

    // Pick → upload → append a `file` block. Used for photos and documents
    // (flight tickets, booking confirmations, PDFs). The descriptor is stored
    // inline on the block so it persists in the existing `blocks` jsonb.
    const addAttachment = async (kind: 'image' | 'file') => {
        if (!goalId) return;
        try {
            const file = kind === 'image' ? await pickJournalImage() : await pickJournalFile();
            if (!file) return;
            setUploading(true);
            const attachment = await uploadJournalAttachment(goalId, file);
            let nextBlocks: Block[] = [];
            setBlocks((prev) => {
                const next: Block[] = [...prev, { id: newId(), type: 'file', content: '', attachment }];
                nextBlocks = next;
                return next;
            });
            // Don't rely on the 600ms debounce here: a realtime echo from
            // another member can replace `blocks` (dropping this attachment)
            // before the timer fires, orphaning the uploaded storage object.
            // Cancel any pending debounced save and persist immediately so the
            // attachment reaches the DB before any echo can clobber it.
            // (persist sets lastWriteAtRef itself, which suppresses our echo.)
            if (saveTimer.current) clearTimeout(saveTimer.current);
            await persist(nextBlocks);
        } catch (e) {
            Alert.alert("Couldn't attach", e instanceof Error ? e.message : 'Please try again.');
        } finally {
            setUploading(false);
        }
    };

    const handleAttachPress = () => {
        if (uploading) return;
        Alert.alert(
            'Add to journal',
            'Save a photo or a document — flight tickets, booking confirmations, PDFs.',
            [
                { text: 'Photo', onPress: () => void addAttachment('image') },
                { text: 'Document', onPress: () => void addAttachment('file') },
                { text: 'Cancel', style: 'cancel' },
            ],
        );
    };

    const numberedIndices = useMemo(() => {
        // Compute a 1-based ordinal for each `numbered` block scoped to its
        // contiguous run so deleting/inserting renumbers the way users expect.
        const out: Record<string, number> = {};
        let counter = 0;
        let prevType: BlockType | null = null;
        for (const b of blocks) {
            if (b.type === 'numbered') {
                if (prevType !== 'numbered') counter = 0;
                counter += 1;
                out[b.id] = counter;
            }
            prevType = b.type;
        }
        return out;
    }, [blocks]);

    if (!goalId) {
        return (
            <SafeAreaView style={styles.safe} edges={['top']}>
                <Text style={{ color: '#9CA3AF', padding: 16 }}>No goal selected.</Text>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.safe} edges={['top']}>
            <View style={styles.header}>
                <Pressable
                    accessibilityRole="button"
                    onPress={() => router.back()}
                    style={styles.headerBtn}
                >
                    <ChevronLeft size={22} color="#F9FAFB" />
                </Pressable>
                <Text style={styles.headerTitle} numberOfLines={1}>
                    {goalName}
                </Text>
                <View style={{ width: 40, alignItems: 'flex-end' }}>
                    {saving || uploading ? <ActivityIndicator size="small" color="#10B981" /> : null}
                </View>
            </View>

            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                style={{ flex: 1 }}
            >
                {loading ? (
                    <View style={styles.loading}>
                        <ActivityIndicator color="#9CA3AF" />
                    </View>
                ) : (
                    <ScrollView
                        contentContainerStyle={styles.scroll}
                        keyboardShouldPersistTaps="handled"
                    >
                        {blocks.map((block, idx) =>
                            block.type === 'file' && block.attachment ? (
                                <View key={block.id} style={styles.fileBlockRow}>
                                    <View style={styles.fileBlockBody}>
                                        <JournalAttachmentBlock attachment={block.attachment} />
                                        <TextInput
                                            value={block.content}
                                            onChangeText={(t) => updateBlock(idx, { content: t })}
                                            placeholder="Add a label (e.g. Flight ticket, Hotel booking)…"
                                            placeholderTextColor="#4B5563"
                                            style={styles.caption}
                                            testID={`journal-caption-${idx}`}
                                        />
                                    </View>
                                    <Pressable
                                        accessibilityRole="button"
                                        accessibilityLabel="Delete attachment"
                                        onPress={() => removeBlock(idx)}
                                        style={styles.removeBtn}
                                        testID={`journal-remove-${idx}`}
                                    >
                                        <Trash2 size={14} color="#6B7280" />
                                    </Pressable>
                                </View>
                            ) : (
                                <View key={block.id} style={styles.blockRow}>
                                    {block.type === 'bullet' ? (
                                        <Text style={styles.blockGlyph}>•</Text>
                                    ) : block.type === 'numbered' ? (
                                        <Text style={styles.blockGlyph}>{numberedIndices[block.id] ?? 1}.</Text>
                                    ) : null}
                                    <TextInput
                                        value={block.content}
                                        onChangeText={(t) => updateBlock(idx, { content: t })}
                                        placeholder={
                                            block.type === 'text'
                                                ? 'Write down an idea, plan, anything…'
                                                : block.type === 'bullet'
                                                  ? 'List item'
                                                  : 'Step'
                                        }
                                        placeholderTextColor="#4B5563"
                                        style={[
                                            styles.input,
                                            block.type !== 'text' && styles.inputList,
                                        ]}
                                        multiline
                                        testID={`journal-input-${idx}`}
                                    />
                                    <Pressable
                                        accessibilityRole="button"
                                        accessibilityLabel="Delete block"
                                        onPress={() => removeBlock(idx)}
                                        style={styles.removeBtn}
                                        testID={`journal-remove-${idx}`}
                                    >
                                        <Trash2 size={14} color="#6B7280" />
                                    </Pressable>
                                </View>
                            ),
                        )}
                    </ScrollView>
                )}

                <View style={styles.toolbar}>
                    <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.toolScroll}
                        style={styles.toolScrollView}
                        keyboardShouldPersistTaps="handled"
                    >
                        <Pressable
                            style={styles.toolBtn}
                            onPress={() => addBlock('text')}
                            accessibilityLabel="Add paragraph"
                            testID="journal-add-text"
                        >
                            <TypeIcon size={16} color="#F9FAFB" />
                            <Text style={styles.toolLabel}>Text</Text>
                        </Pressable>
                        <Pressable
                            style={styles.toolBtn}
                            onPress={() => addBlock('bullet')}
                            accessibilityLabel="Add bullet"
                            testID="journal-add-bullet"
                        >
                            <List size={16} color="#F9FAFB" />
                            <Text style={styles.toolLabel}>Bullet</Text>
                        </Pressable>
                        <Pressable
                            style={styles.toolBtn}
                            onPress={() => addBlock('numbered')}
                            accessibilityLabel="Add numbered item"
                            testID="journal-add-numbered"
                        >
                            <ListOrdered size={16} color="#F9FAFB" />
                            <Text style={styles.toolLabel}>Numbered</Text>
                        </Pressable>
                    </ScrollView>
                    <Pressable
                        style={[styles.toolBtn, styles.toolAttach]}
                        onPress={handleAttachPress}
                        disabled={uploading}
                        accessibilityLabel="Attach photo or document"
                        testID="journal-add-attachment"
                    >
                        <Paperclip size={16} color="#10B981" />
                        <Text style={[styles.toolLabel, { color: '#10B981' }]}>Attach</Text>
                    </Pressable>
                    <Pressable
                        style={[styles.toolBtn, styles.toolPrimary]}
                        onPress={() => persist(blocks)}
                        accessibilityLabel="Save now"
                        testID="journal-save-now"
                    >
                        <Plus size={16} color="#0B0F19" />
                        <Text style={[styles.toolLabel, { color: '#0B0F19' }]}>Save</Text>
                    </Pressable>
                </View>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: '#0B0F19' },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: '#1F2937',
    },
    headerBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    headerTitle: { color: '#F9FAFB', fontSize: 17, fontWeight: '600', flex: 1, textAlign: 'center' },
    loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    scroll: { padding: 16, paddingBottom: 40, gap: 4 },
    blockRow: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 2 },
    fileBlockRow: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 8, gap: 6 },
    fileBlockBody: { flex: 1, gap: 6 },
    caption: {
        color: '#9CA3AF',
        fontSize: 13,
        paddingVertical: 2,
        paddingHorizontal: 2,
    },
    blockGlyph: {
        color: '#10B981',
        fontSize: 16,
        fontFamily: 'Inter_600SemiBold',
        width: 22,
        paddingTop: 8,
    },
    input: {
        flex: 1,
        color: '#F9FAFB',
        fontSize: 16,
        lineHeight: 24,
        paddingVertical: 4,
        paddingHorizontal: 4,
    },
    inputList: {
        fontSize: 15,
    },
    removeBtn: {
        width: 28,
        height: 28,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: 0.7,
    },
    toolbar: {
        flexDirection: 'row',
        paddingHorizontal: 12,
        paddingVertical: 8,
        paddingBottom: Platform.OS === 'ios' ? 12 : 8,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: '#1F2937',
        backgroundColor: '#0B0F19',
        gap: 8,
        alignItems: 'center',
    },
    toolBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderRadius: 10,
        backgroundColor: '#1F2937',
    },
    toolPrimary: { backgroundColor: '#10B981' },
    toolAttach: { borderWidth: 1, borderColor: '#10B981', backgroundColor: '#11271F' },
    toolScrollView: { flexGrow: 0, flexShrink: 1 },
    toolScroll: { gap: 8, alignItems: 'center', paddingRight: 4 },
    toolLabel: { color: '#F9FAFB', fontSize: 13, fontFamily: 'Inter_600SemiBold' },
});
