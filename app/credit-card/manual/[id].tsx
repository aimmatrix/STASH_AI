import { useLocalSearchParams } from 'expo-router';
import { ManualCreditCardForm } from '../../../components/ManualCreditCardForm';

export default function EditManualCreditCardScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const cardId = typeof id === 'string' ? id : id?.[0];
    return <ManualCreditCardForm mode="edit" cardId={cardId} />;
}
