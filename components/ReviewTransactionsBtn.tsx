import { ListChecks } from 'lucide-react-native';
import React from 'react';
import { QuietRow } from './dashboard/QuietCard';

interface ReviewTransactionsBtnProps {
    onPress: () => void;
    count: number;
}

// Same quiet row as every other card in the dashboard stack. The count is
// news, not an error, so it is an emerald pill rather than a red badge.
export default function ReviewTransactionsBtn({ onPress, count }: ReviewTransactionsBtnProps) {
    if (count <= 0) return null;

    return (
        <QuietRow
            icon={ListChecks}
            title="Review transactions"
            count={count}
            onPress={onPress}
            testID="review-transactions-row"
        />
    );
}
