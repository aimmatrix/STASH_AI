// components/onboarding/plan/ui/PlanField.tsx
//
// The text field the plan screens use for email, password and codes.
//
// It sits on the field grid in planStyles (icon 16px in, text 48px in), so a
// code field, an email field and the "Have a code?" row above them line up
// exactly. There is no label above it: the icon and the placeholder say what
// goes in, and the placeholder doubles as the screen reader's label.
//
// Focus and error are border colours only. A shadow toggled on a View that
// holds a TextInput drops the iOS keyboard (see planStyles.fieldFocus).

import { Eye, EyeOff, type LucideIcon } from 'lucide-react-native';
import React, { forwardRef, useState } from 'react';
import { View } from 'react-native';
import { accent, text as textToken } from '../../../../constants/designTokens';
import { Pressable } from '../../../Pressable';
import { TextInput, type AppTextInputProps } from '../../../TextInput';
import { t } from './format';
import { FIELD_ICON, planStyles as p } from './planStyles';

export type PlanFieldProps = AppTextInputProps & {
    icon: LucideIcon;
    /** Lit border and icon without focus: the code field while it is open. */
    active?: boolean;
    error?: boolean;
    /** Masks the text and adds the show/hide toggle. */
    secure?: boolean;
    /** Right-hand control when not secure (a check, a collapse chevron). */
    trailing?: React.ReactNode;
};

export const PlanField = forwardRef<TextInput, PlanFieldProps>(function PlanField(
    {
        icon: Icon,
        active = false,
        error = false,
        secure = false,
        trailing,
        style,
        placeholder,
        accessibilityLabel,
        onFocus,
        onBlur,
        ...props
    },
    ref,
) {
    const [focused, setFocused] = useState(false);
    const [hidden, setHidden] = useState(true);
    const lit = (focused || active) && !error;
    const label = accessibilityLabel ?? placeholder;
    const iconProps = { size: FIELD_ICON, color: textToken.secondary, strokeWidth: 1.75 };

    return (
        <View style={[p.field, lit && p.fieldFocus, error && p.fieldError]}>
            <Icon {...iconProps} color={lit ? accent.light : textToken.secondary} />
            <TextInput
                ref={ref}
                placeholder={placeholder}
                placeholderTextColor={textToken.muted}
                // TextInput translates its placeholder but not this label.
                accessibilityLabel={label ? t(label) : undefined}
                // Like AuthField: no input accessory. The return key and the
                // footer's Done row (PlanFooter) dismiss the keyboard.
                doneAccessory={false}
                {...props}
                onFocus={(e) => { setFocused(true); onFocus?.(e); }}
                onBlur={(e) => { setFocused(false); onBlur?.(e); }}
                secureTextEntry={secure && hidden}
                // `visible-password` keeps Android from re-masking a revealed password.
                keyboardType={secure && !hidden ? 'visible-password' : props.keyboardType}
                style={[p.fieldInput, p.fieldText, style]}
            />
            {secure ? (
                <Pressable
                    onPress={() => setHidden((value) => !value)}
                    hitSlop={12}
                    accessibilityRole="button"
                    accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
                >
                    {hidden ? <EyeOff {...iconProps} /> : <Eye {...iconProps} />}
                </Pressable>
            ) : trailing}
        </View>
    );
});

export default PlanField;
