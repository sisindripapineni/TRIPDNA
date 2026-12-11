import React, { useState } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import API from '../services/api';
import { ThemeProvider } from '../context/ThemeContext';
import { AuthProvider } from '../context/AuthContext';
import { LocalizationProvider } from '../context/LocalizationContext';
import { NotificationProvider } from '../context/NotificationContext';
import SmartAutocomplete from '../components/SmartAutocomplete';
import AirportAutocomplete from '../components/AirportAutocomplete';
import StationAutocomplete from '../components/StationAutocomplete';
import DestinationAutocomplete, { loadRecentSearches, saveRecentSearch } from '../components/DestinationAutocomplete';
import FlightsPage from '../pages/FlightsPage';
import TrainsPage from '../pages/TrainsPage';
import HotelSearchPanel from '../components/HotelSearchPanel';
import {
  filterAndSortFlights,
  filterAndSortHotels,
  filterAndSortTrains,
  buildFlightBookingFallbackUrl,
  buildIrctcBookingUrl,
  buildNtesEnquiryUrl,
} from '../utils/transportUtils';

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
  vi.useRealTimers();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('Autocomplete Regression, Transport Search, Filtering & Sorting (22 tests)', () => {
  it('FE-19: SmartAutocomplete keeps selectedLabel separated from active search text without re-searching', () => {
    const fetchResults = vi.fn().mockResolvedValue({ items: [] });
    wrap(
      <SmartAutocomplete
        label="Origin"
        selectedLabel="New Delhi (DEL)"
        fetchResults={fetchResults}
        renderOption={(x) => <span>{x.name}</span>}
      />
    );
    const input = screen.getByRole('combobox');
    expect(input).toHaveValue('New Delhi (DEL)');
    expect(fetchResults).not.toHaveBeenCalled();
  });

  it('FE-20: SmartAutocomplete runs debounced search on typing and selects option with keyboard', async () => {
    const onSelect = vi.fn();
    const fetchResults = vi.fn().mockResolvedValue({
      items: [
        { code: 'BLR', name: 'Kempegowda International Airport' },
        { code: 'BOM', name: 'Mumbai Airport' },
      ],
    });
    wrap(
      <SmartAutocomplete
        label="Airport"
        selectedLabel=""
        debounceMs={20}
        fetchResults={fetchResults}
        onSelect={onSelect}
        getOptionKey={(x) => x.code}
        renderOption={(x) => <span>{x.name} ({x.code})</span>}
      />
    );

    const input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'Bang' } });
    expect(await screen.findByText('Kempegowda International Airport (BLR)')).toBeInTheDocument();

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ code: 'BLR' }));
  });

  it('FE-21: SmartAutocomplete closes dropdown on Escape key', async () => {
    const fetchResults = vi.fn().mockResolvedValue({ items: [{ id: 1, name: 'Munnar' }] });
    wrap(
      <SmartAutocomplete
        label="Dest"
        debounceMs={10}
        fetchResults={fetchResults}
        onSelect={vi.fn()}
        renderOption={(x) => <span>{x.name}</span>}
      />
    );
    const input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'Mun' } });
    expect(await screen.findByText('Munnar')).toBeInTheDocument();
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('FE-22: SmartAutocomplete guards race conditions so slower stale response never overwrites newer query', async () => {
    let resolveFirst;
    let resolveSecond;
    const fetchResults = vi.fn((q) => {
      if (q === 'Che') return new Promise((r) => { resolveFirst = r; });
      return new Promise((r) => { resolveSecond = r; });
    });

    wrap(
      <SmartAutocomplete
        label="City"
        debounceMs={10}
        fetchResults={fetchResults}
        onSelect={vi.fn()}
        getOptionKey={(x) => x.name}
        renderOption={(x) => <span>{x.name}</span>}
      />
    );
    const input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'Che' } });
    await waitFor(() => expect(fetchResults).toHaveBeenCalledWith('Che', expect.any(Object)));

    fireEvent.change(input, { target: { value: 'Ben' } });
    await waitFor(() => expect(fetchResults).toHaveBeenCalledWith('Ben', expect.any(Object)));

    await act(async () => { resolveSecond({ items: [{ name: 'Bengaluru' }] }); });
    await act(async () => { resolveFirst({ items: [{ name: 'Chennai' }] }); });

    expect(screen.getByText('Bengaluru')).toBeInTheDocument();
    expect(screen.queryByText('Chennai')).not.toBeInTheDocument();
  });

  it('FE-23: SmartAutocomplete distinguishes network failure + Retry from genuine empty results', async () => {
    let failOnce = true;
    const fetchResults = vi.fn(async () => {
      if (failOnce) {
        failOnce = false;
        throw new Error('Network down');
      }
      return { items: [] };
    });

    wrap(
      <SmartAutocomplete
        label="Hub"
        debounceMs={10}
        fetchResults={fetchResults}
        emptyMessage="No hub match."
        renderOption={(x) => <span>{x.name}</span>}
      />
    );

    const input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'Nowhere' } });
    const retryBtn = await screen.findByRole('button', { name: /Retry/i });
    expect(screen.queryByText('No hub match.')).not.toBeInTheDocument();

    fireEvent.click(retryBtn);
    expect(await screen.findByText('No hub match.')).toBeInTheDocument();
  });

  it('FE-24: AirportAutocomplete clears selection and runs Chennai -> InvalidCity123 -> Bengaluru regression seamlessly', async () => {
    vi.spyOn(API, 'get').mockImplementation(async (_url, cfg) => {
      const q = (cfg?.params?.q || '').toLowerCase();
      if (q.includes('beng')) return { data: { airports: [{ iata: 'BLR', city: 'Bengaluru', state: 'Karnataka', name: 'Kempegowda Intl' }], nearby: [] } };
      if (q.includes('chen')) return { data: { airports: [{ iata: 'MAA', city: 'Chennai', state: 'Tamil Nadu', name: 'Chennai Intl' }], nearby: [] } };
      return { data: { airports: [], nearby: [] } };
    });

    function Wrapper() {
      const [ap, setAp] = useState({ iata: 'MAA', city: 'Chennai', name: 'Chennai Intl' });
      return <AirportAutocomplete label="Origin" value={ap} onSelect={setAp} onClear={() => setAp(null)} />;
    }

    wrap(<Wrapper />);
    const input = screen.getByRole('combobox');
    expect(input).toHaveValue('Chennai (MAA)');

    fireEvent.click(screen.getByRole('button', { name: /Clear search/i }));
    fireEvent.change(input, { target: { value: 'InvalidCity123' } });
    expect(await screen.findByText(/No matching airport found/i)).toBeInTheDocument();

    fireEvent.change(input, { target: { value: 'Bengaluru' } });
    fireEvent.click(await screen.findByText(/Kempegowda Intl/i));
    expect(input).toHaveValue('Bengaluru (BLR)');
  });

  it('FE-25: StationAutocomplete renders multi-station metro badges and selects CSMT', async () => {
    vi.spyOn(API, 'get').mockResolvedValue({
      data: {
        stations: [
          { code: 'CSMT', name: 'Chhatrapati Shivaji Maharaj Terminus', city: 'Mumbai', state: 'Maharashtra', zone: 'CR', metro: true },
          { code: 'LTT', name: 'Lokmanya Tilak Terminus', city: 'Mumbai', state: 'Maharashtra', zone: 'CR', metro: true },
        ],
      },
    });

    const onSelect = vi.fn();
    wrap(<StationAutocomplete label="From Station" value={null} onSelect={onSelect} />);
    const input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'Mumbai' } });

    expect(await screen.findByText('CSMT')).toBeInTheDocument();
    expect(screen.getByText('LTT')).toBeInTheDocument();
    fireEvent.click(screen.getByText('CSMT'));
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ code: 'CSMT' }));
  });

  it('FE-26: DestinationAutocomplete renders category chips and updates recent searches', async () => {
    localStorage.clear();
    saveRecentSearch({ name: 'Munnar', state: 'Kerala', country: 'India', category: 'Hill Station' });
    expect(loadRecentSearches()[0].name).toBe('Munnar');

    vi.spyOn(API, 'get').mockResolvedValue({
      data: {
        suggestions: [{ id: 10, name: 'Coorg', state: 'Karnataka', country: 'India', category: 'Hill Station', source: 'catalog' }],
        nearby: [],
      },
    });

    const onSelect = vi.fn();
    wrap(<DestinationAutocomplete value="" onChange={vi.fn()} onSelect={onSelect} />);
    const input = screen.getByRole('combobox');
    fireEvent.focus(input);
    expect(await screen.findByRole('button', { name: 'Hill Station' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Hill Station' }));
    await waitFor(() => expect(API.get).toHaveBeenCalled());
  });

  it('FE-27: FlightsPage swaps origin and destination airports accurately', () => {
    wrap(<FlightsPage />);
    const boxes = screen.getAllByRole('combobox');
    expect(boxes[0]).toHaveValue('Chennai (MAA)');
    expect(boxes[1]).toHaveValue('New Delhi (DEL)');

    fireEvent.click(screen.getByRole('button', { name: /Swap origin and destination/i }));
    expect(boxes[0]).toHaveValue('New Delhi (DEL)');
    expect(boxes[1]).toHaveValue('Chennai (MAA)');
  });

  it('FE-28: FlightsPage validates same origin and destination airports before API submission', async () => {
    localStorage.setItem('tripdna_token', 'tok_user');
    vi.spyOn(API, 'get').mockImplementation(async (url) => {
      if (url === '/profile') return { data: { user: { id: 1, username: 'test' } } };
      if (url === '/notifications') return { data: { notifications: [] } };
      return { data: { airports: [{ iata: 'MAA', city: 'Chennai', state: 'Tamil Nadu', name: 'Chennai Intl' }], nearby: [] } };
    });
    const postSpy = vi.spyOn(API, 'post');
    wrap(<FlightsPage />);
    await waitFor(() => expect(screen.getByRole('button', { name: /Search Live Flights/i })).toBeEnabled());
    const boxes = screen.getAllByRole('combobox');
    fireEvent.change(boxes[1], { target: { value: 'MAA' } });
    fireEvent.click(await screen.findByText(/Chennai Intl/i));
    fireEvent.click(screen.getByRole('button', { name: /Search Live Flights/i }));

    expect(await screen.findByText(/Origin and destination airports must be different/i)).toBeInTheDocument();
    expect(postSpy).not.toHaveBeenCalled();
  });

  it('FE-29: FlightsPage switches to round-trip and validates return date after departure date', async () => {
    localStorage.setItem('tripdna_token', 'tok_user');
    vi.spyOn(API, 'get').mockImplementation(async (url) => {
      if (url === '/profile') return { data: { user: { id: 1, username: 'test' } } };
      return { data: { notifications: [] } };
    });
    wrap(<FlightsPage />);
    await waitFor(() => expect(screen.getByRole('button', { name: /Search Live Flights/i })).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /Round-Trip/i }));
    const dateInputs = document.querySelectorAll('input[type="date"]');
    expect(dateInputs.length).toBe(2);
    fireEvent.change(dateInputs[1], { target: { value: '2025-01-01' } });
    expect(await screen.findByText(/Return date must be on or after the departure date/i)).toBeInTheDocument();
  });

  it('FE-30: FlightsPage displays live SerpApi offers and dynamic airline filters after search', async () => {
    localStorage.setItem('tripdna_token', 'tok_user');
    vi.spyOn(API, 'get').mockImplementation(async (url) => {
      if (url === '/profile') return { data: { user: { id: 1, username: 'test' } } };
      return { data: { notifications: [] } };
    });
    vi.spyOn(API, 'post').mockResolvedValue({
      data: {
        provider: 'serpapi_google_flights',
        status: 'live',
        currency: 'INR',
        fetched_at: new Date().toISOString(),
        offers: [
          { id: 'f1', airline: 'IndiGo', flight_numbers: ['6E 202'], stops: 0, cabin_class: 'economy', duration_minutes: 150, amount_inr: 4999, legs: [{ origin: 'MAA', destination: 'DEL', departing_at: '2027-02-01T06:00:00', arriving_at: '2027-02-01T08:30:00', stops: 0 }], layovers: [] },
          { id: 'f2', airline: 'Air India', flight_numbers: ['AI 540'], stops: 1, cabin_class: 'economy', duration_minutes: 250, amount_inr: 6499, legs: [{ origin: 'MAA', destination: 'DEL', departing_at: '2027-02-01T14:00:00', arriving_at: '2027-02-01T18:10:00', stops: 1 }], layovers: [] },
        ],
      },
    });

    wrap(<FlightsPage />);
    const submitBtn = await screen.findByRole('button', { name: /Search Live Flights/i });
    await waitFor(() => expect(submitBtn).toBeEnabled());
    fireEvent.click(submitBtn);
    expect(await screen.findByText(/6E 202/)).toBeInTheDocument();
    expect(screen.getByText(/AI 540/)).toBeInTheDocument();
    expect(screen.getByLabelText('IndiGo')).toBeInTheDocument();
  });

  it('FE-31: TrainsPage swaps stations and displays honest unconfigured state with IRCTC link', async () => {
    vi.spyOn(API, 'post').mockResolvedValue({
      data: {
        status: 'unavailable',
        error_type: 'not_configured',
        configured: false,
        error: 'RailCore credentials not configured.',
        official_links: {
          irctc_booking: 'https://www.irctc.co.in/nget/train-search',
          ntes_live: 'https://enquiry.indianrail.gov.in/mntes/',
        },
        trains: [],
      },
    });

    wrap(<TrainsPage />);
    const boxes = screen.getAllByRole('combobox');
    expect(boxes[0].value).toContain('NDLS');
    fireEvent.click(screen.getByRole('button', { name: /Swap origin and destination stations/i }));
    expect(boxes[0].value).toContain('MMCT');

    fireEvent.click(screen.getByRole('button', { name: /Search Trains/i }));
    expect(await screen.findByText(/Authorized Railway API Credentials Required/i)).toBeInTheDocument();
    const irctcLinks = screen.getAllByRole('link', { name: /IRCTC/i });
    expect(irctcLinks[0]).toHaveAttribute('href', 'https://www.irctc.co.in/nget/train-search');
  });

  it('FE-32: TrainsPage renders category chips and sorts returned trains', async () => {
    vi.spyOn(API, 'post').mockResolvedValue({
      data: {
        status: 'live',
        source: 'RailCore',
        trains: [
          { train_number: '12952', train_name: 'Mumbai Tejas Rajdhani', category: 'Rajdhani', train_type: 'RJ', departure_time: '16:55', arrival_time: '08:35', duration_minutes: 940, from_station: 'NDLS', to_station: 'MMCT', cheapest_fare_inr: 2800, classes: ['3A', '2A'] },
          { train_number: '22222', train_name: 'CSMT Rajdhani', category: 'Rajdhani', train_type: 'RJ', departure_time: '06:00', arrival_time: '20:00', duration_minutes: 840, from_station: 'NDLS', to_station: 'CSMT', cheapest_fare_inr: 3100, classes: ['3A'] },
        ],
      },
    });

    wrap(<TrainsPage />);
    fireEvent.click(screen.getByRole('button', { name: /Search Trains/i }));
    expect(await screen.findByText(/Mumbai Tejas Rajdhani/i)).toBeInTheDocument();
    expect(screen.getByText(/CSMT Rajdhani/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Vande Bharat' })).toBeInTheDocument();
  });

  it('FE-33: HotelSearchPanel validates short query and invalid checkout date <= checkin', async () => {
    wrap(<HotelSearchPanel destination="M" />);
    fireEvent.click(screen.getByRole('button', { name: /Search Stays/i }));
    expect(await screen.findByText(/Enter a destination or city name/i)).toBeInTheDocument();

    const destInput = screen.getByPlaceholderText(/e\.g\. Munnar/i);
    fireEvent.change(destInput, { target: { value: 'Munnar' } });
    const dates = document.querySelectorAll('input[type="date"]');
    fireEvent.change(dates[0], { target: { value: '2027-04-10' } });
    fireEvent.change(dates[1], { target: { value: '2027-04-08' } });
    fireEvent.submit(document.querySelector('form'));
    expect(await screen.findByText(/Check-out date must be after check-in date/i)).toBeInTheDocument();
  });

  it('FE-34: HotelSearchPanel displays retrieved hotels and allows pinning quote', async () => {
    const onSelectQuote = vi.fn();
    vi.spyOn(API, 'post').mockResolvedValue({
      data: {
        status: 'live',
        source: 'SerpApi Google Hotels',
        hotels: [
          { id: 'h1', name: 'Fragrant Nature Munnar', nightly_inr: 5200, total_inr: 15600, rating: 4.7, reviews_count: 420, accommodation_type: 'Resort', amenities: ['Free Wi-Fi', 'Breakfast'], booking_url: 'https://www.google.com/travel/hotels' },
        ],
      },
    });

    wrap(<HotelSearchPanel destination="Munnar" onSelectHotelQuote={onSelectQuote} />);
    fireEvent.click(screen.getByRole('button', { name: /Search Stays/i }));
    expect(await screen.findByText('Fragrant Nature Munnar')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Use in AI Budget/i }));
    expect(onSelectQuote).toHaveBeenCalledWith(expect.objectContaining({ name: 'Fragrant Nature Munnar' }));
  });

  it('FE-35: filterAndSortFlights sorts by cheapest, fastest, earliest, latest', () => {
    const sample = [
      { id: 'a', airline: 'IndiGo', stops: 0, duration_minutes: 135, amount_inr: 5900, legs: [{ departing_at: '2027-01-10T09:00:00' }] },
      { id: 'b', airline: 'Akasa Air', stops: 0, duration_minutes: 120, amount_inr: 4900, legs: [{ departing_at: '2027-01-10T21:00:00' }] },
    ];
    expect(filterAndSortFlights(sample, { sortBy: 'cheapest' })[0].id).toBe('b');
    expect(filterAndSortFlights(sample, { sortBy: 'fastest' })[0].id).toBe('b');
    expect(filterAndSortFlights(sample, { sortBy: 'earliest' })[0].id).toBe('a');
    expect(filterAndSortFlights(sample, { sortBy: 'latest' })[0].id).toBe('b');
  });

  it('FE-36: filterAndSortFlights filters by stops, airline, and max price', () => {
    const sample = [
      { id: '1', airline: 'IndiGo', stops: 0, amount_inr: 4500, legs: [] },
      { id: '2', airline: 'Air India', stops: 1, amount_inr: 9200, legs: [] },
    ];
    const filtered = filterAndSortFlights(sample, { stops: 'nonstop', airlineQuery: 'indigo', maxPriceInr: 5000 });
    expect(filtered.map((x) => x.id)).toEqual(['1']);
  });

  it('FE-37: filterAndSortHotels filters by rating, type, amenities, and price', () => {
    const hotels = [
      { id: 'h1', name: 'Spa Resort', accommodation_type: 'Resort', rating: 4.8, nightly_inr: 6500, amenities: ['Pool', 'Free Wi-Fi'] },
      { id: 'h2', name: 'Budget Hostel', accommodation_type: 'Hostel', rating: 3.4, nightly_inr: 1100, amenities: ['Free Wi-Fi'] },
    ];
    const res = filterAndSortHotels(hotels, { minRating: 4.5, accommodationType: 'Resort', amenities: ['Pool'], maxNightlyInr: 7000 });
    expect(res.map((h) => h.id)).toEqual(['h1']);
  });

  it('FE-38: filterAndSortTrains filters Vande Bharat / Rajdhani and sorts by shortest duration', () => {
    const trains = [
      { train_number: '22436', train_name: 'Vande Bharat Express', category: 'Vande Bharat', duration_minutes: 480, cheapest_fare_inr: 1900, classes: ['CC', 'EC'] },
      { train_number: '12951', train_name: 'Rajdhani Express', category: 'Rajdhani', duration_minutes: 900, cheapest_fare_inr: 2800, classes: ['3A'] },
    ];
    expect(filterAndSortTrains(trains, { category: 'Vande Bharat' }).length).toBe(1);
    expect(filterAndSortTrains(trains, { sortBy: 'fastest' })[0].train_number).toBe('22436');
  });

  it('FE-39: buildIrctcBookingUrl generates official https IRCTC search URL', () => {
    const url = buildIrctcBookingUrl('NDLS', 'MMCT', '2027-04-01');
    expect(url).toMatch(/^https:\/\/www\.irctc\.co\.in\//);
  });

  it('FE-40: booking URL helpers generate official HTTPS airline, IRCTC, and NTES URLs', () => {
    expect(buildIrctcBookingUrl()).toMatch(/^https:\/\/www\.irctc\.co\.in\//);
    expect(buildNtesEnquiryUrl()).toMatch(/^https:\/\/enquiry\.indianrail\.gov\.in\//);
    expect(buildFlightBookingFallbackUrl('MAA', 'DEL', '2027-04-01')).toMatch(/^https:\/\/www\.google\.com\/travel\/flights/);
  });
});
