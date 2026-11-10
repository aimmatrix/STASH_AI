// Shared primitives for the sign-up / sign-in screens ("Onboarding Batch 1 —
// Entry & System").
//
// Both screens are the same system: one flat navy canvas, emerald accent, no
// gradients, no illustrations, no card wrapper around the form. Everything here
// reads its colours, radii, type and spacing from constants/designTokens — call
// sites should never hardcode a colour.
//
// The layout contract that matters: AuthScreen is ONE KeyboardAvoidingView
// wrapping ONE ScrollView, and the footer is a normal flex child after a flex
// spacer. Positioning the footer absolutely against a measured keyboard height
// double-compensates against the KAV and lands the footer under the keyboard.

import { Check, Eye, EyeOff, type LucideIcon } from 'lucide-react-native';
import { isWhiteTheme, keepColors } from '../../lib/theme/applyTheme';
import React, { forwardRef, useState } from 'react';
import {
    ActivityIndicator,
    Keyboard,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StyleSheet,
    TouchableWithoutFeedback,
    View,
    type StyleProp,
    type ViewStyle,
} from 'react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { TextInput } from '../TextInput';
import {
    accent,
    border,
    control,
    danger,
    radius,
    spacing,
    surface,
    text as textColor,
    type as typeScale,
} from '../../constants/designTokens';

/* ------------------------------------------------------------------ screen */

/**
 * The canvas. Tapping anywhere that isn't a control dismisses the keyboard, and
 * content keeps scrolling while the keyboard is up (`keyboardShouldPersistTaps`
 * so the first tap on a button is the press, not a dismiss).
 */
export function AuthScreen({ children }: { children: React.ReactNode }) {
    const insets = useSafeAreaInsets();
    return (
        <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={styles.screen}
        >
            <ScrollView
                contentContainerStyle={[
                    styles.scrollContent,
                    { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16 },
                ]}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
            >
                <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
                    <View style={styles.screenInner}>{children}</View>
                </TouchableWithoutFeedback>
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

/** Pushes the footer to the bottom when the content is shorter than the screen. */
export function AuthSpacer() {
    return <View style={styles.spacer} />;
}

/* -------------------------------------------------------------- brand mark */

/**
 * Three ascending bars in a rounded emerald square — a balance growing, drawn
 * rather than shipped as an image so it stays crisp and picks up the palette.
 */
export function AuthBrandMark() {
    return (
        <View style={styles.mark} accessible accessibilityRole="image" accessibilityLabel="Stash">
            <View style={styles.markBars}>
                <View style={[styles.markBar, { height: 12, backgroundColor: accent.deep }]} />
                <View style={[styles.markBar, { height: 18, backgroundColor: accent.base }]} />
                <View style={[styles.markBar, { height: 24, backgroundColor: accent.light }]} />
            </View>
        </View>
    );
}

/* ------------------------------------------------------------------ header */

export function AuthTitle({ children }: { children: React.ReactNode }) {
    return <Text style={styles.title}>{children}</Text>;
}

export function AuthSubtitle({ children }: { children: React.ReactNode }) {
    return <Text style={styles.subtitle}>{children}</Text>;
}

/* ------------------------------------------------------------------- field */

export type AuthFieldProps = React.ComponentProps<typeof TextInput> & {
    label: string;
    icon: LucideIcon;
    /** Renders an Eye / EyeOff toggle and manages masking internally. */
    secure?: boolean;
    /** Trailing accessory shown when `secure` is false (e.g. a validity check). */
    trailing?: React.ReactNode;
    /** Live helper line under the field. */
    helper?: string;
    /** Styles the helper as satisfied rather than as outstanding guidance. */
    helperSatisfied?: boolean;
};

export const AuthField = forwardRef<TextInput, AuthFieldProps>(function AuthField(
    { label, icon: Icon, secure = false, trailing, helper, helperSatisfied = false, style, ...props },
    ref,
) {
    const [hidden, setHidden] = useState(true);
    return (
        <View>
            <Text style={styles.fieldLabel}>{label}</Text>
            <View style={styles.field}>
                <View style={styles.fieldIcon}>
                    <Icon size={18} color={textColor.secondary} />
                </View>
                <TextInput
                    ref={ref}
                    placeholderTextColor={textColor.muted}
                    accessibilityLabel={label}
                    // Auth fields never carry an input accessory (see
                    // __tests__/authScreensKeyboard.test.tsx); the return key
                    // ("next"/"go") is the way out of the keyboard here.
                    doneAccessory={false}
                    {...props}
                    style={[styles.fieldInput, style]}
                    secureTextEntry={secure && hidden}
                    // `visible-password` keeps iOS from re-masking the field the
                    // moment the user types after revealing it.
                    keyboardType={secure && !hidden ? 'visible-password' : props.keyboardType}
                />
                {secure ? (
                    <Pressable
                        style={styles.fieldTrailingButton}
                        onPress={() => setHidden((prev) => !prev)}
                        hitSlop={12}
                        accessibilityRole="button"
                        accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
                    >
                        {hidden ? (
                            <EyeOff size={18} color={textColor.secondary} />
                        ) : (
                            <Eye size={18} color={textColor.secondary} />
                        )}
                    </Pressable>
                ) : (
                    <View style={styles.fieldTrailing}>{trailing}</View>
                )}
            </View>
            {helper ? (
                <Text style={[styles.fieldHelper, helperSatisfied && styles.fieldHelperOk]}>
                    {helper}
                </Text>
            ) : null}
        </View>
    );
});

/** The small emerald check an email field shows once it parses. */
export function AuthFieldValid() {
    return <Check size={16} color={accent.light} />;
}

/* ---------------------------------------------------------------- checkbox */

export function AuthCheckbox({
    checked,
    onToggle,
    label,
    children,
}: {
    checked: boolean;
    onToggle: () => void;
    /** Accessibility label — `children` carries the visible, linked text. */
    label: string;
    children: React.ReactNode;
}) {
    return (
        <Pressable
            style={styles.consentRow}
            onPress={onToggle}
            hitSlop={8}
            accessibilityRole="checkbox"
            accessibilityState={{ checked }}
            accessibilityLabel={label}
        >
            <View style={[styles.checkbox, !checked && isWhiteTheme() && CHECKBOX_OFF_WHITE, checked && styles.checkboxChecked]}>
                {checked ? <Check size={13} color="#ffffff" strokeWidth={3} /> : null}
            </View>
            <Text style={styles.consentText}>{children}</Text>
        </Pressable>
    );
}

/** Inline emerald link inside a run of text. */
export function AuthInlineLink({
    onPress,
    children,
}: {
    onPress: () => void;
    children: React.ReactNode;
}) {
    return (
        <Text style={styles.inlineLink} accessibilityRole="link" onPress={onPress}>
            {children}
        </Text>
    );
}

/* ------------------------------------------------------------------- error */

export function AuthError({ message }: { message: string }) {
    if (!message) return null;
    return (
        <View style={styles.error} accessibilityLiveRegion="polite">
            {/* Translated like any Text: callers pass English source strings, and a
                server message with no translation passes through unchanged. */}
            <Text style={styles.errorText}>{message}</Text>
        </View>
    );
}

/* ------------------------------------------------------------------ button */

export function AuthButton({
    title,
    onPress,
    loading = false,
    disabled = false,
    muted = false,
    style,
}: {
    title: string;
    onPress: () => void;
    loading?: boolean;
    disabled?: boolean;
    /** Looks disabled but stays tappable, so the screen can say what's missing. */
    muted?: boolean;
    style?: StyleProp<ViewStyle>;
}) {
    const inert = disabled || loading;
    const grey = inert || muted;
    return (
        <Pressable
            style={[styles.button, grey && styles.buttonDisabled, style]}
            onPress={onPress}
            disabled={inert}
            accessibilityRole="button"
            accessibilityLabel={title}
            accessibilityState={{ disabled: inert, busy: loading }}
        >
            {loading ? (
                <ActivityIndicator color={disabled ? textColor.secondary : accent.onAccent} />
            ) : (
                <Text style={[styles.buttonText, grey && styles.buttonTextDisabled]}>{title}</Text>
            )}
        </Pressable>
    );
}

/* ----------------------------------------------------------------- divider */

export function AuthDivider() {
    return (
        <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or</Text>
            <View style={styles.dividerLine} />
        </View>
    );
}

/* ---------------------------------------------------------------- social */

/**
 * Stacked, never side-by-side: Apple's Human Interface Guidelines require the
 * Sign in with Apple button to be at least as prominent as the alternatives, so
 * it sits full width on top with Google beneath it.
 */
export function AuthSocialButtons({
    onApple,
    onGoogle,
    disabled = false,
    tall = false,
    googleStyle,
}: {
    onApple: () => void;
    onGoogle: () => void;
    disabled?: boolean;
    /** Full control height with button-size labels, to sit in a stack of 52px fields and buttons. */
    tall?: boolean;
    /** Surface override for the Google button only (the onboarding flow's raised card colour). Apple keeps its platform style. */
    googleStyle?: StyleProp<ViewStyle>;
}) {
    return (
        <View style={styles.social}>
            {Platform.OS === 'ios' ? (
                <AppleAuthentication.AppleAuthenticationButton
                    buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
                    buttonStyle={isWhiteTheme() ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE_OUTLINE : AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
                    cornerRadius={radius.control}
                    style={[styles.appleButton, tall && styles.socialTall]}
                    onPress={onApple}
                />
            ) : null}
            <Pressable
                style={[styles.googleButton, tall && styles.socialTall, googleStyle]}
                onPress={onGoogle}
                disabled={disabled}
                accessibilityRole="button"
                accessibilityLabel="Continue with Google"
                accessibilityState={{ disabled }}
            >
                <Text style={styles.googleGlyph}>G</Text>
                <Text style={[styles.googleLabel, tall && styles.googleLabelTall]}>Continue with Google</Text>
            </Pressable>
        </View>
    );
}

/* ------------------------------------------------------------------ footer */

export function AuthFooter({
    prompt,
    action,
    onPress,
}: {
    prompt: string;
    action: string;
    onPress: () => void;
}) {
    return (
        <View style={styles.footer}>
            <Text style={styles.footerText}>{prompt}</Text>
            <Pressable onPress={onPress} hitSlop={8} accessibilityRole="link" accessibilityLabel={action}>
                <Text style={styles.footerLink}>{action}</Text>
            </Pressable>
        </View>
    );
}

/* ------------------------------------------------------------------ styles */

// An unchecked box has to be findable on a white page.
const CHECKBOX_OFF_WHITE = keepColors({ backgroundColor: '#FFFFFE', borderColor: '#949495', borderWidth: 1.5 });

const styles = StyleSheet.create({
    screen: {
        flex: 1,
        backgroundColor: surface.screen,
    },
    scrollContent: {
        flexGrow: 1,
    },
    screenInner: {
        flex: 1,
        paddingHorizontal: spacing.screenH,
    },
    spacer: {
        flex: 1,
        minHeight: spacing.formToAction,
    },

    mark: {
        width: 52,
        height: 52,
        borderRadius: radius.control,
        backgroundColor: accent.washStrong,
        borderWidth: 1,
        borderColor: border.accent,
        alignItems: 'center',
        justifyContent: 'center',
    },
    markBars: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        gap: 4,
    },
    markBar: {
        width: 5,
        borderRadius: 2,
    },

    title: {
        ...typeScale.display,
        color: textColor.bright,
    },
    subtitle: {
        ...typeScale.body,
        color: textColor.secondary,
        marginTop: spacing.titleToSubtitle,
    },

    fieldLabel: {
        ...typeScale.label,
        color: textColor.secondary,
        marginBottom: 8,
    },
    field: {
        flexDirection: 'row',
        alignItems: 'center',
        height: control.height,
        paddingHorizontal: 14,
        borderRadius: radius.control,
        backgroundColor: surface.card,
        borderWidth: 1,
        borderColor: border.hairline,
    },
    fieldIcon: {
        width: 28,
        alignItems: 'flex-start',
        justifyContent: 'center',
    },
    fieldInput: {
        flex: 1,
        height: '100%',
        fontSize: 15,
        color: textColor.primary,
        paddingHorizontal: 0,
        paddingVertical: 0,
    },
    fieldTrailing: {
        width: 24,
        height: '100%',
        alignItems: 'flex-end',
        justifyContent: 'center',
    },
    fieldTrailingButton: {
        width: 24,
        height: '100%',
        alignItems: 'flex-end',
        justifyContent: 'center',
    },
    fieldHelper: {
        ...typeScale.label,
        color: textColor.muted,
        marginTop: 8,
    },
    fieldHelperOk: {
        color: accent.light,
    },

    consentRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 10,
    },
    checkbox: {
        width: 20,
        height: 20,
        borderRadius: radius.checkbox,
        backgroundColor: surface.subtle,
        borderWidth: 1,
        borderColor: border.hairline,
        alignItems: 'center',
        justifyContent: 'center',
    },
    checkboxChecked: {
        backgroundColor: accent.base,
        borderColor: accent.base,
    },
    consentText: {
        ...typeScale.meta,
        flex: 1,
        color: textColor.muted,
    },
    inlineLink: {
        color: accent.light,
        fontWeight: '600',
    },

    error: {
        backgroundColor: danger.wash,
        borderWidth: 1,
        borderColor: danger.border,
        borderRadius: radius.control,
        paddingHorizontal: 14,
        paddingVertical: 12,
    },
    errorText: {
        ...typeScale.label,
        color: danger.base,
    },

    button: {
        height: control.height,
        borderRadius: radius.control,
        backgroundColor: accent.base,
        alignItems: 'center',
        justifyContent: 'center',
    },
    buttonDisabled: {
        backgroundColor: surface.subtle,
        borderWidth: 1,
        borderColor: border.hairline,
    },
    buttonText: {
        ...typeScale.button,
        color: accent.onAccent,
    },
    buttonTextDisabled: {
        color: textColor.secondary,
    },

    divider: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        marginVertical: spacing.divider,
    },
    dividerLine: {
        flex: 1,
        height: 1,
        backgroundColor: border.hairline,
    },
    dividerText: {
        ...typeScale.label,
        color: textColor.muted,
    },

    social: {
        gap: spacing.social,
    },
    appleButton: {
        width: '100%',
        height: control.socialHeight,
    },
    googleButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        height: control.socialHeight,
        borderRadius: radius.control,
        backgroundColor: surface.subtle,
        borderWidth: 1,
        borderColor: border.hairline,
    },
    googleGlyph: {
        fontSize: 16,
        lineHeight: 20,
        fontWeight: '700',
        color: textColor.primary,
    },
    googleLabel: {
        fontSize: 14,
        lineHeight: 20,
        fontWeight: '600',
        color: textColor.primary,
    },
    socialTall: { height: control.height },
    googleLabelTall: { fontSize: typeScale.button.fontSize, lineHeight: typeScale.button.lineHeight },

    footer: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 4,
        alignItems: 'center',
        justifyContent: 'center',
        paddingTop: spacing.divider,
    },
    footerText: {
        ...typeScale.body,
        color: textColor.secondary,
    },
    footerLink: {
        ...typeScale.body,
        fontWeight: '600',
        color: accent.light,
    },
});
