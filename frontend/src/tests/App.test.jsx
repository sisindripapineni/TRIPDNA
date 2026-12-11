import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

import API from '../services/api';
import { ThemeProvider } from '../context/ThemeContext';
import { AuthProvider } from '../context/AuthContext';
import { LocalizationProvider } from '../context/LocalizationContext';
import { NotificationProvider } from '../context/NotificationContext';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import ProtectedRoute from '../components/ProtectedRoute';
import DarkToggle from '../components/DarkToggle';
import SkeletonCard from '../components/SkeletonCard';
import DataStateBadge, { DataStatePanel } from '../components/DataStateBadge';
import LoginPage from '../pages/LoginPage';
import SignupPage from '../pages/SignupPage';
import ItineraryPage from '../pages/ItineraryPage';
import ToastNotification from '../components/ToastNotification';

vi.mock('html2pdf.js', () => {
  const chain = {
    from: vi.fn().mockReturnThis(),
    set: vi.fn().mockReturnThis(),
    save: vi.fn().mockResolvedValue(undefined),
  };
  return { default: vi.fn(() => chain) };
});

function renderWithProviders(ui, { initialEntries = ['/explorer'] } = {}) {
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
  vi.restoreAllMocks();
});

describe('Navigation, Auth, Theme & UI States (18 tests)', () => {
  it('FE-01: Navbar renders India-first navigation links for Explore, Flights, Trains, Stays, Travel DNA, AI Studio, and Compare', () => {
    renderWithProviders(<Navbar />);
    for (const label of ['Explore', 'Flights', 'Trains', 'Stays', 'Travel DNA', 'AI Studio', 'Compare']) {
      expect(screen.getByRole('link', { name: label })).toBeInTheDocument();
    }
  });

  it('FE-02: Navbar shows authenticated My Trips, Live, and Admin links when admin user loads from profile', async () => {
    localStorage.setItem('tripdna_token', 'tok_admin');
    vi.spyOn(API, 'get').mockImplementation((url) => {
      if (url === '/profile') return Promise.resolve({ data: { user: { id: 1, username: 'admin1', role: 'admin' } } });
      if (url === '/notifications') return Promise.resolve({ data: { notifications: [] } });
      return Promise.resolve({ data: {} });
    });

    renderWithProviders(<Navbar />);
    expect(await screen.findByRole('link', { name: 'Admin' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'My Trips' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Live' })).toBeInTheDocument();
  });

  it('FE-03: Navbar notifications dropdown toggles open and shows guest briefing', async () => {
    renderWithProviders(<Navbar />);
    const toggle = screen.getByRole('button', { name: /toggle travel notifications/i });
    fireEvent.click(toggle);
    expect(await screen.findByText('Travel Briefings')).toBeInTheDocument();
    expect(screen.getByText('Personalize Your Journey')).toBeInTheDocument();
  });

  it('FE-04: Navbar responsive mobile menu opens and closes cleanly', async () => {
    renderWithProviders(<Navbar />);
    const openBtn = screen.getByRole('button', { name: /open navigation menu/i });
    expect(openBtn).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(openBtn);
    expect(screen.getByRole('button', { name: /close navigation menu/i })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: 'Home' })).toBeInTheDocument();
  });

  it('FE-05: ProtectedRoute redirects anonymous visitors to /login', async () => {
    renderWithProviders(
      <Routes>
        <Route path="/dashboard" element={<ProtectedRoute><div>Secret Dashboard</div></ProtectedRoute>} />
        <Route path="/login" element={<div>Login Gate</div>} />
      </Routes>,
      { initialEntries: ['/dashboard'] }
    );
    expect(await screen.findByText('Login Gate')).toBeInTheDocument();
  });

  it('FE-06: ProtectedRoute displays loading indicator while verifying token', () => {
    localStorage.setItem('tripdna_token', 'pending_tok');
    vi.spyOn(API, 'get').mockReturnValue(new Promise(() => {}));
    renderWithProviders(<ProtectedRoute><div>Protected</div></ProtectedRoute>);
    expect(screen.getByText(/Verifying Travel Passport/i)).toBeInTheDocument();
  });

  it('FE-07: ProtectedRoute blocks non-admin users from adminOnly views', async () => {
    localStorage.setItem('tripdna_token', 'user_tok');
    vi.spyOn(API, 'get').mockImplementation((url) => {
      if (url === '/profile') return Promise.resolve({ data: { user: { id: 2, username: 'explorer', role: 'user' } } });
      return Promise.resolve({ data: { notifications: [] } });
    });

    renderWithProviders(
      <ProtectedRoute adminOnly>
        <div>Admin Secret</div>
      </ProtectedRoute>
    );
    expect(await screen.findByText('Access Restricted')).toBeInTheDocument();
    expect(screen.queryByText('Admin Secret')).not.toBeInTheDocument();
  });

  it('FE-08: ProtectedRoute grants access to children for verified admin users', async () => {
    localStorage.setItem('tripdna_token', 'adm_tok');
    vi.spyOn(API, 'get').mockImplementation((url) => {
      if (url === '/profile') return Promise.resolve({ data: { user: { id: 1, username: 'admin', role: 'admin' } } });
      return Promise.resolve({ data: { notifications: [] } });
    });

    renderWithProviders(
      <ProtectedRoute adminOnly>
        <div>Admin Analytics Ready</div>
      </ProtectedRoute>
    );
    expect(await screen.findByText('Admin Analytics Ready')).toBeInTheDocument();
  });

  it('FE-09: LoginPage renders email and password fields and toggles password visibility', () => {
    renderWithProviders(<LoginPage />);
    const pwInput = screen.getByPlaceholderText('••••••••');
    expect(pwInput).toHaveAttribute('type', 'password');
    const toggleBtn = pwInput.parentElement.querySelector('button');
    fireEvent.click(toggleBtn);
    expect(pwInput).toHaveAttribute('type', 'text');
  });

  it('FE-10: LoginPage submits credentials and navigates standard user to /dashboard', async () => {
    const postSpy = vi.spyOn(API, 'post').mockResolvedValue({
      data: { token: 'jwt_123', user: { id: 4, username: 'arjun', role: 'user' } },
    });
    vi.spyOn(API, 'get').mockResolvedValue({ data: { notifications: [] } });

    renderWithProviders(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/dashboard" element={<div>Dashboard Landing</div>} />
      </Routes>,
      { initialEntries: ['/login'] }
    );

    fireEvent.change(screen.getByPlaceholderText('user@tripdna.com'), { target: { value: 'arjun@example.com' } });
    fireEvent.change(screen.getByPlaceholderText('••••••••'), { target: { value: 'Password!123' } });
    fireEvent.click(screen.getByRole('button', { name: /Sign In/i }));

    await waitFor(() => expect(postSpy).toHaveBeenCalledWith('/login', { email: 'arjun@example.com', password: 'Password!123' }));
    expect(await screen.findByText('Dashboard Landing')).toBeInTheDocument();
  });

  it('FE-11: LoginPage shows error toast when API returns invalid credentials', async () => {
    vi.spyOn(API, 'post').mockRejectedValue({ response: { data: { error: 'Invalid credentials.' } } });

    renderWithProviders(
      <>
        <LoginPage />
        <ToastNotification />
      </>
    );

    fireEvent.change(screen.getByPlaceholderText('user@tripdna.com'), { target: { value: 'bad@example.com' } });
    fireEvent.change(screen.getByPlaceholderText('••••••••'), { target: { value: 'wrongpass' } });
    fireEvent.click(screen.getByRole('button', { name: /Sign In/i }));

    const alerts = await screen.findAllByText('Invalid credentials.');
    expect(alerts.length).toBeGreaterThanOrEqual(1);
  });

  it('FE-12: SignupPage validates fields and submits verified two-step OTP registration', async () => {
    const postSpy = vi.spyOn(API, 'post').mockImplementation((url) => {
      if (url === '/auth/register/request-otp') {
        return Promise.resolve({ data: { message: 'Code sent', cooldown_seconds: 60 } });
      }
      if (url === '/auth/register/verify-otp') {
        return Promise.resolve({ data: { token: 'new_jwt', user: { id: 9, username: 'kavya', full_name: 'Kavya Nair', role: 'user' } } });
      }
      return Promise.resolve({ data: {} });
    });

    const { container } = renderWithProviders(
      <Routes>
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/dashboard" element={<div>Passport Created</div>} />
      </Routes>,
      { initialEntries: ['/signup'] }
    );

    fireEvent.change(screen.getByPlaceholderText('Aarav Sharma'), { target: { value: 'Kavya Nair' } });
    fireEvent.change(screen.getByPlaceholderText('aarav@example.com'), { target: { value: 'kavya@example.com' } });
    fireEvent.change(screen.getByPlaceholderText('Minimum 8 characters'), { target: { value: 'Password!123' } });
    fireEvent.change(screen.getByPlaceholderText('Re-enter password'), { target: { value: 'Password!123' } });
    fireEvent.click(container.querySelector('input[type="checkbox"]'));
    fireEvent.submit(container.querySelector('form'));

    await waitFor(() =>
      expect(postSpy).toHaveBeenCalledWith(
        '/auth/register/request-otp',
        expect.objectContaining({
          full_name: 'Kavya Nair',
          email: 'kavya@example.com',
          terms_accepted: true,
        })
      )
    );

    const otpInput = await screen.findByPlaceholderText('000000');
    fireEvent.change(otpInput, { target: { value: '482913' } });
    fireEvent.submit(container.querySelector('form'));

    await waitFor(() =>
      expect(postSpy).toHaveBeenCalledWith('/auth/register/verify-otp', {
        email: 'kavya@example.com',
        otp: '482913',
        remember_me: true,
      })
    );
    expect(await screen.findByText('Passport Created')).toBeInTheDocument();
  });

  it('FE-13: DarkToggle switches theme class on documentElement and saves preference', () => {
    renderWithProviders(<DarkToggle />);
    const btn = screen.getByRole('button', { name: /Switch to dark charcoal theme/i });
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    fireEvent.click(btn);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('tripdna_theme')).toBe('dark');
  });

  it('FE-14: SkeletonCard renders loading placeholder structure with pulse animation', () => {
    const { container } = render(<SkeletonCard />);
    expect(container.firstChild).toHaveClass('animate-pulse');
  });

  it('FE-15: DataStateBadge renders Live, Cached, Estimated, and Unavailable state pills', () => {
    render(
      <div>
        <DataStateBadge state="live" />
        <DataStateBadge state="cached" />
        <DataStateBadge state="estimated" />
        <DataStateBadge state="unavailable" />
      </div>
    );
    expect(screen.getByText('Live')).toBeInTheDocument();
    expect(screen.getByText('Catalog')).toBeInTheDocument();
    expect(screen.getByText('Estimated')).toBeInTheDocument();
    expect(screen.getByText('Unavailable')).toBeInTheDocument();
  });

  it('FE-16: DataStatePanel renders title, message, and retry action slot cleanly', () => {
    const onRetry = vi.fn();
    render(
      <DataStatePanel
        state="unavailable"
        title="Feed Down"
        message="Try again shortly."
        action={<button type="button" onClick={onRetry}>Retry</button>}
      />
    );
    expect(screen.getByText('Feed Down')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('FE-17: Footer renders TripDNA editorial branding and links', () => {
    renderWithProviders(<Footer />);
    expect(screen.getAllByText(/Trip/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Thoughtful travel planning pairing tailored destination discovery/i)).toBeInTheDocument();
  });

  it('FE-18: ItineraryPage Download PDF invokes patched html2pdf.js v0.14.0 cleanly without throwing', async () => {
    const html2pdfMod = await import('html2pdf.js');
    vi.spyOn(API, 'post').mockResolvedValue({
      data: {
        itinerary: [
          {
            day: 1,
            title: 'Tea Trails',
            slots: { Morning: 'Eravikulam Park' },
            timeline: [{ period: 'Morning', time: '09:00 AM', activity: 'Eravikulam Park' }],
          },
        ],
      },
    });
    vi.spyOn(API, 'get').mockResolvedValue({ data: { weather: null, estimates: {}, live_data: {}, catalog_data: {} } });

    renderWithProviders(<ItineraryPage />);
    const dlBtn = await screen.findByRole('button', { name: /Download PDF/i });
    await waitFor(() => expect(dlBtn).not.toBeDisabled());
    fireEvent.click(dlBtn);
    await waitFor(() => expect(html2pdfMod.default).toHaveBeenCalled());
  });
});
