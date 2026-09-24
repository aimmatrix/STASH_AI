import type { ShoppingPlan } from './shoppingLists';

/** Reserved, non-UUID owner: the development store always keeps these lists local. */
export const SHOPPING_STRESS_USER_ID = 'dev:shopping-stress';

export const SHOPPING_STRESS_PLAN: ShoppingPlan = {
    name: 'Simulator weekly shop', store: 'Dummy supermarket', currency_code: 'GBP',
    budget: 30, buffer_percent: 10,
    items: [
        { id: 'milk', name: 'Milk', category: 'Food', quantity: 2, estimated_unit_price: 1.65, priority: 'essential', purchased: true, actual_total: null },
        { id: 'rice', name: 'Rice', category: 'Food', quantity: 1, estimated_unit_price: 8, priority: 'essential', purchased: false, actual_total: null },
        { id: 'fruit', name: 'Fruit (price unknown)', category: 'Food', quantity: 1, estimated_unit_price: null, priority: 'important', purchased: false, actual_total: null },
        { id: 'coffee', name: 'Coffee', category: 'Food', quantity: 2, estimated_unit_price: 9, priority: 'optional', purchased: false, actual_total: null },
    ],
};
