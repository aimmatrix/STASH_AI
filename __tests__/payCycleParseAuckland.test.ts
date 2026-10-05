/**
 * @jest-environment ./__tests__/helpers/tzJestEnvironment.js
 * @jest-environment-options {"tz": "Pacific/Auckland"}
 */
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import { registerParseStoredDateCases } from './helpers/parseStoredDateCases';

registerParseStoredDateCases('Pacific/Auckland', { julyBstMidnightUtcForm: '2026-07-20', plusOneMidnightForm: '2026-07-20' });
