import Slider from '@react-native-community/slider';
import { ArrowRight, ChevronDown } from 'lucide-react-native';
import React from 'react';
import { AppState, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SUPPORTED_CURRENCIES } from '../../../../constants/Currencies';
import { accent, border, surface, text as textToken } from '../../../../constants/designTokens';
import { translateUiString } from '../../../../lib/i18n/translationStore';
import { parseMoneyInput } from '../../../../lib/parseMoneyInput';
import { addDaysIso, formatWeekdayDayMonth } from '../../../../lib/plan/planMath';
import { HABIT_MAX_AMOUNT, HABIT_MAX_DAYS, habitCalendar, habitRows, habitSliderMax, type HabitCard, type HabitRow } from '../../../../lib/plan/swipeV3';
import { calendarDaysBetweenKeys } from '../../../../utils/calendarDays';
import { Pressable } from '../../../Pressable';
import { Text } from '../../../Text';
import { Disclosure } from '../../../ui/Disclosure';
import type { PlanDraft, PlanResult } from '../types';
import { PlanButton, PlanFooter } from '../ui/PlanFooter';
import { Rise } from '../ui/Rise';
import { StepHeader } from '../ui/StepHeader';
import { SwipeDeck } from '../ui/SwipeDeck';
import { HabitIllustration, HABIT_PALETTES } from '../ui/HabitIllustration';
import { StashBrand } from '../ui/StashBrand';
import { formatMoney, tf } from '../ui/format';
import { planStyles as p } from '../ui/planStyles';
import { useReducedMotion } from '../ui/useReducedMotion';

function Frame({ children, footer, onBack, trailing, stickyFooter = false }: { children: React.ReactNode; footer: React.ReactNode; onBack?: () => void; trailing?: React.ReactNode; stickyFooter?: boolean }) {
    const insets = useSafeAreaInsets();
    const { fontScale } = useWindowDimensions();
    // Re-measure native text when Dynamic Type changes while the app is open.
    return <KeyboardAvoidingView key={fontScale} style={[p.screen, s.frame]} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View pointerEvents="none" style={s.ambient} />
        <View style={{ height: Math.max(insets.top, 20) }} />
        {onBack ? <StepHeader onBack={onBack} trailing={<StashBrand />} /> : <View style={s.introHeader}><StashBrand />{trailing}</View>}
        <ScrollView style={p.scroll} contentContainerStyle={[s.body, { paddingBottom: Math.max(insets.bottom, 24) }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>{onBack && trailing}{children}{fontScale > 1.5 && !stickyFooter && footer && <PlanFooter>{footer}</PlanFooter>}</ScrollView>
        {(fontScale <= 1.5 || stickyFooter) && footer && <PlanFooter>{footer}</PlanFooter>}
    </KeyboardAvoidingView>;
}
function FanCard({ index }: { index: number }) {
    const reduced = useReducedMotion();
    const enter = useSharedValue(reduced ? 1 : 0);
    const nudge = useSharedValue(0);
    React.useEffect(() => {
        const animate = (active: boolean) => {
            cancelAnimation(enter); cancelAnimation(nudge); nudge.value = 0;
            enter.value = 1;
            if (!active || reduced) return;
            enter.value = 0;
            enter.value = withDelay(index * 120, withTiming(1, { duration: 650, easing: Easing.out(Easing.cubic) }));
            if (index === 2) nudge.value = withDelay(1600, withRepeat(withSequence(
                withTiming(1, { duration: 600, easing: Easing.inOut(Easing.cubic) }),
                withDelay(400, withTiming(0, { duration: 600, easing: Easing.inOut(Easing.cubic) })),
                withDelay(1100, withTiming(0, { duration: 1 })),
            ), -1));
        };
        animate(AppState.currentState === 'active');
        const sub = AppState.addEventListener('change', state => animate(state === 'active'));
        return () => { sub.remove(); cancelAnimation(enter); cancelAnimation(nudge); };
    }, [enter, index, nudge, reduced]);
    const style = useAnimatedStyle(() => ({ opacity: enter.value, transform: [
        { translateY: (1 - enter.value) * 65 + (index < 2 ? 16 : -nudge.value * 8) },
        { translateX: index === 0 ? -60 * enter.value : index === 1 ? 60 * enter.value : nudge.value * 48 },
        { rotate: `${index === 0 ? -11 * enter.value : index === 1 ? 11 * enter.value : 10 * nudge.value}deg` },
        { scale: 0.8 + enter.value * 0.2 },
    ] }));
    const stamp = useAnimatedStyle(() => ({ opacity: nudge.value }));
    return <Animated.View style={[s.fanCard, index === 2 && s.frontCard, style]}>
        {index === 2 ? <HabitIllustration id="going_out" compact /> : <View style={s.fanMotif}>{[0, 1, 2].map(n => <View key={n} style={[s.fanLine, { width: 56 + n * 12 }]} />)}</View>}
        {index === 2 && <><Text allowFontScaling={false} style={s.fanQuestion}>Eat out sometimes?</Text><Animated.View style={[s.fanStamp, stamp]}><Text allowFontScaling={false} style={s.stampText}>Yes</Text></Animated.View></>}
    </Animated.View>;
}
export function SwipeIntroScreen({ onStart, onLogIn, onOpenLocale, localeLabel, devPicker }: { onStart: () => void; onLogIn: () => void; onOpenLocale: () => void; localeLabel: string; devPicker?: React.ReactNode }) {
    return <Frame trailing={<Pressable onPress={onOpenLocale} style={s.locale} accessibilityRole="button" accessibilityLabel={translateUiString('Language and currency')}><Text translate={false} style={p.labelPrimary}>{localeLabel}</Text><ChevronDown size={14} color={textToken.secondary} /></Pressable>}
        footer={<>{devPicker}<PlanButton title="Start" onPress={onStart} trailing={<ArrowRight size={19} color={accent.onAccent} />} /><Pressable onPress={onLogIn} style={s.quiet} accessibilityRole="link" accessibilityLabel={translateUiString('Log in')}><Text style={p.labelAccent}>Log in</Text></Pressable></>}>
        <View style={s.fan} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">{[0, 1, 2].map(index => <FanCard key={index} index={index} />)}</View>
        <Rise><Text style={[s.title, p.center]}>Let’s learn how you spend.</Text><Text style={[s.lead, p.center]}>6 quick questions.</Text><Text style={[s.lead, p.center]}>Swipe right for yes, left for no.</Text></Rise>
    </Frame>;
}
export function HabitCardsScreen({ card, index, onAnswer, onBack }: { card: HabitCard; index: number; onAnswer: (yes: boolean, method?: 'swipe' | 'button') => void; onBack: () => void }) {
    const { height, fontScale } = useWindowDimensions();
    const palette = HABIT_PALETTES[card.id] ?? HABIT_PALETTES.rent;
    return <Frame onBack={onBack} footer={null}>
        <View style={s.progressBlock}>
            <View style={s.progressHeading}><Text style={s.eyebrow}>6 quick questions.</Text><Text style={p.label} translate={false}>{tf('{current} of {total}', { '{current}': String(index + 1), '{total}': '6' })}</Text></View>
            <View style={s.progressTrack} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">{Array.from({ length: 6 }, (_, n) => <View key={n} style={[s.progressSegment, n <= index && { backgroundColor: n === index ? palette.light : accent.base }]} />)}</View>
        </View>
        <Text style={[p.label, p.center]}>Swipe right for yes, left for no.</Text>
        <SwipeDeck key={card.id} cardKey={card.id} onAnswer={onAnswer} polished accentColor={palette.light}
            artwork={fontScale <= 1.8 ? <HabitIllustration id={card.id} compact={height < 740 || fontScale > 1.3} /> : undefined}>
            <View style={s.cardContent}>
                <Text style={[s.category, { color: palette.light }]}>{card.title}</Text>
                <Text accessibilityRole="header" style={[s.cardQuestion, p.center]}>{card.question}</Text>
                <Text style={[s.cardDetail, p.center]}>{card.line}</Text>
            </View>
        </SwipeDeck>
    </Frame>;
}
export function SwipeCurrencyScreen({ code, symbol, onChoose, onBack, onNext }: { code: string; symbol: string; onChoose: () => void; onBack: () => void; onNext: () => void }) {
    const currency = SUPPORTED_CURRENCIES[code as keyof typeof SUPPORTED_CURRENCIES];
    return <Frame onBack={onBack} footer={<PlanButton title="Use this currency" onPress={onNext} />}>
        <Text style={s.title}>Which currency do you use?</Text>
        <Pressable onPress={onChoose} style={s.currencyRow} accessibilityRole="button" accessibilityLabel={tf('Change currency: {currency}', { '{currency}': `${code} ${symbol}` })}>
            <Text style={s.currencySymbol} translate={false}>{symbol}</Text><View style={p.rowFill}><Text style={p.bodyStrong} translate={false}>{code}</Text><Text style={p.label}>{currency?.name ?? code}</Text></View><ChevronDown size={20} color={accent.light} />
        </Pressable>
    </Frame>;
}
export function SwipeBalanceScreen({ value, symbol, currencyCode, onChange, onBack, onNext }: { value: string; symbol: string; currencyCode?: string; onChange: (value: string) => void; onBack: () => void; onNext: () => void }) {
    const amount = parseMoneyInput(value, currencyCode);
    const ready = value.trim() !== '' && Number.isFinite(amount) && amount >= 0 && amount <= 10_000_000;
    return <Frame stickyFooter onBack={onBack} footer={<PlanButton title="Choose my next payday" labelMaxFontSizeMultiplier={2} disabled={!ready} onPress={onNext} />}>
        <Text maxFontSizeMultiplier={1.8} style={s.title}>How much is in your bank right now?</Text>
        <View style={s.moneyField}><Text maxFontSizeMultiplier={1.6} style={s.currencySymbol} translate={false}>{symbol}</Text><TextInput
            maxFontSizeMultiplier={1.6} style={s.input} value={value} onChangeText={onChange} keyboardType="decimal-pad" selectTextOnFocus maxLength={16}
            accessibilityLabel={translateUiString('Money in your bank')} placeholder={translateUiString('Enter amount')} placeholderTextColor={textToken.muted} />
        </View>
        {value.trim() !== '' && !ready && <Text style={p.labelDanger}>Enter an amount between 0 and 10,000,000.</Text>}
    </Frame>;
}
/** Seven columns on a 390pt phone: past ~1.3x a two-digit date or "okt" wraps (AX5 showed "1/0", "no/v"). */
const CALENDAR_FONT_CAP = 1.3;
export function SwipePaydayScreen({ today, draft, onPick, onBack, onMake }: { today: string; draft: PlanDraft; onPick: (date: string) => void; onBack: () => void; onMake: () => void }) {
    const selected = draft.dateMode === 'date' ? draft.endDate : null;
    const [weeks, setWeeks] = React.useState(() => selected ? Math.min(26, Math.max(6, Math.ceil(calendarDaysBetweenKeys(today, selected) / 42) * 6)) : 6);
    const { fontScale = 1 } = useWindowDimensions();
    const cells = habitCalendar(today, weeks);
    const lastDay = addDaysIso(today, HABIT_MAX_DAYS);
    const ready = selected !== null && selected > today && selected <= lastDay;
    return <Frame onBack={onBack} footer={<><Text style={[p.label, p.center]} translate={false}>{ready ? tf(calendarDaysBetweenKeys(today, selected) === 1 ? '{date} · in 1 day' : '{date} · in {days} days', { '{date}': formatWeekdayDayMonth(selected, draft.languageCode), '{days}': String(calendarDaysBetweenKeys(today, selected)) }) : ''}</Text><PlanButton title="Make my plan" disabled={!ready} onPress={onMake} /></>}>
        <Text style={s.title}>When do you next get money?</Text><Text style={s.lead}>Your pay, loan or allowance.</Text>
        <View style={s.calendar}><View style={s.calendarGrid}>{['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(day => <View key={day} style={s.dayCell}><Text style={s.weekday} maxFontSizeMultiplier={CALENDAR_FONT_CAP} numberOfLines={1}>{translateUiString(day).slice(0, 1)}</Text></View>)}</View>
            <View style={s.calendarGrid}>{cells.map(iso => {
                const disabled = iso <= today || iso > lastDay;
                const date = new Date(`${iso}T12:00:00`);
                const chosen = iso === selected;
                const month = date.getDate() === 1 || iso === cells[0] ? new Intl.DateTimeFormat(draft.languageCode, { month: 'short' }).format(date) : '';
                return <Pressable key={iso} style={[s.dayCell, { minHeight: Math.max(48, 38 * Math.min(fontScale, CALENDAR_FONT_CAP)) }]} disabled={disabled} onPress={() => onPick(iso)} accessibilityRole="button" accessibilityLabel={formatWeekdayDayMonth(iso, draft.languageCode)} accessibilityState={{ selected: chosen, disabled }}>
                    <View style={[s.dayDisc, chosen && s.dayChosen]}>{month !== '' && <Text translate={false} numberOfLines={1} maxFontSizeMultiplier={CALENDAR_FONT_CAP} style={[s.month, chosen && s.selectedText]}>{month}</Text>}<Text translate={false} numberOfLines={1} maxFontSizeMultiplier={CALENDAR_FONT_CAP} style={[p.labelPrimary, disabled && s.past, chosen && s.selectedText]}>{date.getDate()}</Text></View>
                </Pressable>;
            })}</View>
        </View>
        {weeks < 26 && <Pressable onPress={() => setWeeks(n => Math.min(26, n + 6))} style={s.quiet} accessibilityRole="button" accessibilityLabel={translateUiString('Show later dates')}><Text style={p.labelAccent}>Show later dates</Text></Pressable>}
    </Frame>;
}
/**
 * The website money check, offered where this variant has room for it (it has no
 * payments step). `found` = regular payments in the check; `added` = how many the
 * student has put in the plan (null = none yet). The only thing it does is open the
 * ordinary statement review: nothing is added from here.
 */
export interface SwipeMoneyCheck { found: number; added: number | null; onReview: () => void }

export function SwipePlanScreen({ draft, today, result, moneyCheck, onTune, onBack, onSave }: { draft: PlanDraft; today: string; result: PlanResult; moneyCheck?: SwipeMoneyCheck; onTune: (id: string, value: number) => void; onBack: () => void; onSave: () => void }) {
    const [open, setOpen] = React.useState<string | null>(null);
    const [invalid, setInvalid] = React.useState<Record<string, boolean>>({});
    const rows = habitRows(draft, today);
    const pending = rows.some(row => row.unit === null);
    const money = (n: number) => formatMoney(n, draft.currencySymbol, draft.languageCode);
    return <Frame onBack={onBack} footer={<>{pending && <Text style={p.label}>Add the amounts you pay to finish your plan.</Text>}{!pending && Object.values(invalid).some(Boolean) && <Text style={p.labelDanger}>Check the amount you entered.</Text>}<PlanButton title="Save my plan" disabled={pending || Object.values(invalid).some(Boolean)} onPress={onSave} /></>}>
        <Text style={s.title}>Here’s your plan.</Text>
        {rows.length > 0 && <Text style={p.label}>Estimates you can change.</Text>}
        <Rise><View style={[p.panel, s.hero]}><Text style={s.lead}>{pending ? 'Add your amounts to see your daily plan.' : 'You can spend'}</Text>
            {!pending && <><View style={s.heroAmount}><Text style={s.daily} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.25} translate={false}>{money(result.daily ?? 0)}</Text><Text style={p.bodyStrong}>a day</Text></View><Text style={p.label} translate={false}>{tf('until {date}', { '{date}': formatWeekdayDayMonth(draft.endDate, draft.languageCode) })}</Text></>}
            {result.kind === 'shortfall' && !pending && <Text style={p.labelAmber}>Your bills are more than you have right now.</Text>}
        </View></Rise>
        {moneyCheck && <View style={[p.panel, s.moneyCheck]}>
            <Text style={p.bodyStrong} translate={false}>{moneyCheck.added === null
                ? tf('We found {count} regular payments', { '{count}': String(moneyCheck.found) })
                : tf('{count} regular payments added · {file}', { '{count}': String(moneyCheck.added), '{file}': 'stashai.co.uk' })}</Text>
            <Text style={p.label}>From your money check on stashai.co.uk</Text>
            <PlanButton title="Review" variant={moneyCheck.added === null ? 'secondary' : 'quiet'} onPress={moneyCheck.onReview} />
        </View>}
        {rows.length === 0 && <Text style={s.lead}>Your balance is ready to plan.</Text>}
        {(['payment', 'spending'] as const).map(kind => {
            const group = rows.filter(row => row.card.kind === kind);
            return group.length > 0 && <View key={kind} style={p.stack10}><Text style={p.label}>{kind === 'payment' ? 'Bills first' : 'Spending until payday'}</Text><View style={p.card}>{group.map(row => <HabitPlanRow key={row.card.id} row={row} symbol={draft.currencySymbol} currencyCode={draft.currencyCode} language={draft.languageCode} open={open === row.card.id} onToggle={() => setOpen(open === row.card.id ? null : row.card.id)} onTune={value => onTune(row.card.id, value)} onValid={valid => setInvalid(previous => ({ ...previous, [row.card.id]: !valid }))} />)}</View></View>;
        })}
    </Frame>;
}
function HabitPlanRow({ row, symbol, currencyCode, language, open, onToggle, onTune, onValid }: { row: HabitRow; symbol: string; currencyCode?: string; language: string; open: boolean; onToggle: () => void; onTune: (value: number) => void; onValid: (valid: boolean) => void }) {
    const [typed, setTyped] = React.useState(row.unit === null ? '' : String(row.unit));
    const bill = row.card.kind === 'payment';
    // Manual foreign-currency entry must not be bounded by its own partial
    // input. Its accepted amount establishes a stable baseline for the slider.
    const [sliderBase, setSliderBase] = React.useState(row.unit ?? 1000);
    const max = habitSliderMax(row.typical === null ? { ...row, unit: sliderBase } : row);
    // The slider keeps its three-times-typical range; what is TYPED is limited only by the plan's
    // own ceiling, so a real rent above the slider's end can be entered (and is never clamped).
    const inputMax = HABIT_MAX_AMOUNT;
    const label = tf(bill ? '{name} each month' : '{name} until payday', { '{name}': translateUiString(row.card.title) });
    return <View style={s.planRow}>
        <Disclosure title={translateUiString(row.card.title)} expanded={open} onExpandedChange={onToggle}
            summary={row.unit === null ? translateUiString('Add amount') : formatMoney(row.total, symbol, language)}>
            {bill && row.count > 1 && row.unit !== null && <Text style={p.label} translate={false}>{tf('{count} payments of {amount}', { '{count}': String(row.count), '{amount}': formatMoney(row.unit, symbol, language) })}</Text>}
            {row.typical !== null && <Text style={p.label} translate={false}>{tf(bill ? 'Typical cost: {amount} a month' : 'Typical cost: {amount} until payday', { '{amount}': formatMoney(row.typical, symbol, language) })}</Text>}
            <Text style={p.label} translate={false}>{label}</Text>
            <View style={p.field}><Text style={p.labelPrimary} translate={false}>{symbol}</Text><TextInput style={[p.fieldInput, p.moneySmall]} accessibilityLabel={label} placeholder={translateUiString('Enter amount')} placeholderTextColor={textToken.muted} keyboardType="decimal-pad" value={typed} onChangeText={value => {
                setTyped(value);
                const n = parseMoneyInput(value, currencyCode);
                const valid = value.trim() !== '' && Number.isFinite(n) && n >= 0 && n <= inputMax;
                onValid(valid);
                if (valid) { setSliderBase(n); onTune(n); }
            }} /></View>
            {typed.trim() !== '' && (!Number.isFinite(parseMoneyInput(typed, currencyCode)) || parseMoneyInput(typed, currencyCode) < 0 || parseMoneyInput(typed, currencyCode) > inputMax) && <Text style={p.labelDanger} translate={false}>{tf('Enter an amount from {min} to {max}.', { '{min}': formatMoney(0, symbol, language), '{max}': formatMoney(inputMax, symbol, language) })}</Text>}
            <Slider minimumValue={0} maximumValue={max} step={bill && max >= 300 ? 5 : 1} value={Math.min(row.unit ?? 0, max)} onValueChange={value => { setTyped(String(value)); }} onSlidingComplete={value => { setTyped(String(value)); onValid(true); onTune(value); }} minimumTrackTintColor={accent.base} maximumTrackTintColor={surface.track} thumbTintColor={textToken.primary} accessibilityLabel={label} accessibilityValue={{ min: 0, max: Math.round(max), now: Math.round(Math.min(row.unit ?? 0, max)), text: formatMoney(row.unit, symbol, language) }} style={s.slider} />
        </Disclosure>
    </View>;
}
const s = StyleSheet.create({
    frame: { width: '100%', maxWidth: 520, alignSelf: 'center', backgroundColor: surface.flow },
    ambient: { position: 'absolute', top: -220, left: -120, width: 600, height: 520, borderRadius: 300, backgroundColor: '#173A32', opacity: 0.35 },
    body: { flexGrow: 1, padding: 24, gap: 18 },
    introHeader: { minHeight: 44, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 24, gap: 10 },
    title: { fontSize: 30, lineHeight: 37, fontWeight: '800', letterSpacing: -0.5, color: textToken.primary },
    lead: { fontSize: 17, lineHeight: 24, color: textToken.secondary },
    quiet: { minHeight: 44, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
    locale: { flexDirection: 'row', gap: 8, alignItems: 'center', minHeight: 44, paddingHorizontal: 12, borderRadius: 12, backgroundColor: surface.card },
    fan: { minHeight: 300, flexGrow: 1, alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
    fanCard: { position: 'absolute', width: 176, height: 228, borderRadius: 24, backgroundColor: surface.card, borderWidth: 1, borderColor: border.hairline, alignItems: 'center', justifyContent: 'center', gap: 4, shadowColor: '#000', shadowOpacity: 0.32, shadowRadius: 20, shadowOffset: { width: 0, height: 18 } },
    frontCard: { backgroundColor: '#203633', borderColor: '#507164' },
    fanMotif: { gap: 12, opacity: 0.4 },
    fanLine: { height: 7, backgroundColor: '#8BBBA7', borderRadius: 4 },
    fanQuestion: { fontSize: 17, fontWeight: '700', color: textToken.primary, textAlign: 'center', paddingHorizontal: 12 },
    fanStamp: { position: 'absolute', top: 16, start: 12, borderRadius: 8, borderWidth: 2, borderColor: accent.light, paddingHorizontal: 10, paddingVertical: 3, transform: [{ rotate: '-12deg' }] },
    stampText: { color: accent.light, fontWeight: '800', textTransform: 'uppercase' },
    cardContent: { alignItems: 'center', gap: 10, paddingBottom: 12 },
    cardQuestion: { fontSize: 28, lineHeight: 34, fontWeight: '700', letterSpacing: -0.7, color: '#F3F6EF' },
    cardDetail: { fontSize: 15, lineHeight: 22, color: '#AEBEBB' },
    category: { fontSize: 11, lineHeight: 16, fontWeight: '700', letterSpacing: 1.5, textTransform: 'uppercase' },
    progressBlock: { gap: 12 },
    progressHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
    eyebrow: { color: '#B4C8BF', fontSize: 13, lineHeight: 19, fontWeight: '600' },
    progressTrack: { flexDirection: 'row', gap: 6 },
    progressSegment: { flex: 1, height: 4, borderRadius: 2, backgroundColor: '#293C43' },
    currencyRow: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 20, borderWidth: 1, borderColor: border.accentStrong, borderRadius: 20, backgroundColor: surface.card },
    currencySymbol: { fontSize: 32, color: textToken.primary, fontWeight: '600' },
    moneyField: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 20, minHeight: 88, borderWidth: 1, borderColor: border.accentStrong, borderRadius: 20, backgroundColor: surface.card },
    input: { flex: 1, minWidth: 0, fontSize: 32, color: textToken.primary, paddingVertical: 8 },
    calendar: { padding: 8, borderRadius: 20, borderWidth: 1, borderColor: border.hairline, backgroundColor: surface.card },
    calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' },
    dayCell: { width: '14.285714%', minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    weekday: { fontSize: 13, color: textToken.secondary },
    dayDisc: { minWidth: 36, minHeight: 40, borderRadius: 22, padding: 4, alignItems: 'center', justifyContent: 'center' },
    dayChosen: { backgroundColor: accent.base },
    selectedText: { color: accent.onAccent, fontWeight: '700' },
    past: { color: '#4b5768' },
    month: { fontSize: 9, color: accent.light },
    hero: { padding: 22, gap: 8 },
    moneyCheck: { padding: 16, gap: 8 },
    heroAmount: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 10 },
    daily: { fontSize: 52, lineHeight: 60, fontWeight: '700', color: accent.light, letterSpacing: -2, flexShrink: 1, maxWidth: '100%' },
    planRow: { paddingHorizontal: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: border.divider },
    slider: { minHeight: 44, width: '100%' },
});
