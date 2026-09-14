import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { StudentVerificationPanel } from '../components/StudentVerificationPanel';
import { graduationYearOptions } from '../lib/studentGraduationYear';
const mockStatus = jest.fn();
const mockAction = jest.fn();
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'user-1', email: 'login@example.com' } }) }));
jest.mock('../lib/studentVerification', () => ({ getStudentStatus: (...args: unknown[]) => mockStatus(...args), studentVerificationAction: (...args: unknown[]) => mockAction(...args) }));
beforeEach(() => { jest.clearAllMocks(); mockStatus.mockResolvedValue({ eligible: false }); });
it('verifies a separate student address without changing the sign-in address', async () => {
    mockAction.mockResolvedValue({ challengeId: 'challenge-1', resendAfter: 60, institution: 'University College London' });
    const ui = render(<StudentVerificationPanel />);
    fireEvent.changeText(ui.getByLabelText('Student email'), 'student@ucl.ac.uk');
    // No graduation year yet: the request cannot be sent.
    fireEvent.press(ui.getByText('Send verification code'));
    expect(mockAction).not.toHaveBeenCalled();
    const year = graduationYearOptions()[1];
    fireEvent.press(ui.getByLabelText(`Graduation year ${year}`));
    fireEvent.press(ui.getByText('Send verification code'));
    await waitFor(() => expect(ui.getByLabelText('Verification code')).toBeTruthy());
    expect(mockAction).toHaveBeenCalledWith({ action: 'request', email: 'student@ucl.ac.uk', graduationYear: year });
    // The institution comes from the server (email domain), never from a typed field.
    expect(ui.getByLabelText('Recognised institution University College London')).toBeTruthy();
    mockStatus.mockResolvedValue({ eligible: true, pricingEnabled: false, email: 'student@ucl.ac.uk', validUntil: '2027-09-01T00:00:00Z', institution: 'University College London', graduationYear: year });
    fireEvent.changeText(ui.getByLabelText('Verification code'), '123456');
    fireEvent.press(ui.getByText('Verify email'));
    await waitFor(() => expect(ui.getByText('Student email verified')).toBeTruthy());
    expect(ui.getByText('University College London')).toBeTruthy();
    expect(mockAction).toHaveBeenCalledWith({ action: 'verify', challengeId: 'challenge-1', code: '123456' });
});
it('lets a non-student continue onboarding without sending an email', async () => {
    const next = jest.fn();
    const ui = render(<StudentVerificationPanel onContinue={next} />);
    await act(async () => {});
    fireEvent.press(ui.getByText('Continue without student discount'));
    expect(next).toHaveBeenCalledTimes(1);
    expect(mockAction).not.toHaveBeenCalled();
});
