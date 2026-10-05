/**
 * @jest-environment ./__tests__/helpers/tzJestEnvironment.js
 * @jest-environment-options {"tz": "Africa/Lagos"}
 */
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import { registerParseStoredDateCases } from './helpers/parseStoredDateCases';

registerParseStoredDateCases('Africa/Lagos', { julyBstMidnightUtcForm: '2026-07-20', plusOneMidnightForm: '2026-07-20' });
