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
        <Text style={ss.eyebrow}>{proposal.list_id ? 'ATLAS CHANGED YOUR LIST' : 'ATLAS MADE A LIST'}</Text>
        <Text style={ss.heading} translate={false}>{plan.name}</Text>
        <Text style={ss.body}>{plan.store ? fillTokens(t('{count} items · {store}'), { '{count}': String(plan.items.length), '{store}': plan.store }) : fillTokens(t('{count} items'), { '{count}': String(plan.items.length) })}</Text>
        {proposal.list_id
            // A revision's summary would omit bought items, so it shows the plan-level
            // fields Atlas may have changed instead — a budget change is not "pending items".
            ? <Text style={ss.body}>{fillTokens(t('Budget {budget}'), { '{budget}': formatMoneyAnyCurrency(plan.budget, plan.currency_code) })}</Text>
            : <ShoppingSummary plan={plan} compact />}
        <Text style={ss.body}>{proposal.list_id ? 'Your bought items are kept. Check the changes, then save.' : 'Prices are estimates. Check the list, then save it.'}</Text>
        <ShoppingButton label="Check the list" onPress={() => router.replace({ pathname: '/shopping-lists/[id]', params: {
            id: proposal.list_id ?? proposalRef, proposal: JSON.stringify(proposal),
        } } as never)} />
    </View>;
}
