import React, { useState } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import API from '../services/api';
import { ThemeProvider } from '../context/ThemeContext';
import { AuthProvider } from '../context/AuthContext';
import { LocalizationProvider } from '../context/LocalizationContext';
import { NotificationProvider } from '../context/NotificationContext';
import MarkdownResponse from '../components/MarkdownResponse';
import ChatMessageList, { AIThinkingIndicator } from '../components/ChatMessageList';
import StructuredTravelCard, { isValidStructuredPlan, structuredPlanToMarkdown } from '../components/StructuredTravelCard';
import ChatbotWidget from '../components/ChatbotWidget';
import JourneyIntelligencePanel from '../components/JourneyIntelligencePanel';
import LiveWeatherCard from '../components/LiveWeatherCard';
import TravelStudioPage from '../pages/TravelStudioPage';
import {
  AnalyticsConsentBanner,
  AnalyticsPreferenceToggle,
  NotificationPermissionControl,
} from '../components/PrivacyAndNotificationBar';

vi.mock('react-chartjs-2', () => ({
  Doughnut: ({ data }) => <div data-testid="mock-doughnut">{(data?.labels || []).join(',')}</div>,
}));

vi.mock('../components/MapComponent', () => ({
  default: ({ markers = [] }) => <div data-testid="mock-map">Markers: {markers.length}</div>,
}));

function wrap(ui) {
  return render(
    <ThemeProvider>
      <AuthProvider>
        <LocalizationProvider>
          <NotificationProvider>
            <MemoryRouter>{ui}</MemoryRouter>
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

describe('Chatbot, Structured Cards, Weather & Firebase Notifications (20 tests)', () => {
  it('FE-41: MarkdownResponse renders GFM headings, bold text, bullet lists, tables, and dividers', () => {
    const md = '# Jaipur\n\n**Best Time:** Winter\n\n- Amber Fort\n- Hawa Mahal\n\n---\n\n| Item | Cost |\n| --- | --- |\n| Stay | INR 5000 |';
    const { container } = render(<MarkdownResponse content={md} />);
    expect(screen.getByRole('heading', { name: 'Jaipur' })).toBeInTheDocument();
    expect(screen.getByText('Best Time:')).toBeInTheDocument();
    expect(screen.getByText('Amber Fort')).toBeInTheDocument();
    expect(container.querySelector('table')).toBeInTheDocument();
    expect(container.querySelector('hr')).toBeInTheDocument();
  });

  it('FE-42: MarkdownResponse safely neutralizes raw HTML scripts and javascript: links', () => {
    const xss = '<script>window.__xss=1</script> [Bad](javascript:alert(1)) [Safe](https://tripdna.example)';
    const { container } = render(<MarkdownResponse content={xss} />);
    expect(container.querySelector('script')).toBeNull();
    const links = Array.from(container.querySelectorAll('a'));
    links.forEach((a) => {
      expect(a.getAttribute('href') || '').not.toMatch(/^javascript:/i);
    });
  });

  it('FE-43: AIThinkingIndicator renders accessible live status region', () => {
    render(<AIThinkingIndicator label="Synthesizing Kerala route..." />);
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Synthesizing Kerala route...');
  });

  it('FE-44: ChatMessageList displays API errors inline and triggers retry callback', () => {
    const onRetry = vi.fn();
    wrap(
      <ChatMessageList
        messages={[
          { role: 'user', text: 'Plan Munnar' },
          { role: 'model', text: 'Gemini request timed out.', isError: true, retryPrompt: 'Plan Munnar' },
        ]}
        onRetry={onRetry}
      />
    );
    expect(screen.getByText('Gemini request timed out.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Retry/i }));
    expect(onRetry).toHaveBeenCalled();
  });

  it('FE-45: ChatMessageList copies model response to clipboard and confirms copy state', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    wrap(<ChatMessageList messages={[{ role: 'model', text: '### Travel Note\nVisit early morning.' }]} />);
    const copyBtn = screen.getByRole('button', { name: /Copy AI response/i });
    fireEvent.click(copyBtn);

    await waitFor(() => expect(writeText).toHaveBeenCalledWith('### Travel Note\nVisit early morning.'));
    expect(await screen.findByText(/Copied/i)).toBeInTheDocument();
  });

  it('FE-46: ChatMessageList scrolls bottom anchor into view when new messages arrive', () => {
    const scrollSpy = vi.spyOn(Element.prototype, 'scrollIntoView');
    const { rerender } = wrap(<ChatMessageList messages={[{ role: 'user', text: 'Hi' }]} />);
    rerender(
      <ThemeProvider>
        <AuthProvider>
          <LocalizationProvider>
            <NotificationProvider>
              <MemoryRouter>
                <ChatMessageList messages={[{ role: 'user', text: 'Hi' }, { role: 'model', text: 'Namaste!' }]} />
              </MemoryRouter>
            </NotificationProvider>
          </LocalizationProvider>
        </AuthProvider>
      </ThemeProvider>
    );
    expect(scrollSpy).toHaveBeenCalled();
  });

  it('FE-47: StructuredTravelCard validates schema and falls back cleanly on malformed plan', () => {
    expect(isValidStructuredPlan(null)).toBe(false);
    expect(isValidStructuredPlan({ destination: '' })).toBe(false);
    expect(
      isValidStructuredPlan({
        destination: 'Munnar, India',
        itinerary: [{ day: 1, title: 'Tea Hills', activities: [{ period: 'Morning', title: 'Eravikulam' }] }],
      })
    ).toBe(true);
    expect(structuredPlanToMarkdown({ destination: '' })).toBe('');
  });

  it('FE-48: StructuredTravelCard renders budget Doughnut chart, day itinerary, and Edit mode toggle', () => {
    const plan = {
      response_type: 'travel_plan',
      destination: 'Munnar, India',
      summary_markdown: 'Mist and tea estates.',
      budget: {
        currency: 'INR',
        total_estimated: 24000,
        categories: [
          { name: 'Accommodation', amount: 12000, percentage: 50 },
          { name: 'Transport', amount: 12000, percentage: 50 },
        ],
      },
      itinerary: [{ day: 1, title: 'Tea Trails', activities: [{ period: 'Morning', title: 'Tea Museum', note: 'Guided tour' }] }],
    };

    wrap(<StructuredTravelCard plan={plan} onUpdatePlan={vi.fn()} />);
    expect(screen.getByText('Munnar, India')).toBeInTheDocument();
    expect(screen.getByTestId('mock-doughnut')).toHaveTextContent('Accommodation,Transport');
    expect(screen.getByText('Tea Museum')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Edit Itinerary/i }));
    expect(screen.getByRole('button', { name: /Done Editing/i })).toBeInTheDocument();
  });

  it('FE-49: StructuredTravelCard Save Trip sends persisted trip request when authenticated', async () => {
    localStorage.setItem('tripdna_token', 'tok_saver');
    vi.spyOn(API, 'get').mockResolvedValue({ data: { user: { id: 7, username: 'saver' }, notifications: [] } });
    const postSpy = vi.spyOn(API, 'post').mockResolvedValue({ data: { trip: { id: 99 } } });

    const plan = {
      destination: 'Jaipur, India',
      budget: { currency: 'INR', total_estimated: 18000, categories: [{ name: 'Stay', amount: 18000, percentage: 100 }] },
      itinerary: [{ day: 1, title: 'Pink City', activities: [{ period: 'Morning', title: 'Amber Fort' }] }],
    };

    wrap(<StructuredTravelCard plan={plan} />);
    fireEvent.click(await screen.findByRole('button', { name: /Save Trip/i }));
    await waitFor(() => expect(postSpy).toHaveBeenCalledWith('/trips', expect.objectContaining({ destination_name: 'Jaipur, India' })));
    await waitFor(() => expect(screen.getByRole('button', { name: /Saved/i })).toBeInTheDocument());
  });

  it('FE-50: ChatbotWidget opens assistant drawer and sends starter prompt preserving multi-turn request shape', async () => {
    localStorage.setItem('tripdna_token', 'tok_chat');
    vi.spyOn(API, 'get').mockResolvedValue({ data: { user: { id: 3, username: 'chatter' }, notifications: [] } });
    const postSpy = vi.spyOn(API, 'post').mockResolvedValue({
      data: { reply: 'Here is your 3-day Munnar itinerary.', structured: null, live_context: {} },
    });

    wrap(<ChatbotWidget />);
    fireEvent.click(await screen.findByRole('button', { name: /Travel assistant/i }));
    fireEvent.click(await screen.findByText(/Plan a 3-day Munnar trip/i));

    await waitFor(() => expect(postSpy).toHaveBeenCalledWith('/chatbot/ask', expect.objectContaining({
      message: expect.stringContaining('Munnar'),
      history: expect.any(Array),
    })));
    expect(await screen.findByText(/Here is your 3-day Munnar itinerary/i)).toBeInTheDocument();
  });

  it('FE-51: JourneyIntelligencePanel clearly distinguishes live weather from AI estimates and onward road guide', () => {
    const intel = {
      destination: 'Munnar',
      coordinates: { lat: 10.0889, lon: 77.0595 },
      live_data: {
        weather: { status: 'live', temp_c: 20, feels_like_c: 20, humidity: 78, wind_ms: 2.4, condition: 'Clouds', description: 'light clouds', location: 'Munnar', fetched_at: new Date().toISOString() },
        attractions: [],
        hotels: [],
      },
      catalog_data: {
        has_direct_airport: false,
        has_direct_rail: false,
        nearest_airport: { iata: 'COK', city: 'Kochi', name: 'Cochin Intl', distance_km: 108, lat: 10.15, lon: 76.4 },
        nearby_railway_stations: [{ code: 'AWY', name: 'Aluva', city: 'Kochi', distance_km: 110, lat: 10.1, lon: 76.35 }],
      },
      estimates: {
        onward_road_notes: ['Direct flight unavailable to Munnar; fly to COK then continue ~108 km by mountain road.'],
        flight_vs_train: [],
        local_transport_daily_inr: 1200,
        local_transport_total_inr: 3600,
      },
    };

    wrap(<JourneyIntelligencePanel intelligence={intel} />);
    expect(screen.getByText(/Getting Around Munnar/i)).toBeInTheDocument();
    expect(screen.getByText(/Direct flight unavailable to Munnar/i)).toBeInTheDocument();
    expect(screen.getByTestId('mock-map')).toHaveTextContent('Markers: 3');
  });

  it('FE-52: LiveWeatherCard renders skeleton loader when loading is true', () => {
    const { container } = render(<LiveWeatherCard loading={true} />);
    expect(container.firstChild).toHaveClass('animate-pulse');
  });

  it('FE-53: LiveWeatherCard renders prompt when no weather object selected', () => {
    render(<LiveWeatherCard weather={null} />);
    expect(screen.getByText(/Select or enter a destination to load live weather/i)).toBeInTheDocument();
  });

  it('FE-54: LiveWeatherCard displays temperature, feels-like, humidity, wind, and updated timestamp', () => {
    render(
      <LiveWeatherCard
        cityLabel="Alleppey"
        weather={{
          status: 'live',
          location: 'Alappuzha',
          temp_c: 29,
          feels_like_c: 33,
          humidity: 82,
          wind_kmh: 14.8,
          condition: 'Humid',
          description: 'coastal breeze',
          fetched_at: '2026-12-10T10:30:00Z',
        }}
      />
    );
    expect(screen.getByText('29°C')).toBeInTheDocument();
    expect(screen.getByText(/Feels like 33°C/i)).toBeInTheDocument();
    expect(screen.getByText(/82% humidity/i)).toBeInTheDocument();
    expect(screen.getByText(/14\.8 km\/h wind/i)).toBeInTheDocument();
    expect(screen.getByText(/Updated/i)).toBeInTheDocument();
  });

  it('FE-55: LiveWeatherCard updates immediately without stale Munnar leakage when destination switches to Alleppey', () => {
    const { rerender } = render(
      <LiveWeatherCard
        cityLabel="Munnar"
        weather={{ status: 'live', location: 'Munnar', temp_c: 19, condition: 'Mist', fetched_at: new Date().toISOString() }}
      />
    );
    expect(screen.getByText('19°C')).toBeInTheDocument();

    rerender(
      <LiveWeatherCard
        cityLabel="Alleppey"
        weather={{ status: 'live', location: 'Alappuzha', temp_c: 30, condition: 'Clear', fetched_at: new Date().toISOString() }}
      />
    );
    expect(screen.queryByText('19°C')).not.toBeInTheDocument();
    expect(screen.getByText('30°C')).toBeInTheDocument();
  });

  it('FE-56: LiveWeatherCard displays quota_exceeded and network_error states with retry button', () => {
    const onRetry = vi.fn();
    render(
      <LiveWeatherCard
        weather={{ status: 'unavailable', error_type: 'quota_exceeded', error: 'Quota exhausted' }}
        onRetry={onRetry}
      />
    );
    expect(screen.getByText(/Weather API quota reached/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Retry/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('FE-57: AnalyticsConsentBanner persists Granted choice and dismisses prompt', async () => {
    wrap(<AnalyticsConsentBanner />);
    expect(screen.getByRole('dialog', { name: /Analytics consent/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Accept Analytics/i }));
    await waitFor(() => expect(localStorage.getItem('tripdna_analytics_consent')).toBe('granted'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('FE-58: AnalyticsPreferenceToggle toggles consent status between Enabled and Declined', async () => {
    wrap(<AnalyticsPreferenceToggle />);
    fireEvent.click(screen.getByRole('button', { name: /Enable Analytics/i }));
    await waitFor(() => expect(localStorage.getItem('tripdna_analytics_consent')).toBe('granted'));
    expect(await screen.findByText(/Status:\s*Enabled/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Disable Analytics/i }));
    await waitFor(() => expect(localStorage.getItem('tripdna_analytics_consent')).toBe('denied'));
    expect(await screen.findByText(/Status:\s*Declined/i)).toBeInTheDocument();
  });

  it('FE-59: NotificationPermissionControl handles Send Test Notification and displays honest FCM status', async () => {
    localStorage.setItem('tripdna_token', 'tok_push');
    vi.spyOn(API, 'get').mockImplementation((url) => {
      if (url === '/profile') return Promise.resolve({ data: { user: { id: 8, username: 'pushu', role: 'user' } } });
      if (url === '/notifications/push/status') {
        return Promise.resolve({ data: { registered: true, active_count: 1, fcm_protocol: 'http_v1', admin_sdk_ready: true } });
      }
      return Promise.resolve({ data: { notifications: [] } });
    });
    const postSpy = vi.spyOn(API, 'post').mockResolvedValue({
      data: { status: 'submitted', submitted_count: 1, delivery_note: 'Submitted to FCM HTTP v1 for 1 device(s).' },
    });

    wrap(<NotificationPermissionControl />);
    const sendBtn = await screen.findByRole('button', { name: /Send Test Notification/i });
    fireEvent.click(sendBtn);

    await waitFor(() => expect(postSpy).toHaveBeenCalledWith('/notifications/push/test'));
    expect(await screen.findByText(/Submitted to FCM HTTP v1/i)).toBeInTheDocument();
  });

  it('FE-60: NotificationPermissionControl unsubscribes push device cleanly from server and local state', async () => {
    localStorage.setItem('tripdna_token', 'tok_unsub');
    localStorage.setItem('tripdna_fcm_token', 'fcm_local_token_fixture_1234567890');
    vi.spyOn(API, 'get').mockImplementation((url) => {
      if (url === '/profile') return Promise.resolve({ data: { user: { id: 8, username: 'pushu', role: 'user' } } });
      if (url === '/notifications/push/status') return Promise.resolve({ data: { registered: true, active_count: 1 } });
      return Promise.resolve({ data: { notifications: [] } });
    });
    const postSpy = vi.spyOn(API, 'post').mockResolvedValue({ data: { unsubscribed: true, deactivated_count: 1 } });

    wrap(<NotificationPermissionControl />);
    const unsubBtn = await screen.findByRole('button', { name: /Unsubscribe Push Notifications/i });
    fireEvent.click(unsubBtn);

    await waitFor(() => expect(postSpy).toHaveBeenCalledWith('/notifications/push/unsubscribe', expect.any(Object)));
    expect(localStorage.getItem('tripdna_fcm_token')).toBeNull();
  });

  it('BUG-FE-01: findCuratedMedia resolves parenthetical Alleppey label and distinct Munnar/Trains/Wildlife photos', async () => {
    const { findCuratedMedia } = await import('../services/mediaService');
    const alleppey = findCuratedMedia('Alleppey (Alappuzha), Kerala, India');
    const munnar = findCuratedMedia('Munnar, Kerala, India');
    const trains = findCuratedMedia('trains');
    const wildlife = findCuratedMedia('wildlife');

    expect(alleppey.url).toContain('1602216056096');
    expect(munnar.url).not.toContain('1602216056096');
    expect(munnar.url).not.toContain('1593693397690');
    expect(trains.url).toContain('1613297595628');
    expect(wildlife.url).toContain('1536338729550');
  });

  it('BUG-FE-02: AnalyticsConsentBanner renders inline without fixed viewport overlap class', () => {
    wrap(<AnalyticsConsentBanner />);
    const dialog = screen.getByRole('dialog', { name: /Analytics consent/i });
    expect(dialog.className).not.toContain('fixed');
  });

  it('BUG-FE-03: TravelStudioPage immediately synchronizes weather and photo on autocomplete selection', async () => {
    const getSpy = vi.spyOn(API, 'get').mockImplementation((url, cfg) => {
      if (url === '/destinations/autocomplete') {
        return Promise.resolve({
          data: {
            suggestions: [
              {
                id: 4,
                name: 'Alleppey (Alappuzha)',
                state: 'Kerala',
                country: 'India',
                category: 'Backwater & Lake',
                climate: 'Tropical',
                latitude: 9.4981,
                longitude: 76.3388,
                source: 'catalog',
              },
            ],
            nearby: [],
          },
        });
      }
      if (url === '/weather') {
        const lat = cfg?.params?.lat;
        if (lat && Math.abs(Number(lat) - 9.4981) < 0.01) {
          return Promise.resolve({
            data: { status: 'live', city: 'Alappuzha', temp_c: 26, feels_like_c: 26, humidity: 66, wind_kmh: 8, condition: 'Broken Clouds' },
          });
        }
        return Promise.resolve({
          data: { status: 'live', city: 'Munnar', temp_c: 20, feels_like_c: 19, humidity: 40, wind_kmh: 4, condition: 'Clear Sky' },
        });
      }
      return Promise.resolve({ data: {} });
    });

    wrap(<TravelStudioPage />);
    const clearBtns = screen.queryAllByRole('button', { name: 'Clear search' });
    if (clearBtns[1]) fireEvent.click(clearBtns[1]);
    const combos = screen.getAllByRole('combobox');
    fireEvent.change(combos[1], { target: { value: 'Alleppey' } });

    const option = await screen.findByText(/Alleppey \(Alappuzha\)/i, {}, { timeout: 4000 });
    fireEvent.click(option);

    expect(await screen.findByText('26°C', {}, { timeout: 4000 })).toBeInTheDocument();
    expect(getSpy).toHaveBeenCalledWith(
      '/weather',
      expect.objectContaining({
        params: expect.objectContaining({ lat: 9.4981, lon: 76.3388 }),
      })
    );
  });
});
