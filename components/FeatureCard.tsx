import { ArrowUp } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

export interface RoadmapFeature {
    id: string;
    title: string;
    description: string;
    status: 'under_review' | 'planned' | 'in_progress' | 'shipped';
    vote_count: number;
    user_voted: boolean;
}

interface FeatureCardProps {
    feature: RoadmapFeature;
    onVoteToggle: (id: string, currentlyVoted: boolean) => Promise<boolean>; // returns true if successful
}

export const FeatureCard = ({ feature, onVoteToggle }: FeatureCardProps) => {
    const [localVoteCount, setLocalVoteCount] = useState(feature.vote_count);
    const [localUserVoted, setLocalUserVoted] = useState(feature.user_voted);
    const [isVoting, setIsVoting] = useState(false);

    const handleVote = async () => {
        if (isVoting) return;
        setIsVoting(true);

        // Optimistic Update
        const previousVoted = localUserVoted;
        const previousCount = localVoteCount;
        setLocalUserVoted(!previousVoted);
        setLocalVoteCount(previousVoted ? previousCount - 1 : previousCount + 1);

        const success = await onVoteToggle(feature.id, previousVoted);

        // Rollback on failure
        if (!success) {
            setLocalUserVoted(previousVoted);
            setLocalVoteCount(previousCount);
        }

        setIsVoting(false);
    };

    return (
        <View style={styles.card}>
            <View style={styles.textContainer}>
                <Text style={styles.title}>{feature.title}</Text>
                <Text style={styles.description}>{feature.description}</Text>
            </View>

            <Pressable
                style={[styles.voteButton, localUserVoted && styles.voteButtonActive]}
                onPress={handleVote}
                disabled={isVoting}
            >
                <ArrowUp
                    size={16}
                    color={localUserVoted ? '#000000' : '#10B981'}
                    strokeWidth={localUserVoted ? 3 : 2}
                />
                <Text style={[styles.voteCount, localUserVoted && styles.voteCountActive]}>
                    {localVoteCount}
                </Text>
            </Pressable>
        </View>
    );
};

const styles = StyleSheet.create({
    card: {
        backgroundColor: '#1F2937',
        borderRadius: 16,
        padding: 16,
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 12,
        borderWidth: 1,
        borderColor: '#222222',
    },
    textContainer: {
        flex: 1,
        paddingRight: 16,
    },
    title: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        marginBottom: 4,
    },
    description: {
        color: '#888888',
        fontSize: 13,
        lineHeight: 18,
        fontFamily: 'Inter_400Regular',
    },
    voteButton: {
        width: 48,
        height: 64,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#10B981',
        backgroundColor: '#10B9811A', // transparent emerald
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
    },
    voteButtonActive: {
        backgroundColor: '#10B981',
        borderColor: '#10B981',
    },
    voteCount: {
        color: '#10B981',
        fontSize: 14,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    voteCountActive: {
        color: '#000000',
    },
});
