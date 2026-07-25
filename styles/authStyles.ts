// Shared styles for the auth screens that haven't been rebuilt on the
// `components/auth/AuthUI` primitives yet (forgot-password, reset-password).
//
// Retuned to the navy ramp from the "Onboarding Batch 1 — Entry & System"
// specimen sheet so those screens sit in the same world as signup/login rather
// than the older near-black palette. The key names are unchanged, so nothing
// downstream had to move.

import { StyleSheet } from 'react-native';
import {
    accent, border, metric, radius, space, status, surface, text, type as typeScale,
} from '../constants/designTokens';

export const authStyles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: surface.screen,
    },
    inner: {
        flex: 1,
        paddingHorizontal: space.screenH,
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
        borderRadius: radius.panel,
    },
    subtitle: {
        ...typeScale.body,
        color: text.secondary,
        textAlign: 'center',
    },
    form: {
        gap: space.fieldGap,
    },
    input: {
        height: metric.control,
        backgroundColor: surface.card,
        borderWidth: 1,
        borderColor: border.hairline,
        borderRadius: radius.control,
        paddingHorizontal: 16,
        fontSize: typeScale.row.fontSize,
        color: text.primary,
    },
    inputRow: {
        flexDirection: 'row',
        alignItems: 'center',
        height: metric.control,
        backgroundColor: surface.card,
        borderWidth: 1,
        borderColor: border.hairline,
        borderRadius: radius.control,
        paddingLeft: 16,
        paddingRight: 10,
    },
    inputField: {
        flex: 1,
        fontSize: typeScale.row.fontSize,
        color: text.primary,
        padding: 0,
    },
    inputToggle: {
        minWidth: 48,
        paddingVertical: 8,
        paddingHorizontal: 6,
        alignItems: 'center',
    },
    inputToggleText: {
        color: accent.light,
        fontSize: 14,
        fontWeight: '600',
    },
    errorContainer: {
        borderRadius: radius.control,
        backgroundColor: 'rgba(239,68,68,0.10)',
        borderWidth: 1,
        borderColor: 'rgba(239,68,68,0.35)',
        paddingHorizontal: 14,
        paddingVertical: 12,
    },
    errorText: {
        color: status.error,
        fontSize: 13,
        textAlign: 'center',
    },
    button: {
        height: metric.control,
        backgroundColor: accent.base,
        borderRadius: radius.control,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 4,
    },
    buttonDisabled: {
        backgroundColor: surface.subtle,
        borderWidth: 1,
        borderColor: border.hairline,
    },
    buttonText: {
        ...typeScale.button,
        color: accent.on,
    },
    footer: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 6,
    },
    footerText: {
        color: text.secondary,
        fontSize: 14,
    },
    link: {
        color: accent.light,
        fontSize: 14,
        fontWeight: '600',
    },
    socialButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: surface.subtle,
        borderWidth: 1,
        borderColor: border.hairline,
        borderRadius: radius.control,
        height: 48,
        gap: 8,
    },
    socialButtonText: {
        color: text.primary,
        fontSize: 14,
        fontWeight: '600',
    },
    dividerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        marginVertical: 4,
    },
    dividerLine: {
        flex: 1,
        height: 1,
        backgroundColor: border.divider,
    },
    dividerText: {
        color: text.muted,
        fontSize: 12,
    },
});
