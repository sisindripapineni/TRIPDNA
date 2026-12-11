import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

import API, { getStoredToken, setStoredToken } from '../services/api';
import * as firebaseMod from '../services/firebase';
import { ThemeProvider } from '../context/ThemeContext';
import { AuthProvider } from '../context/AuthContext';
import { LocalizationProvider } from '../context/LocalizationContext';
import { NotificationProvider } from '../context/NotificationContext';
import { PasswordStrengthMeter } from '../components/AuthUiComponents';
import LoginPage from '../pages/LoginPage';
import SignupPage from '../pages/SignupPage';
import ForgotPasswordPage from '../pages/ForgotPasswordPage';
import ProfilePage from '../pages/ProfilePage';

function renderAuth(ui, { initialEntries = ['/'] } = {}) {
  return render(
    <ThemeProvider>
      <AuthProvider>
        <LocalizationProvider>
          <NotificationProvider>
            <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
          </NotificationProvider>
        </LocalizationProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Production Authentication Suite (16 frontend tests)', () => {
  it('AUTH-FE-01: PasswordStrengthMeter reflects Very weak vs Very strong transitions', () => {
    const { rerender } = render(<PasswordStrengthMeter password="abc" />);
    expect(screen.getByText('Very weak')).toBeInTheDocument();

    rerender(<PasswordStrengthMeter password="TripDNA#2026!" />);
    expect(screen.getByText('Very strong')).toBeInTheDocument();
  });

  it('AUTH-FE-02: SignupPage blocks mismatched confirm password without hitting API', async () => {
    const postSpy = vi.spyOn(API, 'post');
    const { container } = renderAuth(<SignupPage />);

    fireEvent.change(screen.getByPlaceholderText('Aarav Sharma'), { target: { value: 'Aarav Sharma' } });
    fireEvent.change(screen.getByPlaceholderText('aarav@example.com'), { target: { value: 'aarav@example.com' } });
    fireEvent.change(screen.getByPlaceholderText('Minimum 8 characters'), { target: { value: 'StrongPass!1' } });
    fireEvent.change(screen.getByPlaceholderText('Re-enter password'), { target: { value: 'MismatchPass!1' } });
    fireEvent.click(container.querySelector('input[type="checkbox"]'));
    fireEvent.submit(container.querySelector('form'));

    expect(await screen.findByRole('alert')).toHaveTextContent(/do not match/i);
    expect(postSpy).not.toHaveBeenCalled();
  });

  it('AUTH-FE-03: SignupPage enforces Terms & Privacy acceptance before requesting OTP', async () => {
    const postSpy = vi.spyOn(API, 'post');
    const { container } = renderAuth(<SignupPage />);

    fireEvent.change(screen.getByPlaceholderText('Aarav Sharma'), { target: { value: 'Aarav Sharma' } });
    fireEvent.change(screen.getByPlaceholderText('aarav@example.com'), { target: { value: 'aarav@example.com' } });
    fireEvent.change(screen.getByPlaceholderText('Minimum 8 characters'), { target: { value: 'StrongPass!1' } });
    fireEvent.change(screen.getByPlaceholderText('Re-enter password'), { target: { value: 'StrongPass!1' } });
    fireEvent.submit(container.querySelector('form'));

    expect(await screen.findByRole('alert')).toHaveTextContent(/Terms of Service and Privacy Policy/i);
    expect(postSpy).not.toHaveBeenCalled();
  });

  it('AUTH-FE-04: SignupPage toggles visibility for both password and confirm password inputs', () => {
    renderAuth(<SignupPage />);
    const pw = screen.getByPlaceholderText('Minimum 8 characters');
    const cpw = screen.getByPlaceholderText('Re-enter password');
    expect(pw).toHaveAttribute('type', 'password');
    expect(cpw).toHaveAttribute('type', 'password');

    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    fireEvent.click(screen.getByRole('button', { name: 'Show confirm password' }));
    expect(pw).toHaveAttribute('type', 'text');
    expect(cpw).toHaveAttribute('type', 'text');
  });

  it('AUTH-FE-05: SignupPage enforces resend countdown timer on OTP verification screen', async () => {
    vi.spyOn(API, 'post').mockResolvedValue({ data: { message: 'Code sent', cooldown_seconds: 60 } });
    const { container } = renderAuth(<SignupPage />);

    fireEvent.change(screen.getByPlaceholderText('Aarav Sharma'), { target: { value: 'Aarav Sharma' } });
    fireEvent.change(screen.getByPlaceholderText('aarav@example.com'), { target: { value: 'aarav@example.com' } });
    fireEvent.change(screen.getByPlaceholderText('Minimum 8 characters'), { target: { value: 'StrongPass!1' } });
    fireEvent.change(screen.getByPlaceholderText('Re-enter password'), { target: { value: 'StrongPass!1' } });
    fireEvent.click(container.querySelector('input[type="checkbox"]'));
    fireEvent.submit(container.querySelector('form'));

    const resendBtn = await screen.findByRole('button', { name: /Resend in 60s/i });
    expect(resendBtn).toBeDisabled();
  });

  it('AUTH-FE-06: SignupPage surfaces honest 503 email service unconfigured error without fake OTPs', async () => {
    vi.spyOn(API, 'post').mockRejectedValue({
      response: {
        status: 503,
        data: { error: 'Real email verification service is not configured on the server yet.', error_code: 'email_service_not_configured' },
      },
    });
    const { container } = renderAuth(<SignupPage />);

    fireEvent.change(screen.getByPlaceholderText('Aarav Sharma'), { target: { value: 'Aarav Sharma' } });
    fireEvent.change(screen.getByPlaceholderText('aarav@example.com'), { target: { value: 'aarav@example.com' } });
    fireEvent.change(screen.getByPlaceholderText('Minimum 8 characters'), { target: { value: 'StrongPass!1' } });
    fireEvent.change(screen.getByPlaceholderText('Re-enter password'), { target: { value: 'StrongPass!1' } });
    fireEvent.click(container.querySelector('input[type="checkbox"]'));
    fireEvent.submit(container.querySelector('form'));

    expect(await screen.findByRole('alert')).toHaveTextContent(/not configured on the server yet/i);
    expect(screen.queryByPlaceholderText('000000')).not.toBeInTheDocument();
  });

  it('AUTH-FE-07: LoginPage unchecked Remember Me sends remember_me=false and stores JWT in sessionStorage only', async () => {
    const postSpy = vi.spyOn(API, 'post').mockResolvedValue({
      data: { token: 'sess_tok_only', user: { id: 7, username: 'tara', role: 'user' } },
    });
    vi.spyOn(API, 'get').mockResolvedValue({ data: { notifications: [] } });

    renderAuth(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/dashboard" element={<div>Session Dashboard</div>} />
      </Routes>,
      { initialEntries: ['/login'] }
    );

    fireEvent.change(screen.getByPlaceholderText('user@tripdna.com'), { target: { value: 'tara@example.com' } });
    fireEvent.change(screen.getByPlaceholderText('••••••••'), { target: { value: 'Password!123' } });
    fireEvent.click(screen.getByLabelText(/Keep me signed in/i));
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));

    await waitFor(() =>
      expect(postSpy).toHaveBeenCalledWith('/login', { email: 'tara@example.com', password: 'Password!123', remember_me: false })
    );
    expect(await screen.findByText('Session Dashboard')).toBeInTheDocument();
    expect(localStorage.getItem('tripdna_token')).toBeNull();
    expect(sessionStorage.getItem('tripdna_token')).toBe('sess_tok_only');
  });

  it('AUTH-FE-08: LoginPage passwordless Email OTP tab completes 6-digit login cleanly', async () => {
    const postSpy = vi.spyOn(API, 'post').mockImplementation((url) => {
      if (url === '/auth/login/request-otp') return Promise.resolve({ data: { cooldown_seconds: 60 } });
      if (url === '/auth/login/verify-otp') return Promise.resolve({ data: { token: 'otp_tok', user: { id: 8, username: 'otpu', role: 'user' } } });
      return Promise.resolve({ data: {} });
    });
    vi.spyOn(API, 'get').mockResolvedValue({ data: { notifications: [] } });

    renderAuth(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/dashboard" element={<div>OTP Signed In</div>} />
      </Routes>,
      { initialEntries: ['/login'] }
    );

    fireEvent.click(screen.getByRole('button', { name: /Email OTP/i }));
    fireEvent.change(screen.getByPlaceholderText('traveler@example.com'), { target: { value: 'otp@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /Send 6-Digit Sign-In Code/i }));

    const codeInp = await screen.findByPlaceholderText('000000');
    fireEvent.change(codeInp, { target: { value: '912345' } });
    fireEvent.click(screen.getByRole('button', { name: /Verify & Sign In/i }));

    await waitFor(() =>
      expect(postSpy).toHaveBeenCalledWith('/auth/login/verify-otp', {
        email: 'otp@example.com',
        otp: '912345',
        remember_me: true,
      })
    );
    expect(await screen.findByText('OTP Signed In')).toBeInTheDocument();
  });

  it('AUTH-FE-09: LoginPage Continue with Google signs in cleanly through Flask /auth/google', async () => {
    vi.spyOn(firebaseMod, 'checkGoogleRedirectResult').mockResolvedValue(null);
    vi.spyOn(firebaseMod, 'signInWithGoogle').mockResolvedValue({ ok: true, idToken: 'fb_id_tok_abc' });
    const postSpy = vi.spyOn(API, 'post').mockResolvedValue({
      data: { token: 'jwt_from_google', user: { id: 12, username: 'g_user', role: 'user', google_linked: true }, is_new_user: false },
    });
    vi.spyOn(API, 'get').mockResolvedValue({ data: { notifications: [] } });

    renderAuth(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/dashboard" element={<div>Google Welcome</div>} />
      </Routes>,
      { initialEntries: ['/login'] }
    );

    fireEvent.click(screen.getByRole('button', { name: /Continue with Google/i }));
    await waitFor(() =>
      expect(postSpy).toHaveBeenCalledWith('/auth/google', { id_token: 'fb_id_tok_abc', remember_me: true })
    );
    expect(await screen.findByText('Google Welcome')).toBeInTheDocument();
  });

  it('AUTH-FE-10: LoginPage handles 409 account ownership link verification via existing password', async () => {
    vi.spyOn(firebaseMod, 'checkGoogleRedirectResult').mockResolvedValue(null);
    vi.spyOn(firebaseMod, 'signInWithGoogle').mockResolvedValue({ ok: true, idToken: 'fb_id_tok_conflict' });
    const postSpy = vi.spyOn(API, 'post').mockImplementation((url) => {
      if (url === '/auth/google') {
        return Promise.reject({
          response: {
            status: 409,
            data: {
              requires_account_link_verification: true,
              link_challenge_token: 'link_tok_99',
              email_masked: 'pr***a@example.com',
              link_methods: ['password', 'email_otp'],
              email_otp_available: true,
              message: 'Verify ownership',
            },
          },
        });
      }
      if (url === '/auth/google/link-verify') {
        return Promise.resolve({
          data: { token: 'linked_jwt_99', user: { id: 5, username: 'priya', role: 'user' }, account_linked: true },
        });
      }
      return Promise.resolve({ data: {} });
    });
    vi.spyOn(API, 'get').mockResolvedValue({ data: { notifications: [] } });

    renderAuth(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/dashboard" element={<div>Linked Account Preserved</div>} />
      </Routes>,
      { initialEntries: ['/login'] }
    );

    fireEvent.click(screen.getByRole('button', { name: /Continue with Google/i }));
    expect(await screen.findByText(/Verify Account Ownership/i)).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText('Enter existing password'), { target: { value: 'ExistingPass!1' } });
    fireEvent.click(screen.getByRole('button', { name: /Verify & Link Google Account/i }));

    await waitFor(() =>
      expect(postSpy).toHaveBeenCalledWith('/auth/google/link-verify', {
        link_challenge_token: 'link_tok_99',
        method: 'password',
        password: 'ExistingPass!1',
        otp: '',
        remember_me: true,
      })
    );
    expect(await screen.findByText('Linked Account Preserved')).toBeInTheDocument();
  });

  it('AUTH-FE-11: LoginPage account ownership linking supports Email OTP option cleanly', async () => {
    vi.spyOn(firebaseMod, 'checkGoogleRedirectResult').mockResolvedValue(null);
    vi.spyOn(firebaseMod, 'signInWithGoogle').mockResolvedValue({ ok: true, idToken: 'fb_id_tok_otp' });
    const postSpy = vi.spyOn(API, 'post').mockImplementation((url) => {
      if (url === '/auth/google') {
        return Promise.reject({
          response: {
            status: 409,
            data: {
              requires_account_link_verification: true,
              link_challenge_token: 'link_tok_otp',
              email_masked: 'o***r@example.com',
              link_methods: ['password', 'email_otp'],
              email_otp_available: true,
            },
          },
        });
      }
      if (url === '/auth/google/request-link-otp') return Promise.resolve({ data: { cooldown_seconds: 60 } });
      if (url === '/auth/google/link-verify') {
        return Promise.resolve({ data: { token: 'otp_linked_jwt', user: { id: 6, username: 'owner', role: 'user' } } });
      }
      return Promise.resolve({ data: {} });
    });

    renderAuth(<LoginPage />);
    fireEvent.click(screen.getByRole('button', { name: /Continue with Google/i }));
    await screen.findByText(/Verify Account Ownership/i);

    fireEvent.click(screen.getByRole('button', { name: 'Email OTP Code' }));
    fireEvent.click(screen.getByRole('button', { name: /Send 6-Digit Ownership Code/i }));
    await waitFor(() => expect(postSpy).toHaveBeenCalledWith('/auth/google/request-link-otp', { link_challenge_token: 'link_tok_otp' }));
    expect(await screen.findByPlaceholderText('000000')).toBeInTheDocument();
  });

  it('AUTH-FE-12: ForgotPasswordPage completes 2-step recovery workflow and shows Password Restored', async () => {
    const postSpy = vi.spyOn(API, 'post').mockImplementation((url) => {
      if (url === '/auth/forgot-password') return Promise.resolve({ data: { cooldown_seconds: 60 } });
      if (url === '/auth/reset-password') return Promise.resolve({ data: { message: 'Password updated cleanly.' } });
      return Promise.resolve({ data: {} });
    });

    renderAuth(<ForgotPasswordPage />);
    fireEvent.change(screen.getByPlaceholderText('traveler@example.com'), { target: { value: 'rec@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /Send 6-Digit Reset Code/i }));

    fireEvent.change(await screen.findByPlaceholderText('000000'), { target: { value: '654321' } });
    fireEvent.change(screen.getByPlaceholderText('Create strong password'), { target: { value: 'RecoveredPass!9' } });
    fireEvent.change(screen.getByPlaceholderText('Repeat new password'), { target: { value: 'RecoveredPass!9' } });
    fireEvent.click(screen.getByRole('button', { name: /Verify Code & Reset Password/i }));

    await waitFor(() =>
      expect(postSpy).toHaveBeenCalledWith('/auth/reset-password', {
        email: 'rec@example.com',
        otp: '654321',
        new_password: 'RecoveredPass!9',
        confirm_password: 'RecoveredPass!9',
      })
    );
    expect(await screen.findByText('Password Restored')).toBeInTheDocument();
  });

  it('AUTH-FE-13: ProfilePage displays Email Verified badge and Sign Out All Devices revokes sessions', async () => {
    localStorage.setItem('tripdna_token', 'active_tok');
    vi.spyOn(API, 'get').mockResolvedValue({
      data: {
        user: {
          id: 10,
          username: 'devika',
          full_name: 'Devika Nair',
          email: 'devika@example.com',
          email_verified: true,
          google_linked: false,
          has_password: true,
        },
      },
    });
    const postSpy = vi.spyOn(API, 'post').mockResolvedValue({ data: { message: 'All signed out' } });

    renderAuth(<ProfilePage />);
    expect(await screen.findByText('Email Verified')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Sign Out All Devices/i }));
    await waitFor(() => expect(postSpy).toHaveBeenCalledWith('/auth/logout-all'));
  });

  it('AUTH-FE-14: Firebase signInWithGoogle handles popup success & popup-blocked redirect fallback cleanly', async () => {
    const fakeCfg = { apiKey: 'AIzaFake', projectId: 'tripdna-62593', messagingSenderId: '1', appId: '1' };
    const fakeAuthObj = { name: 'mockAuth' };
    class FakeGoogleProvider {
      setCustomParameters() {}
    }

    const okRes = await firebaseMod.signInWithGoogle({
      forceBrowser: true,
      forceFresh: true,
      config: fakeCfg,
      initializeApp: () => ({ name: 'app' }),
      getApps: () => [],
      getAuth: () => fakeAuthObj,
      GoogleAuthProvider: FakeGoogleProvider,
      signInWithPopup: async () => ({
        user: { getIdToken: async () => 'id_tok_xyz', displayName: 'Kiran', email: 'kiran@gmail.com', photoURL: 'https://lh3.googleusercontent.com/k.png' },
      }),
    });
    expect(okRes.ok).toBe(true);
    expect(okRes.idToken).toBe('id_tok_xyz');

    const redirectSpy = vi.fn().mockResolvedValue(undefined);
    const blockedRes = await firebaseMod.signInWithGoogle({
      forceBrowser: true,
      forceFresh: true,
      config: fakeCfg,
      initializeApp: () => ({ name: 'app' }),
      getApps: () => [],
      getAuth: () => fakeAuthObj,
      GoogleAuthProvider: FakeGoogleProvider,
      signInWithPopup: async () => {
        const err = new Error('blocked');
        err.code = 'auth/popup-blocked';
        throw err;
      },
      signInWithRedirect: redirectSpy,
    });
    expect(blockedRes.status).toBe('redirecting');
    expect(redirectSpy).toHaveBeenCalledTimes(1);
  });

  it('AUTH-FE-15: API storage helper isolates persistent vs ephemeral sessionStorage tokens cleanly', () => {
    setStoredToken('tok_session', false);
    expect(localStorage.getItem('tripdna_token')).toBeNull();
    expect(sessionStorage.getItem('tripdna_token')).toBe('tok_session');
    expect(getStoredToken()).toBe('tok_session');

    setStoredToken('tok_persistent', true);
    expect(sessionStorage.getItem('tripdna_token')).toBeNull();
    expect(localStorage.getItem('tripdna_token')).toBe('tok_persistent');
    expect(getStoredToken()).toBe('tok_persistent');
  });

  it('AUTH-FE-16: Firebase checkGoogleRedirectResult extracts ID token when returning from mobile redirect', async () => {
    const fakeCfg = { apiKey: 'AIzaFake', projectId: 'tripdna-62593', messagingSenderId: '1', appId: '1' };
    const redRes = await firebaseMod.checkGoogleRedirectResult({
      forceBrowser: true,
      forceFresh: true,
      config: fakeCfg,
      initializeApp: () => ({ name: 'app' }),
      getApps: () => [],
      getAuth: () => ({}),
      getRedirectResult: async () => ({
        user: { getIdToken: async () => 'redir_id_tok', displayName: 'Aria', email: 'aria@gmail.com', photoURL: '' },
      }),
    });
    expect(redRes?.ok).toBe(true);
    expect(redRes?.idToken).toBe('redir_id_tok');
  });
});
