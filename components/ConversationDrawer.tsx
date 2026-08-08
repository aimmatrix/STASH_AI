import { PhoneCall, X } from 'lucide-react-native';
import React, { useEffect, useRef } from 'react';
import { Animated, Dimensions, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';

export interface Conversation {
    id: string;
    title: string;
    created_at: string;
    updated_at: string;
}

interface ConversationDrawerProps {
    visible: boolean;
    onClose: () => void;
    conversations: Conversation[];
    currentConversationId: string | null;
    onSelectConversation: (id: string) => void;
    onNewChat: () => void;
    /** When set (Solon persona), renders a "Call history" row that opens the
     *  saved voice-call transcripts. Undefined hides the row entirely. */
    onOpenCallHistory?: () => void;
}

const DRAWER_WIDTH = Dimensions.get('window').width * 0.8;

export default function ConversationDrawer({
    visible,
    onClose,
    conversations,
    currentConversationId,
    onSelectConversation,
    onNewChat,
    onOpenCallHistory,
}: ConversationDrawerProps) {
    const slideAnim = useRef(new Animated.Value(-DRAWER_WIDTH)).current;
    const fadeAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        if (visible) {
            Animated.parallel([
                Animated.timing(slideAnim, {
                    toValue: 0,
                    duration: 250,
                    useNativeDriver: true,
                }),
                Animated.timing(fadeAnim, {
                    toValue: 1,
                    duration: 250,
                    useNativeDriver: true,
                }),
            ]).start();
        } else {
            Animated.parallel([
                Animated.timing(slideAnim, {
                    toValue: -DRAWER_WIDTH,
                    duration: 200,
                    useNativeDriver: true,
                }),
                Animated.timing(fadeAnim, {
                    toValue: 0,
                    duration: 200,
                    useNativeDriver: true,
                }),
            ]).start();
        }
    }, [visible, slideAnim, fadeAnim]);

    if (!visible) return null;

    const formatDate = (dateString: string) => {
        const date = new Date(dateString);
        const now = new Date();
        const diffMs = now.getTime() - date.getTime();
        const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

        if (diffDays === 0) return 'Today';
        if (diffDays === 1) return 'Yesterday';
        if (diffDays < 7) return `${diffDays} days ago`;
        return date.toLocaleDateString();
    };

    return (
        <View style={styles.overlay}>
            {/* Backdrop */}
            <Animated.View style={[styles.backdrop, { opacity: fadeAnim }]}>
                <Pressable style={() => styles.backdropPress} /* no press-dim: this is a modal backdrop/scrim, dimming it on tap looks wrong */ onPress={onClose} />
            </Animated.View>

            {/* Drawer */}
            <Animated.View
                style={[
                    styles.drawer,
                    { transform: [{ translateX: slideAnim }] },
                ]}
            >
                {/* Header */}
                <View style={styles.drawerHeader}>
                    <Text style={styles.drawerTitle}>Conversations</Text>
                    <Pressable onPress={onClose} hitSlop={10}>
                        <X size={24} color="#666666" />
                    </Pressable>
                </View>

                {/* New Chat Button */}
                <Pressable
                    style={styles.newChatButton}
                    onPress={() => {
                        onNewChat();
                        onClose();
                    }}
                >
                    <Text style={styles.newChatButtonText}>+ New Chat</Text>
                </Pressable>

                {/* Call history (Solon only) */}
                {!!onOpenCallHistory && (
                    <Pressable
                        style={styles.callHistoryRow}
                        onPress={() => {
                            onClose();
                            onOpenCallHistory();
                        }}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Call history"
                    >
                        <PhoneCall size={16} color="#10B981" />
                        <Text style={styles.callHistoryText}>Call history</Text>
                    </Pressable>
                )}

                {/* Conversation List */}
                <View style={styles.conversationList}>
                    {conversations.length === 0 ? (
                        <View style={styles.emptyState}>
                            <Text style={styles.emptyStateText}>
                                No conversations yet
                            </Text>
                        </View>
                    ) : (
                        conversations.slice(0, 5).map((conv, index) => (
                            <Pressable
                                key={`${conv.id}-${index}`}
                                style={[
                                    styles.conversationItem,
                                    currentConversationId === conv.id &&
                                    styles.conversationItemActive,
                                ]}
                                onPress={() => {
                                    onSelectConversation(conv.id);
                                    onClose();
                                }}
                                accessible={true}
                                accessibilityRole="button"
                                accessibilityLabel={conv.title}
                            >
                                <Text
                                    style={[
                                        styles.conversationTitle,
                                        currentConversationId === conv.id &&
                                        styles.conversationTitleActive,
                                    ]}
                                    numberOfLines={1}
                                >
                                    {conv.title}
                                </Text>
                                <Text style={styles.conversationDate}>
                                    {formatDate(conv.updated_at)}
                                </Text>
                            </Pressable>
                        ))
                    )}
                </View>
            </Animated.View>
        </View>
    );
}

const styles = StyleSheet.create({
    overlay: {
        ...StyleSheet.absoluteFillObject,
        zIndex: 1000,
    },
    backdrop: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
    },
    backdropPress: {
        flex: 1,
    },
    drawer: {
        position: 'absolute',
        left: 0,
        top: 0,
        bottom: 0,
        width: DRAWER_WIDTH,
        backgroundColor: '#0A0A0A',
        borderRightWidth: 1,
        borderRightColor: '#1a1a1a',
        paddingTop: 60,
    },
    drawerHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingBottom: 20,
        borderBottomWidth: 1,
        borderBottomColor: '#1a1a1a',
    },
    drawerTitle: {
        fontSize: 20,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    newChatButton: {
        marginHorizontal: 20,
        marginVertical: 16,
        paddingVertical: 14,
        backgroundColor: '#10B981',
        borderRadius: 12,
        alignItems: 'center',
    },
    newChatButtonText: {
        fontSize: 16,
        fontWeight: '600',
        color: '#000000',
        fontFamily: 'Inter_600SemiBold',
    },
    callHistoryRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginHorizontal: 20,
        marginBottom: 12,
        paddingVertical: 12,
        paddingHorizontal: 14,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#1F2937',
        backgroundColor: 'rgba(16, 185, 129, 0.06)',
    },
    callHistoryText: {
        fontSize: 15,
        fontWeight: '600',
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    conversationList: {
        flex: 1,
        paddingHorizontal: 12,
    },
    conversationItem: {
        paddingVertical: 14,
        paddingHorizontal: 12,
        borderRadius: 10,
        marginBottom: 4,
    },
    conversationItemActive: {
        backgroundColor: '#1a1a1a',
    },
    conversationTitle: {
        fontSize: 15,
        color: '#FFFFFF',
        marginBottom: 4,
        fontFamily: 'Inter_500Medium',
    },
    conversationTitleActive: {
        color: '#10B981',
    },
    conversationDate: {
        fontSize: 12,
        color: '#666666',
        fontFamily: 'Inter_400Regular',
    },
    emptyState: {
        paddingVertical: 40,
        alignItems: 'center',
    },
    emptyStateText: {
        fontSize: 14,
        color: '#666666',
        fontFamily: 'Inter_400Regular',
    },
});
