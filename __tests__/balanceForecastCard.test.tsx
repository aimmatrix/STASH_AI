import React from 'react';
import { render } from '@testing-library/react-native';
import { BalanceForecastCard } from '../components/calendar/BalanceForecastCard';
import type { ForecastCardModel } from '../lib/forecastCard';

// chart-kit pulls react-native-svg internals jest doesn't need — the card's
// text assembly is what this suite pins. (jest hoists this above the imports.)
jest.mock('react-native-chart-kit', () => ({ LineChart: () => null }));

function model(overrides: Partial<ForecastCardModel>): ForecastCardModel {
    return {
        expectedSeries: [100, 90, 80],
        guaranteedSeries: null,
        startBalance: 100,
        endExpected: 80,
        endDate: new Date(2026, 9, 19),
        horizonDays: 56,
        status: 'ok',
        zeroStart: null,
        zeroEnd: null,
        upcoming: [],
        student: null,
        ...overrides,
    };
}

describe('BalanceForecastCard', () => {
    it('renders the title, horizon, and a calm status line', () => {
        const { getByText } = render(
            <BalanceForecastCard model={model({})} currencyCode="GBP" />,
        );
        getByText('Cash forecast');
        getByText('next 8 weeks');
        getByText(/Still .*£80.* left on .* at this pace\./);
    });

    it('shows the honest zero date for a confident runs-out', () => {
        const { getByText } = render(
            <BalanceForecastCard
                model={model({
                    status: 'runs_out',
                    zeroStart: new Date(2026, 8, 1),
                    zeroEnd: new Date(2026, 8, 1),
                })}
                currencyCode="GBP"
            />,
        );
        getByText(/you hit zero around /);
    });

    it('shows the range when the zero date is uncertain', () => {
        const { getByText } = render(
            <BalanceForecastCard
                model={model({
                    status: 'zone',
                    zeroStart: new Date(2026, 8, 1),
                    zeroEnd: new Date(2026, 8, 14),
                    guaranteedSeries: [100, 50, 0],
                })}
                currencyCode="GBP"
            />,
        );
        getByText(/Could run low between .* and /);
    });

    it('renders the student weekly figure and instalment framing', () => {
        const { getByText } = render(
            <BalanceForecastCard
                model={model({
                    student: {
                        perWeek: 70,
                        perDay: 10,
                        weeks: 5,
                        days: 32,
                        spendable: 320,
                        instalmentDate: new Date(2026, 8, 25),
                        term: 'autumn',
                    },
                })}
                currencyCode="GBP"
            />,
        );
        getByText('until your next money arrives');
        getByText(/£70/);
        getByText(/from current cash after bills, until /);
    });

    it('lists upcoming hits with signed, labelled amounts', () => {
        const { getByText } = render(
            <BalanceForecastCard
                model={model({
                    upcoming: [
                        { date: new Date(2026, 8, 1), label: 'Halls rent', amount: -1200 },
                        { date: new Date(2026, 8, 5), label: 'Payday', amount: 240 },
                    ],
                })}
                currencyCode="GBP"
            />,
        );
        getByText('Halls rent');
        getByText(/−£1,200/);
        getByText(/\+£240/);
    });
});
