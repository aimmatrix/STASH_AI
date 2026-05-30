import { useLocalSearchParams } from 'expo-router';
import { ManualDebitCardForm } from '../../../components/ManualDebitCardForm';

export default function EditManualDebitCardScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const cardId = typeof id === 'string' ? id : id?.[0] ?? '';
    return <ManualDebitCardForm mode="edit" cardId={cardId} />;
}
