import { View } from 'react-native';
import { Text } from '../Text';
import { formatMoneyAnyCurrency } from '../../constants/Currencies';
import { shoppingSummary, type ShoppingPlan } from '../../lib/shoppingLists';
import { SC, ss } from './ui';
import { fillTokens, translateUiString as t } from '../../lib/i18n/translationStore';

export function ShoppingSummary({ plan, compact = false }: { plan: ShoppingPlan; compact?: boolean }) {
    const summary = shoppingSummary(plan);
    const money = (n: number) => formatMoneyAnyCurrency(n, plan.currency_code);
    const uncertain = summary.unknown > 0 || summary.unconfirmedPurchases > 0;
    const over = summary.headroom < 0;
    return <View style={ss.card}>
        <Text style={ss.eyebrow}>{t('THE PLAN')}{' · '}{plan.currency_code}</Text>
        <View style={ss.between}><Text style={ss.heading}>{money(summary.projected)}</Text><Text style={ss.body}>{fillTokens(t('of {budget}'), { budget: money(plan.budget) })}</Text></View>
        <View style={{ height: 6, backgroundColor: SC.border, borderRadius: 3, overflow: 'hidden' }}>
            <View style={{ height: 6, width: `${Math.min(100, plan.budget > 0 ? summary.projected / plan.budget * 100 : summary.projected > 0 ? 100 : 0)}%`, backgroundColor: over ? SC.red : SC.mint }} />
        </View>
        <Text style={[ss.body, { color: over ? SC.red : uncertain ? SC.amber : SC.mint }]}>
            {over ? fillTokens(t('{amount} over your plan after buffer'), { amount: money(-summary.headroom) })
                : uncertain ? fillTokens(t('{amount} unallocated so far · prices incomplete'), { amount: money(summary.headroom) })
                : fillTokens(t('{amount} left after buffer'), { amount: money(summary.headroom) })}
        </Text>
        {summary.unknown > 0 && <Text style={ss.error}>{summary.unknown === 1 ? t('1 item still needs a price. The total is incomplete.') : fillTokens(t('{count} items still need a price. The total is incomplete.'), { count: String(summary.unknown) })}</Text>}
        {summary.unconfirmedPurchases > 0 && <Text style={[ss.body, { color: SC.amber }]}>{fillTokens(t('Add actual totals for {count} bought item(s) to confirm spending.'), { count: String(summary.unconfirmedPurchases) })}</Text>}
        {!compact && <>
            <View style={ss.between}><Text style={ss.body}>{summary.unconfirmedPurchases ? 'Bought (partly estimated)' : 'Bought'}</Text><Text style={ss.body}>{money(summary.spent)}</Text></View>
            <View style={ss.between}><Text style={ss.body}>Still to buy · estimate</Text><Text style={ss.body}>{money(summary.remainingEstimate)}</Text></View>
            <View style={ss.between}><Text style={ss.body}>{t('Price buffer')}{` · ${plan.buffer_percent}%`}</Text><Text style={ss.body}>{money(summary.buffer)}</Text></View>
            {summary.categories.length > 1 && <View style={{ gap: 6, borderTopWidth: 1, borderColor: SC.border, paddingTop: 12 }}>
                {summary.categories.map(category => <View key={category.name} style={ss.between}><Text style={ss.body} translate={false}>{category.name}</Text><Text style={ss.body}>{money(category.total)}{category.unknown ? ` + ${t('unpriced')}` : ''}</Text></View>)}
            </View>}
        </>}
    </View>;
}
