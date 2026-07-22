import { StyleSheet } from 'react-native';

// Auth redesign 2026-07-22 (auth-first onboarding): the signup/login screens
// are now the very first thing a fresh install sees, so they share the
// onboarding flow's palette (#111827 canvas, gray-800 fields, emerald accent)
// instead of the old pure-black look — one continuous surface from first
// launch through the funnel.
export const authStyles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#111827',
    },
    inner: {
        flex: 1,
        paddingHorizontal: 24,
        paddingTop: 60,
        paddingBottom: 40,
        justifyContent: 'center',
        gap: 24,
    },
    logoContainer: {
        alignItems: 'center',
        gap: 8,
    },
    logo: {
        width: 72,
        height: 72,
        borderRadius: 16,
    },
    title: {
        fontSize: 28,
        fontWeight: 'bold',
        color: '#FFFFFF',
        textAlign: 'center',
    },
    subtitle: {
        fontSize: 16,
        color: '#9CA3AF',
        textAlign: 'center',
    },
    form: {
        gap: 12,
    },
    input: {
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: '#374151',
        borderRadius: 14,
        paddingHorizontal: 16,
        paddingVertical: 14,
        fontSize: 16,
        color: '#FFFFFF',
    },
    inputRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: '#374151',
        borderRadius: 14,
        paddingLeft: 16,
        paddingRight: 10,
    },
    inputField: {
        flex: 1,
        paddingVertical: 14,
        fontSize: 16,
        color: '#FFFFFF',
    },
    inputToggle: {
        minWidth: 48,
        paddingVertical: 8,
        paddingHorizontal: 6,
        alignItems: 'center',
    },
    inputToggleText: {
        color: '#10B981',
        fontSize: 14,
        fontWeight: '600',
    },
    errorContainer: {
        backgroundColor: '#2D1515',
        borderRadius: 8,
        padding: 12,
    },
    errorText: {
        color: '#EF4444',
        fontSize: 14,
        textAlign: 'center',
    },
    button: {
        backgroundColor: '#10B981',
        borderRadius: 14,
        paddingVertical: 16,
        alignItems: 'center',
        marginTop: 4,
    },
    buttonDisabled: {
        opacity: 0.5,
    },
    buttonText: {
        color: '#000000',
        fontSize: 16,
        fontWeight: '700',
    },
    footer: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
    },
    footerText: {
        color: '#9CA3AF',
        fontSize: 14,
    },
    link: {
        color: '#10B981',
        fontSize: 14,
        fontWeight: '600',
    },
    socialButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: '#374151',
        borderRadius: 14,
        paddingVertical: 14,
        gap: 10,
    },
    appleButton: {
        backgroundColor: '#FFFFFF',
        borderColor: '#FFFFFF',
    },
    socialButtonText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '600',
    },
    dividerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        marginVertical: 4,
    },
    dividerLine: {
        flex: 1,
        height: 1,
        backgroundColor: '#374151',
    },
    dividerText: {
        color: '#6B7280',
        fontSize: 14,
    },
    // Entry-screen hero (signup) — the brand moment above the fold.
    heroKicker: {
        fontSize: 13,
        fontWeight: '700',
        letterSpacing: 2,
        color: '#10B981',
        textAlign: 'center',
        textTransform: 'uppercase',
    },
    heroValueLine: {
        fontSize: 15,
        color: '#9CA3AF',
        textAlign: 'center',
        lineHeight: 22,
        paddingHorizontal: 12,
    },
});
