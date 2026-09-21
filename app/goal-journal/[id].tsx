// app/goal-journal/[id].tsx
// SHARED journal for the whole group — one row per goal in `goal_journals`.
// Any member (owner or contributor) can read, add, and remove blocks. The
// `user_id` column tracks the last editor (informational only). Realtime
// subscription lets peers see each other's edits live.
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ChevronLeft, List, ListOrdered, Paperclip, Plus, Type as TypeIcon } from 'lucide-react-native';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { TextInput } from '../../components/TextInput';
import { Text } from '../../components/Text';
import { DeleteButton } from '../../components/ui/ActionButtons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import JournalSkeleton from '../../components/skeletons/JournalSkeleton';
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

// Normalize a persisted `blocks` jsonb (from a load, realtime payload, or a
// conflict re-fetch) into a clean Block[]. Trusts nothing — the array travels
// through jsonb + realtime.
function normalizeBlocksFromRow(row: { blocks?: unknown } | null): Block[] {
    if (!row?.blocks) return DEFAULT_BLOCKS;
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
    return normalized.length > 0 ? normalized : DEFAULT_BLOCKS;
}

// M5 conflict merge: another member wrote between our read and our save. Rebase
// our still-pending local changes onto the current server array so nobody's
// edits are lost. Rules:
//  • Server array is the base — this keeps blocks OTHER members added/edited.
//  • Blocks we edited/added this session (dirtyIds) override / are appended.
//  • Blocks we deleted this session (deletedIds) are NOT resurrected.
function mergeJournalBlocks(
    serverBlocks: Block[],
    localBlocks: Block[],
    dirtyIds: Set<string>,
    deletedIds: Set<string>,
): Block[] {
    const localById = new Map(localBlocks.map((b) => [b.id, b]));
    const serverIds = new Set(serverBlocks.map((b) => b.id));
    const result: Block[] = [];

    for (const sb of serverBlocks) {
        if (deletedIds.has(sb.id)) continue; // we deleted it locally — keep it gone
        if (dirtyIds.has(sb.id) && localById.has(sb.id)) {
            result.push(localById.get(sb.id)!); // our local edit wins
        } else {
            result.push(sb); // keep the server version (incl. other members' work)
        }
    }
    // Append blocks we added this session that the server hasn't seen yet.
    for (const lb of localBlocks) {
        if (dirtyIds.has(lb.id) && !serverIds.has(lb.id)) {
            result.push(lb);
        }
    }
    return result.length > 0 ? result : DEFAULT_BLOCKS;
}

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

    // M5 optimistic-concurrency state.
    //  • lastSeenUpdatedAtRef — the server `updated_at` we last observed (load,
    //    realtime, or a successful save). null = no server row known yet, so the
    //    first save takes the insert/upsert path. Used as the compare-and-swap
    //    token so a save only lands if the row hasn't changed under us.
    //  • dirty/deleted block-id sets — track this session's pending changes so a
    //    conflict can rebase them onto the current server array without losing
    //    a concurrent member's edits.
    const lastSeenUpdatedAtRef = useRef<string | null>(null);
    const dirtyBlockIdsRef = useRef<Set<string>>(new Set());
    const deletedBlockIdsRef = useRef<Set<string>>(new Set());
    // Always-current blocks snapshot so unmount / background flush can persist
    // the latest state without waiting on the debounce timer.
    const blocksRef = useRef<Block[]>(blocks);
    useEffect(() => {
        blocksRef.current = blocks;
    }, [blocks]);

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
        setBlocks(normalizeBlocksFromRow(row));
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
                // Seed the CAS token. null when no row exists yet → first save
                // takes the insert path.
                lastSeenUpdatedAtRef.current =
                    (data as { updated_at?: string } | null)?.updated_at ?? null;
                // Fresh load = no pending local changes to rebase.
                dirtyBlockIdsRef.current.clear();
                deletedBlockIdsRef.current.clear();
            }
            setLoading(false);
        })();
        return () => {
            alive = false;
        };
    }, [goalId, user, applyRowToState]);

    /**
     * Distinct per mounted instance, so two journal screens for one goal can
     * never collide on a single topic. supabase-js DEDUPES `channel()` BY
     * TOPIC: a second caller is handed the FIRST caller's RealtimeChannel, its
     * `.on()` bindings are appended to that shared object, and its
     * `.subscribe()` silently no-ops because the channel is no longer
     * `closed`. The server then ACKs the join with fewer bindings than the
     * client holds and realtime-js errors the whole channel ("mismatch between
     * server and client bindings"), so two screens meant NO realtime rather
     * than two — and the first to unmount called `removeChannel` on the shared
     * object, killing it for the screen still on display. Nothing stops this
     * route being pushed twice for one goal: `app/(tabs)/goals/[id].tsx` and
     * `app/goal-chat/[id].tsx` push it on a plain tap with no dedupe, so a
     * double tap mounts two screens for one id.
     */
    const journalChannelInstanceId = useId();

    // Realtime — when ANY member edits the journal, refresh.
    // Ignore echoes from our own writes within a small window so we don't
    // fight the user's cursor while they're typing.
    useEffect(() => {
        if (!goalId) return;
        const channel = supabase
            .channel(`goal-journal-${goalId}-${journalChannelInstanceId}`)
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'goal_journals', filter: `goal_id=eq.${goalId}` },
                (payload: any) => {
                    const row = (payload?.new ?? null) as { blocks?: unknown; user_id?: string; updated_at?: string } | null;
                    if (!row) return;
                    // Suppress our own echo for ~1.5s after we wrote. (Our own
                    // successful save already advanced lastSeenUpdatedAtRef to the
                    // returned value, so there's nothing to reconcile here.)
                    if (row.user_id && user?.id && row.user_id === user.id) {
                        if (Date.now() - lastWriteAtRef.current < 1500) return;
                    }
                    // A peer's write is now the server truth — adopt its
                    // updated_at as our CAS token so our next save rebases onto it
                    // instead of failing the compare-and-swap.
                    if (row.updated_at) {
                        lastSeenUpdatedAtRef.current = row.updated_at;
                    }
                    applyRowToState(row);
                },
            )
            // Without a status callback the failure above is completely
            // invisible: nothing throws, nothing logs, peers' edits just stop
            // arriving. Cheap insurance against the next version of this bug.
            .subscribe((status) => {
                if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
                    console.warn(`[goal-journal] realtime ${status} for goal ${goalId}`);
                }
            });
        return () => {
            supabase.removeChannel(channel);
        };
    }, [goalId, user?.id, applyRowToState, journalChannelInstanceId]);

    // Debounced auto-save with optimistic concurrency (M5). A blind upsert on
    // goal_id was last-write-wins: two members editing at once silently lost
    // each other's changes. Now every save is a compare-and-swap on the row's
    // updated_at; a conflict rebases the pending local changes onto the current
    // server array and retries once. Returns success so callers (attachment
    // upload) can react to a failed save.
    const persist = useCallback(
        async (next: Block[], opts: { silent?: boolean } = {}): Promise<boolean> => {
            if (!goalId || !user) return false;
            const alertFail = (message: string) => {
                if (!opts.silent) Alert.alert('Could not save journal', message);
            };
            setSaving(true);
            lastWriteAtRef.current = Date.now();
            // Snapshot the pending-change sets for THIS save. Edits the user
            // makes while the save is in flight keep their flags for the next.
            const dirtySnapshot = new Set(dirtyBlockIdsRef.current);
            const deletedSnapshot = new Set(deletedBlockIdsRef.current);
            const clearSaved = () => {
                for (const id of dirtySnapshot) dirtyBlockIdsRef.current.delete(id);
                for (const id of deletedSnapshot) deletedBlockIdsRef.current.delete(id);
            };
            // The trg_goal_journals_updated_at BEFORE trigger sets updated_at =
            // now() on every write, so we never send it — we read the
            // server-assigned value back and use it as the next CAS token.
            try {
                // ── First-create path — no server row known yet. ──
                if (lastSeenUpdatedAtRef.current == null) {
                    const { data, error } = await supabase
                        .from('goal_journals')
                        .upsert(
                            { user_id: user.id, goal_id: goalId, blocks: next as unknown as object },
                            { onConflict: 'goal_id' },
                        )
                        .select('updated_at')
                        .maybeSingle();
                    if (error) {
                        alertFail(error.message);
                        return false;
                    }
                    if (data?.updated_at) lastSeenUpdatedAtRef.current = data.updated_at;
                    clearSaved();
                    return true;
                }

                // ── Compare-and-swap update predicated on the last-seen row. ──
                const { data, error } = await supabase
                    .from('goal_journals')
                    .update({ user_id: user.id, blocks: next as unknown as object })
                    .eq('goal_id', goalId)
                    .eq('updated_at', lastSeenUpdatedAtRef.current)
                    .select('updated_at');
                if (error) {
                    alertFail(error.message);
                    return false;
                }
                if (data && data.length > 0) {
                    lastSeenUpdatedAtRef.current = data[0].updated_at;
                    clearSaved();
                    return true;
                }

                // ── Conflict: another member wrote. Rebase + retry ONCE. ──
                const { data: currentRow, error: fetchErr } = await supabase
                    .from('goal_journals')
                    .select('blocks, updated_at')
                    .eq('goal_id', goalId)
                    .maybeSingle();
                if (fetchErr) {
                    alertFail(fetchErr.message);
                    return false;
                }
                if (!currentRow) {
                    // Row vanished (deleted). Fall back to recreating it.
                    lastSeenUpdatedAtRef.current = null;
                    const { data: reData, error: reErr } = await supabase
                        .from('goal_journals')
                        .upsert(
                            { user_id: user.id, goal_id: goalId, blocks: next as unknown as object },
                            { onConflict: 'goal_id' },
                        )
                        .select('updated_at')
                        .maybeSingle();
                    if (reErr) {
                        alertFail(reErr.message);
                        return false;
                    }
                    if (reData?.updated_at) lastSeenUpdatedAtRef.current = reData.updated_at;
                    clearSaved();
                    return true;
                }

                const serverBlocks = normalizeBlocksFromRow(currentRow as { blocks?: unknown });
                const merged = mergeJournalBlocks(serverBlocks, next, dirtySnapshot, deletedSnapshot);
                // Show the reconciled result so the user sees the merge.
                setBlocks(merged);
                blocksRef.current = merged;
                lastWriteAtRef.current = Date.now();

                const { data: retryData, error: retryErr } = await supabase
                    .from('goal_journals')
                    .update({ user_id: user.id, blocks: merged as unknown as object })
                    .eq('goal_id', goalId)
                    .eq('updated_at', (currentRow as { updated_at: string }).updated_at)
                    .select('updated_at');
                if (retryErr) {
                    alertFail(retryErr.message);
                    return false;
                }
                if (retryData && retryData.length > 0) {
                    lastSeenUpdatedAtRef.current = retryData[0].updated_at;
                    clearSaved();
                    return true;
                }

                // Still conflicting after one rebase — keep local (merged) state
                // and surface the failure. The next edit/save will retry from the
                // now-current token.
                lastSeenUpdatedAtRef.current = (currentRow as { updated_at: string }).updated_at;
                alertFail('Someone else edited this journal at the same time. Your changes are kept here — try saving again.');
                return false;
            } finally {
                setSaving(false);
            }
        },
        [goalId, user],
    );

    // Flush a pending debounced save immediately (unmount / app backgrounding).
    const flushPendingSave = useCallback(() => {
        if (saveTimer.current) {
            clearTimeout(saveTimer.current);
            saveTimer.current = null;
            void persist(blocksRef.current);
        }
    }, [persist]);

    // Persist on unmount and when the app goes to the background, so an
    // in-flight 600ms debounce isn't lost if the user leaves the screen.
    const flushRef = useRef(flushPendingSave);
    useEffect(() => {
        flushRef.current = flushPendingSave;
    }, [flushPendingSave]);
    useEffect(() => {
        const sub = AppState.addEventListener('change', (state) => {
            if (state !== 'active') flushRef.current();
        });
        return () => {
            sub.remove();
            // Component unmounting — flush any pending save.
            flushRef.current();
        };
    }, []);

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
            const target = prev[idx];
            if (target) dirtyBlockIdsRef.current.add(target.id); // M5: edited this session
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
            // M5: mark deleted (and un-dirty) so a conflict merge doesn't
            // resurrect a block the user removed this session.
            if (removed) {
                dirtyBlockIdsRef.current.delete(removed.id);
                deletedBlockIdsRef.current.add(removed.id);
            }
            const next = prev.filter((_, i) => i !== idx);
            const safe = next.length === 0 ? DEFAULT_BLOCKS : next;
            scheduleSave(safe);
            return safe;
        });
    };

    // Destructive confirm before actually removing an attachment/block —
    // deletion is irreversible (the storage object is scrubbed too).
    const confirmRemoveBlock = (idx: number, kind: 'attachment' | 'block') => {
        Alert.alert(
            kind === 'attachment' ? 'Delete attachment?' : 'Delete this block?',
            kind === 'attachment'
                ? 'This removes the attachment from your journal. This cannot be undone.'
                : 'This removes this entry from your journal. This cannot be undone.',
            [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Delete', style: 'destructive', onPress: () => removeBlock(idx) },
            ],
        );
    };

    const addBlock = (type: 'text' | 'bullet' | 'numbered') => {
        setBlocks((prev) => {
            const id = newId();
            dirtyBlockIdsRef.current.add(id); // M5: added this session
            const next = [...prev, { id, type, content: '' }];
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
            const blockId = newId();
            dirtyBlockIdsRef.current.add(blockId); // M5: added this session
            let nextBlocks: Block[] = [];
            setBlocks((prev) => {
                const next: Block[] = [...prev, { id: blockId, type: 'file', content: '', attachment }];
                nextBlocks = next;
                return next;
            });
            // Don't rely on the 600ms debounce here: a realtime echo from
            // another member can replace `blocks` (dropping this attachment)
            // before the timer fires, orphaning the uploaded storage object.
            // Cancel any pending debounced save and persist immediately so the
            // attachment reaches the DB before any echo can clobber it.
            // (persist sets lastWriteAtRef itself, which suppresses our echo.)
            if (saveTimer.current) {
                clearTimeout(saveTimer.current);
                saveTimer.current = null;
            }
            // M5: the storage object is ALREADY uploaded. If the DB save fails,
            // the object is orphaned (uploaded but referenced by no saved block).
            // Persist silently (we show a more specific alert below), and on
            // failure delete the object + drop the block so nothing is stranded.
            const saved = await persist(nextBlocks, { silent: true });
            if (!saved) {
                await deleteJournalAttachment(attachment.path);
                dirtyBlockIdsRef.current.delete(blockId);
                setBlocks((prev) => {
                    const next = prev.filter((b) => b.id !== blockId);
                    return next.length === 0 ? DEFAULT_BLOCKS : next;
                });
                Alert.alert("Couldn't attach", 'Your attachment could not be saved. Please try again.');
            }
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
                    <JournalSkeleton />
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
                                    <DeleteButton
                                        accessibilityLabel="Delete attachment"
                                        onPress={() => confirmRemoveBlock(idx, 'attachment')}
                                        variant="bare"
                                        iconSize={14}
                                        color="#6B7280"
                                        style={styles.removeBtn}
                                    />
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
                                    <DeleteButton
                                        accessibilityLabel="Delete block"
                                        onPress={() => confirmRemoveBlock(idx, 'block')}
                                        variant="bare"
                                        iconSize={14}
                                        color="#6B7280"
                                        style={styles.removeBtn}
                                    />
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
                        onPress={() => {
                            if (saveTimer.current) {
                                clearTimeout(saveTimer.current);
                                saveTimer.current = null;
                            }
                            void persist(blocks);
                        }}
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
