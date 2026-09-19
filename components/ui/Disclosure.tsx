import React, { type ReactNode, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { border, text } from '../../constants/designTokens';

/** Optional choices stay out of the initial reading and accessibility order.
 * Keep field values in the parent so collapsing never discards a draft.
 */
export function Disclosure({ title, summary, children, expanded, onExpandedChange }: {
    title: string;
    summary?: string;
    children: ReactNode;
    expanded?: boolean;
    onExpandedChange?: (expanded: boolean) => void;
}) {
    const [localExpanded, setLocalExpanded] = useState(false);
    const isExpanded = expanded ?? localExpanded;
    const Chevron = isExpanded ? ChevronUp : ChevronDown;
    return (
        <View style={styles.wrap}>
            <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: isExpanded }}
                onPress={() => {
                    setLocalExpanded(!isExpanded);
                    onExpandedChange?.(!isExpanded);
                }}
                style={styles.trigger}
            >
                <View style={styles.copy}>
                    <Text style={styles.title}>{title}</Text>
                    {summary ? <Text style={styles.summary}>{summary}</Text> : null}
                </View>
                <Chevron size={18} color={text.secondary} />
            </Pressable>
            {isExpanded ? <View style={styles.content}>{children}</View> : null}
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: { marginBottom: 16, borderTopWidth: 1, borderColor: border.hairline },
    trigger: { minHeight: 48, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
    copy: { flex: 1, gap: 4 },
    title: { color: text.primary, fontSize: 14, fontWeight: '600' },
    summary: { color: text.secondary, fontSize: 13, lineHeight: 19 },
    content: { paddingTop: 8 },
});
