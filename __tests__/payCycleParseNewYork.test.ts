/**
 * @jest-environment ./__tests__/helpers/tzJestEnvironment.js
 * @jest-environment-options {"tz": "America/New_York"}
 */
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import { registerParseStoredDateCases } from './helpers/parseStoredDateCases';

registerParseStoredDateCases('America/New_York', { julyBstMidnightUtcForm: '2026-07-19', plusOneMidnightForm: '2026-07-19' });
