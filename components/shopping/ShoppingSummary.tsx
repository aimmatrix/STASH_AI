import { View } from 'react-native';
import { Text } from '../Text';
import { formatMoneyAnyCurrency } from '../../constants/Currencies';
import { shoppingSummary, type ShoppingPlan } from '../../lib/shoppingLists';
import { SC, ss } from './ui';
import { fillTokens, translateUiString as t } from '../../lib/i18n/translationStore';

/** One number, one bar, one line: what this list costs against what it may spend. */
export function ShoppingSummary({ plan, completed = false }: { plan: ShoppingPlan; compact?: boolean; completed?: boolean }) {
    const summary = shoppingSummary(plan);
    const money = (n: number) => formatMoneyAnyCurrency(n, plan.currency_code);
    const total = completed ? summary.spent : summary.projected;
    const headroom = completed ? plan.budget - summary.spent : summary.headroom;
    const over = headroom < 0;
    const uncertain = !completed && (summary.unknown > 0 || summary.unconfirmedPurchases > 0);
    const fill = Math.min(100, plan.budget > 0 ? total / plan.budget * 100 : total > 0 ? 100 : 0);
    return <View style={ss.card}>
        <View style={ss.between}><Text style={ss.heading} translate={false}>{money(total)}</Text><Text style={ss.body}>{fillTokens(t(completed ? 'paid from {budget}' : uncertain ? 'estimated so far of {budget}' : 'of {budget}'), { '{budget}': money(plan.budget) })}</Text></View>
        <View style={{ height: 8, backgroundColor: SC.border, borderRadius: 4, overflow: 'hidden' }}>
            <View style={{ height: 8, width: `${fill}%`, borderRadius: 4, backgroundColor: over ? SC.red : SC.mint }} />
        </View>
        <Text style={[ss.body, { color: over ? SC.red : uncertain ? SC.amber : SC.mint, fontWeight: '600' }]}>
            {over ? fillTokens(t('{amount} over budget'), { '{amount}': money(-headroom) })
                : fillTokens(t(completed ? '{amount} under budget' : summary.unknown > 0 ? '{amount} available before missing estimates' : '{amount} left'), { '{amount}': money(headroom) })}
        </Text>
        {!completed && summary.unknown > 0 && <Text style={[ss.body, { color: SC.amber }]}>{summary.unknown === 1 ? t('1 item still needs an estimate. Add your own or ask Atlas.') : fillTokens(t('{count} items still need estimates. Add your own or ask Atlas.'), { '{count}': String(summary.unknown) })}</Text>}
        {!completed && summary.unconfirmedPurchases > 0 && <Text style={ss.body}>{summary.unconfirmedPurchases === 1 ? t('Add what you paid for 1 bought item to make the total exact.') : fillTokens(t('Add what you paid for {count} bought items to make the total exact.'), { '{count}': String(summary.unconfirmedPurchases) })}</Text>}
        {!completed && plan.buffer_percent > 0 && <Text style={ss.body}>{fillTokens(t('{amount} kept aside for price changes'), { '{amount}': money(summary.buffer) })}</Text>}
    </View>;
}
