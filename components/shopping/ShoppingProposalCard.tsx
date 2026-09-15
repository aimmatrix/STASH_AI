import { View } from 'react-native';
import { router } from 'expo-router';
import { Text } from '../Text';
import { ShoppingSummary } from './ShoppingSummary';
import { ss, ShoppingButton } from './ui';
import { formatMoneyAnyCurrency } from '../../constants/Currencies';
import { fillTokens, translateUiString as t } from '../../lib/i18n/translationStore';
import type { ShoppingProposal } from '../../lib/shoppingLists';

export function ShoppingProposalCard({ proposal, proposalRef }: { proposal: ShoppingProposal; proposalRef: string }) {
    const { plan } = proposal;
    return <View style={ss.card}>
        <Text style={ss.eyebrow}>ATLAS’S SHOPPING PLAN</Text>
        <Text style={ss.heading} translate={false}>{plan.name}</Text>
        <Text style={ss.body}>{fillTokens(t('{count} items · {store}'), { count: String(plan.items.length), store: plan.store || t('Any shop') })}</Text>
        {proposal.list_id
            // A revision's summary would omit bought items, so it shows the plan-level
            // fields Atlas may have changed instead — a budget change is not "pending items".
            ? <Text style={ss.body}>{fillTokens(t('Budget {budget} · buffer {buffer}%'), { budget: formatMoneyAnyCurrency(plan.budget, plan.currency_code), buffer: String(plan.buffer_percent) })}</Text>
            : <ShoppingSummary plan={plan} compact />}
        <Text style={ss.body}>{proposal.list_id ? 'Review the full plan. Atlas may have changed the budget, name or buffer as well as the pending items; your bought items and actual totals are kept.' : 'Review the estimates, priorities and buffer before saving. Prices are estimates, not live quotes.'}</Text>
        <ShoppingButton label="Review shopping list" onPress={() => router.push({ pathname: '/shopping-lists/[id]', params: {
            id: proposal.list_id ?? proposalRef, proposal: JSON.stringify(proposal),
        } } as never)} />
    </View>;
}
