import React from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useCurrency } from '../context/CurrencyContext';

// Dummy data for testing
const DUMMY_TRANSACTIONS = [
    { id: '1', date: 'Feb 26', merchant: 'Tesco Superstore', amount: -45.20, category: 'Groceries', note: 'Weekly shop' },
    { id: '2', date: 'Feb 25', merchant: 'Salary', amount: 3200.00, category: 'Income', note: 'February Payroll' },
    { id: '3', date: 'Feb 24', merchant: 'Netflix', amount: -10.99, category: 'Entertainment', note: '' },
];

export default function CompactTransactionList({ transactions = DUMMY_TRANSACTIONS }: { transactions?: typeof DUMMY_TRANSACTIONS }) {
    const { formatMoney } = useCurrency();

    const renderItem = ({ item }: { item: typeof DUMMY_TRANSACTIONS[0] }) => {
        const isIncome = item.amount > 0;

        return (
            <Pressable style={styles.row}>
                {/* Left Side: Date & Merchant */}
                <View style={styles.leftCol}>
                    <Text style={styles.date}>{item.date}</Text>
                    <View style={styles.merchantContainer}>
                        <Text style={styles.merchant} numberOfLines={1}>{item.merchant}</Text>
                        {/* Inline Note - Only shows if a note exists! */}
                        {item.note ? <Text style={styles.note}>↳ {item.note}</Text> : null}
                    </View>
                </View>

                {/* Right Side: Category Badge & Amount */}
                <View style={styles.rightCol}>
                    <View style={styles.badge}>
                        <Text style={styles.badgeText}>{item.category}</Text>
                    </View>
                    <Text style={[styles.amount, isIncome ? styles.incomeText : styles.expenseText]}>
                        {isIncome ? '+' : ''}{formatMoney(Math.abs(item.amount))}
                    </Text>
                </View>
            </Pressable>
        );
    };

    return (
        <View style={styles.container}>
            <View style={styles.header}>
                <Text style={styles.headerTitle}>Recent Activity</Text>
                <Pressable><Text style={styles.seeAll}>See All</Text></Pressable>
            </View>

            <FlatList
                data={transactions}
                keyExtractor={(item) => item.id}
                renderItem={renderItem}
                // Adds a thin grey line between each compact row
                ItemSeparatorComponent={() => <View style={styles.separator} />}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        backgroundColor: '#fff',
        borderRadius: 16,
        marginHorizontal: 16,
        paddingVertical: 8,
        borderWidth: 1,
        borderColor: '#E5E7EB',
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingBottom: 8,
        borderBottomWidth: 1,
        borderBottomColor: '#F3F4F6',
    },
    headerTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: '#374151',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    seeAll: {
        fontSize: 14,
        color: '#10B981', // Your green
        fontWeight: '600',
    },
    row: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 10, // Very tight padding!
        paddingHorizontal: 16,
    },
    leftCol: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        flex: 1,
    },
    date: {
        width: 45, // Fixed width so merchants align perfectly
        fontSize: 12,
        color: '#6B7280',
        marginTop: 2,
    },
    merchantContainer: {
        flex: 1,
        paddingRight: 8,
    },
    merchant: {
        fontSize: 15,
        fontWeight: '600',
        color: '#111827',
    },
    note: {
        fontSize: 12,
        color: '#9CA3AF',
        marginTop: 2,
        fontStyle: 'italic',
    },
    rightCol: {
        alignItems: 'flex-end',
    },
    badge: {
        backgroundColor: '#F3F4F6',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
        marginBottom: 4,
    },
    badgeText: {
        fontSize: 10,
        color: '#6B7280',
        textTransform: 'uppercase',
    },
    amount: {
        fontSize: 15,
        fontWeight: '700',
        fontVariant: ['tabular-nums'], // Keeps numbers perfectly aligned vertically
    },
    expenseText: { color: '#111827' }, // Dark text for expenses (cleaner than red)
    incomeText: { color: '#10B981' }, // Green for income
    separator: {
        height: 1,
        backgroundColor: '#F3F4F6',
        marginLeft: 16, // Only indent the separator, not the whole row
    },
});
