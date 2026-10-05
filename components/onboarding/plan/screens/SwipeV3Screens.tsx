import Slider from '@react-native-community/slider';
import { ArrowRight, ChevronDown } from 'lucide-react-native';
import React from 'react';
import { AppState, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { SUPPORTED_CURRENCIES } from '../../../../constants/Currencies';
import { accent, border, surface, text as textToken } from '../../../../constants/designTokens';
import { translateUiString } from '../../../../lib/i18n/translationStore';
import { parseMoneyInput } from '../../../../lib/parseMoneyInput';
import { addDaysIso, formatWeekdayDayMonth } from '../../../../lib/plan/planMath';
import { HABIT_CARDS, HABIT_MAX_DAYS, habitCalendar, habitRows, habitSliderMax, type HabitCard, type HabitRow } from '../../../../lib/plan/swipeV3';
import { calendarDaysBetween } from '../../../../utils/calendarDays';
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

/** A soft pool of green light behind the top of every swipe screen; no edge to see. */
function AmbientGlow() {
    const id = React.useId().replace(/:/g, '');
    return <Svg pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={s.ambient} width={640} height={560} viewBox="0 0 640 560">
        <Defs><RadialGradient id={`${id}-glow`} cx="50%" cy="50%" rx="50%" ry="50%" fx="50%" fy="50%">
            <Stop offset="0" stopColor="#1E5A47" stopOpacity={0.45} />
            <Stop offset="0.5" stopColor="#1E5A47" stopOpacity={0.17} />
            <Stop offset="1" stopColor="#1E5A47" stopOpacity={0} />
        </RadialGradient></Defs>
        <Rect x="0" y="0" width="640" height="560" fill={`url(#${id}-glow)`} />
    </Svg>;
}
function Frame({ children, footer, onBack, trailing, center = false }: { children: React.ReactNode; footer: React.ReactNode; onBack?: () => void; trailing?: React.ReactNode; center?: boolean }) {
    const insets = useSafeAreaInsets();
    const { fontScale } = useWindowDimensions();
    const footerInScroll = fontScale > 1.5 && !!footer;
    // Re-measure native text when Dynamic Type changes while the app is open.
    return <KeyboardAvoidingView key={fontScale} style={[p.screen, s.frame]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <AmbientGlow />
        <View style={{ height: Math.max(insets.top, 20) }} />
        {onBack ? <StepHeader onBack={onBack} trailing={<StashBrand />} /> : <View style={s.introHeader}><StashBrand />{trailing}</View>}
        <ScrollView style={p.scroll} contentContainerStyle={[s.body, center && !footerInScroll && s.bodyCenter, { paddingBottom: Math.max(insets.bottom, 24) }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>{onBack && trailing}{children}{footerInScroll && <PlanFooter>{footer}</PlanFooter>}</ScrollView>
        {fontScale <= 1.5 && footer && <PlanFooter>{footer}</PlanFooter>}
    </KeyboardAvoidingView>;
}
const FAN_MS = 550;
const FAN_SIDES = [HABIT_CARDS[1], HABIT_CARDS[2]];
function FanCard({ index, swing }: { index: number; swing: SharedValue<number> }) {
    const reduced = useReducedMotion();
    const enter = useSharedValue(reduced ? 1 : 0);
    React.useEffect(() => {
        const animate = (active: boolean) => {
            cancelAnimation(enter);
            enter.value = 1;
            if (!active || reduced) return;
            enter.value = 0;
            enter.value = withDelay(index * 100, withTiming(1, { duration: 700, easing: Easing.out(Easing.back(1.15)) }));
        };
        animate(AppState.currentState === 'active');
        const sub = AppState.addEventListener('change', state => animate(state === 'active'));
        return () => { sub.remove(); cancelAnimation(enter); };
    }, [enter, index, reduced]);
    const front = index === 2;
    const style = useAnimatedStyle(() => {
        const e = enter.value;
        // The side card opposite the way the front card leaves grows a touch.
        const lean = index === 0 ? Math.max(swing.value, 0) : index === 1 ? Math.max(-swing.value, 0) : 0;
        return {
            opacity: Math.min(e, 1),
            transform: [
                { translateY: (1 - e) * 65 + (front ? 0 : 16) },
                { translateX: front ? swing.value * 56 : (index === 0 ? -60 : 60) * e },
                { rotate: `${front ? swing.value * 10 : (index === 0 ? -11 : 11) * e}deg` },
                { scale: 0.8 + e * 0.2 + lean * 0.04 },
            ],
        };
    });
    const yesStamp = useAnimatedStyle(() => ({ opacity: Math.max(swing.value, 0) }));
    const noStamp = useAnimatedStyle(() => ({ opacity: Math.max(-swing.value, 0) }));
    if (!front) {
        const card = FAN_SIDES[index];
        return <Animated.View style={[s.fanCard, s.sideCard, style]}>
            <View style={[s.fanClip, s.sideClip, { transform: [{ translateX: index === 0 ? -34 : 34 }] }]}><HabitIllustration id={card.id} compact /></View>
        </Animated.View>;
    }
    const lead = HABIT_CARDS[0];
    return <Animated.View style={[s.fanCard, style]}>
        <View style={s.fanClip}>
            <HabitIllustration id={lead.id} compact />
            <Text allowFontScaling={false} style={s.fanQuestion}>{lead.question}</Text>
        </View>
        <Animated.View pointerEvents="none" style={[s.fanEdge, yesStamp]} />
        <Animated.View style={[s.fanStamp, s.fanStampYes, yesStamp]}><Text allowFontScaling={false} style={[s.stampText, { color: accent.light }]}>Yes</Text></Animated.View>
        <Animated.View style={[s.fanStamp, s.fanStampNo, noStamp]}><Text allowFontScaling={false} style={[s.stampText, { color: '#cbd5e1' }]}>No</Text></Animated.View>
    </Animated.View>;
}
/** Three habit cards fan out, then the front one tilts right (yes) and left (no) on a loop. */
function IntroFan() {
    const reduced = useReducedMotion();
    const { height } = useWindowDimensions();
    const swing = useSharedValue(0);
    React.useEffect(() => {
        const ease = Easing.inOut(Easing.cubic);
        const run = (active: boolean) => {
            cancelAnimation(swing); swing.value = 0;
            if (!active || reduced) return;
            swing.value = withDelay(1200, withRepeat(withSequence(
                withTiming(1, { duration: FAN_MS, easing: ease }),
                withDelay(450, withTiming(0, { duration: FAN_MS, easing: ease })),
                withDelay(350, withTiming(-1, { duration: FAN_MS, easing: ease })),
                withDelay(450, withTiming(0, { duration: FAN_MS, easing: ease })),
                withDelay(1500, withTiming(0, { duration: 1 })),
            ), -1));
        };
        run(AppState.currentState === 'active');
        const sub = AppState.addEventListener('change', state => run(state === 'active'));
        return () => { sub.remove(); cancelAnimation(swing); };
    }, [reduced, swing]);
    return <View style={[s.fan, height < 740 && s.fanShort]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">{[0, 1, 2].map(index => <FanCard key={index} index={index} swing={swing} />)}</View>;
}
export function SwipeIntroScreen({ onStart, onLogIn, onOpenLocale, localeLabel }: { onStart: () => void; onLogIn: () => void; onOpenLocale: () => void; localeLabel: string }) {
    return <Frame center trailing={<Pressable onPress={onOpenLocale} style={s.locale} accessibilityRole="button" accessibilityLabel={translateUiString('Language and currency')}><Text translate={false} style={p.labelPrimary}>{localeLabel}</Text><ChevronDown size={14} color={textToken.secondary} /></Pressable>}
        footer={<><PlanButton title="Start" onPress={onStart} trailing={<ArrowRight size={19} color={accent.onAccent} />} /><Pressable onPress={onLogIn} style={s.quiet} accessibilityRole="link" accessibilityLabel={translateUiString('Log in')}><Text style={p.labelAccent}>Log in</Text></Pressable></>}>
        <IntroFan />
        <Rise style={s.introCopy}><Text style={[s.title, p.center]}>Let’s learn how you spend.</Text><Text style={[s.lead, p.center]}>6 quick questions.</Text><Text style={[s.lead, p.center]}>Swipe right for yes, left for no.</Text></Rise>
    </Frame>;
}
export function HabitCardsScreen({ card, index, onAnswer, onBack }: { card: HabitCard; index: number; onAnswer: (yes: boolean, method?: 'swipe' | 'button') => void; onBack: () => void }) {
    const { height, fontScale } = useWindowDimensions();
    const palette = HABIT_PALETTES[card.id] ?? HABIT_PALETTES.rent;
    return <Frame onBack={onBack} footer={null}>
        <View style={s.progressRow}>
            <View style={s.progressTrack} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">{Array.from({ length: 6 }, (_, n) => <View key={n} style={[s.progressSegment, n <= index && { backgroundColor: n === index ? palette.light : accent.base }]} />)}</View>
            <Text style={p.label} translate={false}>{tf('{current} of {total}', { '{current}': String(index + 1), '{total}': '6' })}</Text>
        </View>
        <Text style={[p.label, p.center, index > 0 && s.hintHidden]} accessibilityElementsHidden={index > 0} importantForAccessibility={index > 0 ? 'no-hide-descendants' : 'auto'}>Swipe right for yes, left for no.</Text>
        <View style={s.deckArea}>
        <SwipeDeck key={card.id} cardKey={card.id} onAnswer={onAnswer} polished accentColor={palette.light}
            artwork={fontScale <= 1.8 ? <HabitIllustration id={card.id} compact={height < 740 || fontScale > 1.3} /> : undefined}>
            <View style={s.cardContent}>
                <Text style={[s.category, { color: palette.light }]}>{card.title}</Text>
                <Text accessibilityRole="header" style={[s.cardQuestion, p.center]}>{card.question}</Text>
                <Text style={[s.cardDetail, p.center]}>{card.line}</Text>
            </View>
        </SwipeDeck>
        </View>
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
export function SwipeBalanceScreen({ value, symbol, onChange, onBack, onNext }: { value: string; symbol: string; onChange: (value: string) => void; onBack: () => void; onNext: () => void }) {
    const amount = parseMoneyInput(value);
    const ready = value.trim() !== '' && Number.isFinite(amount) && amount >= 0 && amount <= 10_000_000;
    return <Frame onBack={onBack} footer={<PlanButton title="Choose my next payday" disabled={!ready} onPress={onNext} />}>
        <Text style={s.title}>How much is in your bank right now?</Text>
        <View style={s.moneyField}><Text style={s.currencySymbol} translate={false}>{symbol}</Text><TextInput
            style={s.input} value={value} onChangeText={onChange} keyboardType="decimal-pad" selectTextOnFocus maxLength={16}
            accessibilityLabel={translateUiString('Money in your bank')} placeholder={translateUiString('Enter amount')} placeholderTextColor={textToken.muted} />
        </View>
        {value.trim() !== '' && !ready && <Text style={p.labelDanger}>Enter an amount between 0 and 10,000,000.</Text>}
    </Frame>;
}
export function SwipePaydayScreen({ today, draft, onPick, onBack, onMake }: { today: string; draft: PlanDraft; onPick: (date: string) => void; onBack: () => void; onMake: () => void }) {
    const selected = draft.dateMode === 'date' ? draft.endDate : null;
    const [weeks, setWeeks] = React.useState(() => selected ? Math.min(26, Math.max(6, Math.ceil(calendarDaysBetween(today, selected) / 42) * 6)) : 6);
    const { fontScale = 1 } = useWindowDimensions();
    const cells = habitCalendar(today, weeks);
    const lastDay = addDaysIso(today, HABIT_MAX_DAYS);
    const ready = selected !== null && selected > today && selected <= lastDay;
    return <Frame onBack={onBack} footer={<><Text style={[p.label, p.center]} translate={false}>{ready ? tf(calendarDaysBetween(today, selected) === 1 ? '{date} · in 1 day' : '{date} · in {days} days', { '{date}': formatWeekdayDayMonth(selected, draft.languageCode), '{days}': String(calendarDaysBetween(today, selected)) }) : ''}</Text><PlanButton title="Make my plan" disabled={!ready} onPress={onMake} /></>}>
        <Text style={s.title}>When do you next get money?</Text><Text style={s.lead}>Your pay, loan or allowance.</Text>
        <View style={s.calendar}><View style={s.calendarGrid}>{['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(day => <View key={day} style={s.dayCell}><Text style={s.weekday}>{translateUiString(day).slice(0, 1)}</Text></View>)}</View>
            <View style={s.calendarGrid}>{cells.map(iso => {
                const disabled = iso <= today || iso > lastDay;
                const date = new Date(`${iso}T12:00:00`);
                const chosen = iso === selected;
                const month = date.getDate() === 1 || iso === cells[0] ? new Intl.DateTimeFormat(draft.languageCode, { month: 'short' }).format(date) : '';
                return <Pressable key={iso} style={[s.dayCell, { minHeight: Math.max(48, 38 * fontScale) }]} disabled={disabled} onPress={() => onPick(iso)} accessibilityRole="button" accessibilityLabel={formatWeekdayDayMonth(iso, draft.languageCode)} accessibilityState={{ selected: chosen, disabled }}>
                    <View style={[s.dayDisc, chosen && s.dayChosen]}>{month !== '' && <Text translate={false} style={[s.month, chosen && s.selectedText]}>{month}</Text>}<Text translate={false} style={[p.labelPrimary, disabled && s.past, chosen && s.selectedText]}>{date.getDate()}</Text></View>
                </Pressable>;
            })}</View>
        </View>
        {weeks < 26 && <Pressable onPress={() => setWeeks(n => Math.min(26, n + 6))} style={s.quiet} accessibilityRole="button" accessibilityLabel={translateUiString('Show later dates')}><Text style={p.labelAccent}>Show later dates</Text></Pressable>}
    </Frame>;
}
export function SwipePlanScreen({ draft, today, result, onTune, onBack, onSave }: { draft: PlanDraft; today: string; result: PlanResult; onTune: (id: string, value: number) => void; onBack: () => void; onSave: () => void }) {
    const [open, setOpen] = React.useState<string | null>(null);
    const [invalid, setInvalid] = React.useState<Record<string, boolean>>({});
    const rows = habitRows(draft, today);
    const pending = rows.some(row => row.unit === null);
    const money = (n: number) => formatMoney(n, draft.currencySymbol);
    return <Frame onBack={onBack} footer={<>{pending && <Text style={p.label}>Add the amounts you pay to finish your plan.</Text>}{!pending && Object.values(invalid).some(Boolean) && <Text style={p.labelDanger}>Check the amount you entered.</Text>}<PlanButton title="Save my plan" disabled={pending || Object.values(invalid).some(Boolean)} onPress={onSave} /></>}>
        <Text style={s.title}>Here’s your plan.</Text>
        {rows.length > 0 && <Text style={p.label}>Estimates you can change.</Text>}
        <Rise><View style={[p.panel, s.hero]}><Text style={s.lead}>{pending ? 'Add your amounts to see your daily plan.' : 'You can spend'}</Text>
            {!pending && <><View style={s.heroAmount}><Text style={s.daily} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.25} translate={false}>{money(result.daily ?? 0)}</Text><Text style={p.bodyStrong}>a day</Text></View><Text style={p.label} translate={false}>{tf('until {date}', { '{date}': formatWeekdayDayMonth(draft.endDate, draft.languageCode) })}</Text></>}
            {result.kind === 'shortfall' && !pending && <Text style={p.labelAmber}>Your bills are more than you have right now.</Text>}
        </View></Rise>
        {rows.length === 0 && <Text style={s.lead}>Your balance is ready to plan.</Text>}
        {(['payment', 'spending'] as const).map(kind => {
            const group = rows.filter(row => row.card.kind === kind);
            return group.length > 0 && <View key={kind} style={p.stack10}><Text style={p.label}>{kind === 'payment' ? 'Bills first' : 'Spending until payday'}</Text><View style={p.card}>{group.map(row => <HabitPlanRow key={row.card.id} row={row} symbol={draft.currencySymbol} open={open === row.card.id} onToggle={() => setOpen(open === row.card.id ? null : row.card.id)} onTune={value => onTune(row.card.id, value)} onValid={valid => setInvalid(previous => ({ ...previous, [row.card.id]: !valid }))} />)}</View></View>;
        })}
    </Frame>;
}
function HabitPlanRow({ row, symbol, open, onToggle, onTune, onValid }: { row: HabitRow; symbol: string; open: boolean; onToggle: () => void; onTune: (value: number) => void; onValid: (valid: boolean) => void }) {
    const [typed, setTyped] = React.useState(row.unit === null ? '' : String(row.unit));
    const bill = row.card.kind === 'payment';
    // Manual foreign-currency entry must not be bounded by its own partial
    // input. Its accepted amount establishes a stable baseline for the slider.
    const [sliderBase, setSliderBase] = React.useState(row.unit ?? 1000);
    const max = habitSliderMax(row.typical === null ? { ...row, unit: sliderBase } : row);
    const inputMax = row.typical === null ? 10_000_000 : max;
    const label = tf(bill ? '{name} each month' : '{name} until payday', { '{name}': translateUiString(row.card.title) });
    return <View style={s.planRow}>
        <Disclosure title={translateUiString(row.card.title)} expanded={open} onExpandedChange={onToggle}
            summary={row.unit === null ? translateUiString('Add amount') : formatMoney(row.total, symbol)}>
            {bill && row.count > 1 && row.unit !== null && <Text style={p.label} translate={false}>{tf('{count} payments of {amount}', { '{count}': String(row.count), '{amount}': formatMoney(row.unit, symbol) })}</Text>}
            {row.typical !== null && <Text style={p.label} translate={false}>{tf(bill ? 'Typical cost: {amount} a month' : 'Typical cost: {amount} until payday', { '{amount}': formatMoney(row.typical, symbol) })}</Text>}
            <Text style={p.label} translate={false}>{label}</Text>
            <View style={p.field}><Text style={p.labelPrimary} translate={false}>{symbol}</Text><TextInput style={[p.fieldInput, p.moneySmall]} accessibilityLabel={label} placeholder={translateUiString('Enter amount')} placeholderTextColor={textToken.muted} keyboardType="decimal-pad" value={typed} onChangeText={value => {
                setTyped(value);
                const n = parseMoneyInput(value);
                const valid = value.trim() !== '' && Number.isFinite(n) && n >= 0 && n <= inputMax;
                onValid(valid);
                if (valid) { setSliderBase(n); onTune(n); }
            }} /></View>
            {typed.trim() !== '' && (!Number.isFinite(parseMoneyInput(typed)) || parseMoneyInput(typed) < 0 || parseMoneyInput(typed) > inputMax) && <Text style={p.labelDanger} translate={false}>{tf('Enter an amount from {min} to {max}.', { '{min}': formatMoney(0, symbol), '{max}': formatMoney(inputMax, symbol) })}</Text>}
            <Slider minimumValue={0} maximumValue={max} step={bill && max >= 300 ? 5 : 1} value={row.unit ?? 0} onValueChange={value => { setTyped(String(value)); }} onSlidingComplete={value => { setTyped(String(value)); onValid(true); onTune(value); }} minimumTrackTintColor={accent.base} maximumTrackTintColor={surface.track} thumbTintColor={textToken.primary} accessibilityLabel={label} accessibilityValue={{ min: 0, max, now: row.unit ?? 0, text: formatMoney(row.unit, symbol) }} style={s.slider} />
        </Disclosure>
    </View>;
}
const s = StyleSheet.create({
    frame: { width: '100%', maxWidth: 520, alignSelf: 'center', backgroundColor: '#0D1923' },
    ambient: { position: 'absolute', top: -230, left: '50%', marginLeft: -320, width: 640, height: 560 },
    body: { flexGrow: 1, padding: 24, gap: 18 },
    bodyCenter: { justifyContent: 'center' },
    introHeader: { minHeight: 44, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 24, gap: 10 },
    title: { fontSize: 30, lineHeight: 37, fontWeight: '800', letterSpacing: -0.5, color: textToken.primary },
    lead: { fontSize: 17, lineHeight: 24, color: textToken.secondary },
    quiet: { minHeight: 44, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
    locale: { flexDirection: 'row', gap: 8, alignItems: 'center', minHeight: 44, paddingHorizontal: 12, borderRadius: 12, backgroundColor: surface.card },
    fan: { height: 300, alignItems: 'center', justifyContent: 'center' },
    fanShort: { height: 262 },
    fanCard: { position: 'absolute', width: 176, height: 228, borderRadius: 24, backgroundColor: '#1A2C32', borderWidth: 1, borderColor: '#3B5153', shadowColor: '#000', shadowOpacity: 0.32, shadowRadius: 20, shadowOffset: { width: 0, height: 18 } },
    sideCard: { backgroundColor: '#13232A', borderColor: '#2A3F43' },
    fanClip: { ...StyleSheet.absoluteFillObject, borderRadius: 23, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', gap: 6 },
    sideClip: { opacity: 0.5, gap: 0 },
    fanQuestion: { fontSize: 16, lineHeight: 21, fontWeight: '700', color: textToken.primary, textAlign: 'center', paddingHorizontal: 14 },
    fanEdge: { ...StyleSheet.absoluteFillObject, borderRadius: 24, borderWidth: 2, borderColor: accent.light, shadowColor: accent.light, shadowOpacity: 0.5, shadowRadius: 12, shadowOffset: { width: 0, height: 0 } },
    fanStamp: { position: 'absolute', top: 14, borderRadius: 8, borderWidth: 2, paddingHorizontal: 10, paddingVertical: 2 },
    fanStampYes: { start: 10, borderColor: accent.light, backgroundColor: '#163A2E', transform: [{ rotate: '-10deg' }] },
    fanStampNo: { end: 10, borderColor: '#cbd5e1', backgroundColor: '#33343A', transform: [{ rotate: '10deg' }] },
    stampText: { fontWeight: '800', fontSize: 16, lineHeight: 22, textTransform: 'uppercase', letterSpacing: 1 },
    introCopy: { gap: 8 },
    cardContent: { alignItems: 'center', gap: 10, paddingBottom: 12 },
    cardQuestion: { fontSize: 26, lineHeight: 32, fontWeight: '700', letterSpacing: -0.6, color: '#F3F6EF' },
    cardDetail: { fontSize: 15, lineHeight: 22, color: '#AEBEBB' },
    category: { fontSize: 11, lineHeight: 16, fontWeight: '700', letterSpacing: 1.2, textTransform: 'uppercase' },
    hintHidden: { opacity: 0 },
    deckArea: { flexGrow: 1, justifyContent: 'center' },
    progressRow: { marginTop: -12, flexDirection: 'row', alignItems: 'center', gap: 12 },
    progressTrack: { flex: 1, flexDirection: 'row', gap: 6 },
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
    heroAmount: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 10 },
    daily: { fontSize: 52, lineHeight: 60, fontWeight: '700', color: accent.light, letterSpacing: -2, flexShrink: 1, maxWidth: '100%' },
    planRow: { paddingHorizontal: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: border.divider },
    slider: { minHeight: 44, width: '100%' },
});
