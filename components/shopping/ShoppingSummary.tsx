import { View } from 'react-native';
import { Text } from '../Text';
import { formatMoneyAnyCurrency } from '../../constants/Currencies';
import { shoppingSummary, type ShoppingPlan } from '../../lib/shoppingLists';
import { SC, ss } from './ui';
import { fillTokens, translateUiString as t } from '../../lib/i18n/translationStore';

/**
 * What is left (or how far over), against the budget, then the one line that
 * explains the number: what it is estimated to cost, or paid plus still to buy.
 * Missing prices, unconfirmed purchases and any buffer stay visible, because
 * each one changes how far the headline can be trusted.
 */
export function ShoppingSummary({ plan, compact = false, completed = false }: { plan: ShoppingPlan; compact?: boolean; completed?: boolean }) {
    const summary = shoppingSummary(plan);
    const money = (n: number) => formatMoneyAnyCurrency(n, plan.currency_code);
    const total = completed ? summary.spent : summary.projected;
    const headroom = completed ? plan.budget - summary.spent : summary.headroom;
    const over = headroom < 0;
    // Unknown prices are never free: until they have one, "left" is only a ceiling.
    const uncertain = !completed && summary.unknown > 0;
    const fill = Math.min(100, plan.budget > 0 ? total / plan.budget * 100 : total > 0 ? 100 : 0);
    const headline = over ? fillTokens(t('{amount} over budget'), { '{amount}': money(-headroom) })
        : completed ? fillTokens(t('{amount} under budget'), { '{amount}': money(headroom) })
        : fillTokens(t(uncertain ? 'Up to {amount} left' : '{amount} left'), { '{amount}': money(headroom) });
    const detail = completed ? fillTokens(t('Paid {amount}'), { '{amount}': money(summary.spent) })
        : summary.purchasedCount > 0 ? fillTokens(t('Bought {paid} · still to buy {pending}'), { '{paid}': money(summary.spent), '{pending}': money(summary.remainingEstimate) })
        : fillTokens(t('Estimated cost {amount}'), { '{amount}': money(summary.projected) });
    const tone = over ? SC.red : uncertain ? SC.amber : SC.mint;
    const body = <>
        <View style={[ss.between, { flexWrap: 'wrap', rowGap: 2 }]}>
            <Text style={[compact ? ss.itemName : ss.heading, { color: tone }]} translate={false}>{headline}</Text>
            <Text style={ss.body} translate={false}>{fillTokens(t('Budget {budget}'), { '{budget}': money(plan.budget) })}</Text>
        </View>
        <View style={{ height: compact ? 6 : 8, backgroundColor: SC.border, borderRadius: 4, overflow: 'hidden' }}>
            <View style={{ height: compact ? 6 : 8, width: `${fill}%`, borderRadius: 4, backgroundColor: over ? SC.red : SC.mint }} />
        </View>
        <Text style={[ss.body, { color: SC.ink }]} translate={false}>{detail}</Text>
        {uncertain && <Text style={[ss.body, { color: SC.amber }]}>{summary.unknown === 1 ? t('1 item has no price yet, so the total is not complete.') : fillTokens(t('{count} items have no price yet, so the total is not complete.'), { '{count}': String(summary.unknown) })}</Text>}
        {!completed && summary.unconfirmedPurchases > 0 && <Text style={ss.body}>{summary.unconfirmedPurchases === 1 ? t('Add what you paid for 1 bought item to make the total exact.') : fillTokens(t('Add what you paid for {count} bought items to make the total exact.'), { '{count}': String(summary.unconfirmedPurchases) })}</Text>}
        {!completed && plan.buffer_percent > 0 && <Text style={ss.body}>{fillTokens(t('{amount} kept aside for price changes'), { '{amount}': money(summary.buffer) })}</Text>}
    </>;
    return compact ? <View style={{ gap: 8 }}>{body}</View> : <View style={[ss.card, { gap: 10 }]}>{body}</View>;
}
