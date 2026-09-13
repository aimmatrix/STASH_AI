import { useCallback, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { getStudentStatus, type StudentStatus } from '../lib/studentVerification';
import { Pressable } from './Pressable';
import { Text } from './Text';

export function StudentDiscountBanner() {
    const router = useRouter();
    const [status, setStatus] = useState<StudentStatus | null>(null);
    useFocusEffect(useCallback(() => {
        let active = true;
        const refresh = () => getStudentStatus().then(value => { if (active) setStatus(value); }).catch(() => {});
        void refresh();
        // Handles a screen left open over the September boundary.
        const timer = setInterval(() => void refresh(), 60_000);
        return () => { active = false; clearInterval(timer); };
    }, []));
    if (!status?.validUntil || Date.parse(status.validUntil) - Date.now() > 30 * 86400000) return null;
    return <Pressable onPress={() => router.push('/student-verification')} accessibilityRole="button"
        style={{ marginHorizontal: 20, marginBottom: 12, padding: 16, borderRadius: 14, backgroundColor: '#1F2937' }}>
        <Text style={{ color: '#10B981', fontWeight: '600' }}>{status.needsReverification ? 'Renew your student discount' : 'Student verification expires soon'}</Text>
        <Text style={{ color: '#9CA3AF', marginTop: 6 }}>Verify your student email again to qualify for future discounted payments.</Text>
    </Pressable>;
}
