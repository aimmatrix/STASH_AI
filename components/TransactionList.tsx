import { CheckCircle, Circle, MessageSquare, Tag } from 'lucide-react-native';
import React, { useState } from 'react';
import { FlatList, StyleSheet, Switch, View } from 'react-native';
import { Pressable } from './Pressable';
import { TextInput } from './TextInput';
import { Text } from './Text';
import { KeyboardDoneBar } from './KeyboardDoneBar';

const TXN_LIST_ACCESSORY_ID = 'transactionListInputs';

export interface Transaction {
    id: string;
    name: string;
    amount: number;
    category: string;
    date: string;
    isVerified: boolean;
    note?: string;
}

interface TransactionRowProps {
    item: Transaction;
    isCompactMode: boolean;
    onUpdate: (id: string, updates: Partial<Transaction>) => void;
}

const TransactionRow = ({ item, isCompactMode, onUpdate }: TransactionRowProps) => {
    const [isEditingName, setIsEditingName] = useState(false);
    const [isAddingNote, setIsAddingNote] = useState(false);

    const [localName, setLocalName] = useState(item.name);
    const [localNote, setLocalNote] = useState(item.note || '');

    const toggleVerify = () => onUpdate(item.id, { isVerified: !item.isVerified });

    const saveName = () => {
        setIsEditingName(false);
        if (localName !== item.name) onUpdate(item.id, { name: localName });
    };

    const saveNote = () => {
        if (localNote !== item.note) onUpdate(item.id, { note: localNote });
        if (!localNote.trim()) setIsAddingNote(false);
    };

    return (
        <View style={[styles.rowContainer, isCompactMode ? styles.rowCompact : styles.rowNormal]}>
            <View style={styles.mainRow}>
                {/* Verification Checkbox */}
                <Pressable onPress={toggleVerify} style={styles.checkboxContainer} hitSlop={8} accessibilityRole="button" accessibilityLabel="Toggle transaction verification">
                    {item.isVerified ? (
                        <CheckCircle size={isCompactMode ? 18 : 22} color="#10B981" />
                    ) : (
                        <Circle size={isCompactMode ? 18 : 22} color="#333333" />
                    )}
                </Pressable>

                {/* Category Icon */}
                {!isCompactMode && (
                    <View style={styles.iconContainer}>
                        <Tag size={16} color="#888888" />
                    </View>
                )}

                {/* Name and Date */}
                <View style={styles.nameContainer}>
                    {isEditingName ? (
                        <TextInput
                            style={[styles.nameInput, isCompactMode && styles.textCompact]}
                            value={localName}
                            onChangeText={setLocalName}
                            onBlur={saveName}
                            autoFocus
                            returnKeyType="done"
                            onSubmitEditing={saveName}
                            selectTextOnFocus
                            inputAccessoryViewID={TXN_LIST_ACCESSORY_ID}
                        />
                    ) : (
                        <Pressable onLongPress={() => setIsEditingName(true)} delayLongPress={200}>
                            <Text style={[styles.nameText, isCompactMode && styles.textCompact]} numberOfLines={1}>
                                {item.name}
                            </Text>
                        </Pressable>
                    )}

                    {!isCompactMode && <Text style={styles.dateText}>{item.date}</Text>}
                </View>

                {/* Amount and Note Toggle */}
                <View style={styles.amountContainer}>
                    <Text style={[styles.amountText, isCompactMode && styles.textCompact]}>
                        ${item.amount.toFixed(2)}
                    </Text>
                    <Pressable
                        onPress={() => setIsAddingNote(!isAddingNote)}
                        style={styles.noteIconContainer}
                        hitSlop={8}
                     accessibilityRole="button" accessibilityLabel="Add note to transaction">
                        <MessageSquare
                            size={isCompactMode ? 16 : 20}
                            color={localNote || isAddingNote ? '#10B981' : '#444444'}
                        />
                    </Pressable>
                </View>
            </View>

            {/* Inline Note Editor */}
            {(isAddingNote || item.note) && (
                <View style={[styles.noteContainer, isCompactMode && styles.noteContainerCompact]}>
                    <TextInput
                        style={[styles.noteInput, isCompactMode && styles.noteInputCompact]}
                        placeholder="Add a note..."
                        placeholderTextColor="#666666"
                        value={localNote}
                        onChangeText={setLocalNote}
                        onBlur={saveNote}
                        autoFocus={isAddingNote && !localNote}
                        returnKeyType="done"
                        onSubmitEditing={saveNote}
                        inputAccessoryViewID={TXN_LIST_ACCESSORY_ID}
                    />
                </View>
            )}
        </View>
    );
};

export const TransactionList = ({ initialTransactions }: { initialTransactions?: Transaction[] }) => {
    const [isCompactMode, setIsCompactMode] = useState(false);

    // Mock list of transactions for demonstration if none are provided
    const [transactions, setTransactions] = useState<Transaction[]>(initialTransactions || [
        { id: '1', name: 'AMZN-192', amount: 45.99, category: 'Shopping', date: 'Oct 24', isVerified: false },
        { id: '2', name: 'Uber Eats', amount: 24.50, category: 'Food', date: 'Oct 23', isVerified: true, note: 'Late night craving' },
        { id: '3', name: 'Spotify', amount: 9.99, category: 'Subscriptions', date: 'Oct 21', isVerified: false },
        { id: '4', name: 'Whole Foods', amount: 112.30, category: 'Groceries', date: 'Oct 20', isVerified: true },
        { id: '5', name: 'Shell Station', amount: 42.15, category: 'Transport', date: 'Oct 19', isVerified: false },
    ]);

    const handleUpdate = (id: string, updates: Partial<Transaction>) => {
        setTransactions((prev) =>
            prev.map((t) => (t.id === id ? { ...t, ...updates } : t))
        );
    };

    return (
        <View style={styles.container}>
            <KeyboardDoneBar nativeID={TXN_LIST_ACCESSORY_ID} />
            <View style={styles.header}>
                <Text style={styles.headerTitle}>Transactions</Text>
                <View style={styles.toggleContainer}>
                    <Text style={styles.toggleLabel}>Compact</Text>
                    <Switch
                        value={isCompactMode}
                        onValueChange={setIsCompactMode}
                        trackColor={{ false: '#333333', true: '#10B981' }}
                        thumbColor={'#FFFFFF'}
                        ios_backgroundColor="#333333"
                    />
                </View>
            </View>

            <FlatList
                data={transactions}
                keyExtractor={(t) => t.id}
                renderItem={({ item }) => (
                    <TransactionRow
                        item={item}
                        isCompactMode={isCompactMode}
                        onUpdate={handleUpdate}
                    />
                )}
                contentContainerStyle={styles.listContent}
                showsVerticalScrollIndicator={false}
            />
        </View>
    );
};

// ... Design System Styles ... 
const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#111827',
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#222222',
    },
    headerTitle: {
        color: '#FFFFFF',
        fontSize: 18,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold', // Using the app's core font structure
    },
    toggleContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    toggleLabel: {
        color: '#AAAAAA',
        fontSize: 14,
        fontFamily: 'Inter_400Regular',
    },
    listContent: {
        paddingBottom: 40,
    },
    rowContainer: {
        borderBottomWidth: 1,
        borderBottomColor: '#1A1A1A',
    },
    rowNormal: {
        paddingVertical: 14,
        paddingHorizontal: 16,
    },
    rowCompact: {
        paddingVertical: 4,
        paddingHorizontal: 12,
    },
    mainRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    checkboxContainer: {
        paddingRight: 12,
    },
    iconContainer: {
        width: 36,
        height: 36,
        borderRadius: 8,
        backgroundColor: '#111111',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 12,
    },
    nameContainer: {
        flex: 1,
        justifyContent: 'center',
    },
    nameText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '500',
        fontFamily: 'Inter_500Medium',
    },
    nameInput: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '500',
        fontFamily: 'Inter_500Medium',
        padding: 0,
        margin: 0,
        borderBottomWidth: 1,
        borderBottomColor: '#10B981', // Highlight green when editing
    },
    textCompact: {
        fontSize: 13,
    },
    dateText: {
        color: '#666666',
        fontSize: 12,
        marginTop: 2,
        fontFamily: 'Inter_400Regular',
    },
    amountContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingLeft: 12,
    },
    amountText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        marginRight: 8,
        textAlign: 'right',
    },
    noteIconContainer: {
        padding: 4,
        justifyContent: 'center',
        alignItems: 'center',
    },
    noteContainer: {
        marginTop: 8,
        marginLeft: 34, // Aligns with the name text in normal mode
        paddingRight: 16,
    },
    noteContainerCompact: {
        marginTop: 4,
        marginLeft: 28, // Compact indentation
    },
    noteInput: {
        color: '#E5E7EB',
        backgroundColor: '#111111',
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 8,
        fontSize: 14,
        fontFamily: 'Inter_400Regular',
        borderWidth: 1,
        borderColor: '#222222',
    },
    noteInputCompact: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        fontSize: 13,
    },
});
