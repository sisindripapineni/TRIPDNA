import React, { useState, useMemo, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Plane,
  ArrowLeftRight,
  Calendar,
  Users,
  SlidersHorizontal,
  Clock,
  Luggage,
  ExternalLink,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  Search,
  Ticket,
  ChevronUp,
} from 'lucide-react';
import API from '../services/api';
import { useAuth } from '../context/AuthContext';
import PlannerHero from '../components/PlannerHero';
import PageTransition from '../components/PageTransition';
import DataStateBadge from '../components/DataStateBadge';
import AirportAutocomplete from '../components/AirportAutocomplete';
import { trackFlightSearch, tracePerformance } from '../services/firebase';
import {
  formatDurationMinutes,
  formatIsoTime,
  formatIsoDateShort,
  getOfferPriceInr,
  filterAndSortFlights,
} from '../utils/transportUtils';

const todayIso = () => new Date().toISOString().slice(0, 10);
const plusDaysIso = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};

export default function FlightsPage() {
  const { user } = useAuth();
  const location = useLocation();

  const [originAirport, setOriginAirport] = useState({
    iata: location.state?.originIata || 'MAA',
    city: location.state?.originCity || 'Chennai',
    name: 'Chennai International Airport',
  });
  const [destAirport, setDestAirport] = useState({
    iata: location.state?.destIata || 'DEL',
    city: location.state?.destCity || 'New Delhi',
    name: 'Indira Gandhi International Airport',
  });

  const [providerMode, setProviderMode] = useState('serpapi'); // 'serpapi' | 'duffel'
  const [tripType, setTripType] = useState('one_way');
  const [departureDate, setDepartureDate] = useState(location.state?.departure || plusDaysIso(7));
  const [returnDate, setReturnDate] = useState(location.state?.returnDate || plusDaysIso(11));
  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);
  const [cabinClass, setCabinClass] = useState('economy');

  const [flightData, setFlightData] = useState(null);
  const [selectedOutbound, setSelectedOutbound] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // On-demand booking_token state cached by offer id
  const [bookingOptionsById, setBookingOptionsById] = useState({});
  const [bookingBusyId, setBookingBusyId] = useState('');
  const [openBookingId, setOpenBookingId] = useState('');

  // Dynamic filters & sorting
  const [airlineQuery, setAirlineQuery] = useState('');
  const [selectedAirlines, setSelectedAirlines] = useState([]);
  const [stopsFilter, setStopsFilter] = useState('any');
  const [classFilter, setClassFilter] = useState('all');
  const [departureWindow, setDepartureWindow] = useState('any');
  const [arrivalWindow, setArrivalWindow] = useState('any');
  const [maxPriceInr, setMaxPriceInr] = useState('');
  const [sortBy, setSortBy] = useState('cheapest');

  useEffect(() => {
    if (location.state?.originIata) {
      setOriginAirport({
        iata: location.state.originIata,
        city: location.state.originCity || location.state.originIata,
      });
    }
    if (location.state?.destIata) {
      setDestAirport({
        iata: location.state.destIata,
        city: location.state.destCity || location.state.destIata,
      });
    }
  }, [location.state]);

  const dateValidationError = useMemo(() => {
    if (!originAirport?.iata || !destAirport?.iata) {
      return 'Select both origin and destination airports.';
    }
    if (!departureDate) return 'Choose a departure date.';
    if (departureDate < todayIso()) return 'Departure date cannot be in the past.';
    if (tripType === 'round_trip') {
      if (!returnDate) return 'Choose a return date for round-trip flights.';
      if (returnDate < departureDate) return 'Return date must be on or after the departure date.';
    }
    if (originAirport.iata === destAirport.iata) {
      return 'Origin and destination airports must be different.';
    }
    if (adults + children > 9) {
      return 'Maximum 9 total passengers per search.';
    }
    return '';
  }, [departureDate, returnDate, tripType, originAirport?.iata, destAirport?.iata, adults, children]);

  const swapAirports = () => {
    setOriginAirport(destAirport);
    setDestAirport(originAirport);
  };

  const runFlightSearch = async ({ departureToken = null, outboundSummary = null } = {}) => {
    if (dateValidationError) {
      setError(dateValidationError);
      return;
    }
    if (!user) {
      setError('Sign in to search flight offers.');
      return;
    }
    setLoading(true);
    setError('');
    if (!departureToken) {
      setFlightData(null);
      setSelectedOutbound(null);
      setBookingOptionsById({});
      setOpenBookingId('');
    }
    try {
      const res = await tracePerformance('flight_search', () =>
        API.post('/live/flights', {
          origin: originAirport.iata,
          destination: destAirport.iata,
          departure: departureDate,
          return_date: tripType === 'round_trip' ? returnDate : null,
          adults: Number(adults),
          children: Number(children),
          cabin_class: cabinClass,
          provider: providerMode,
          ...(departureToken ? { departure_token: departureToken } : {}),
        })
      );
      trackFlightSearch({
        origin: originAirport.iata,
        destination: destAirport.iata,
        tripType,
        cabinClass,
        provider: providerMode,
      });
      setFlightData(res.data);
      if (outboundSummary) {
        setSelectedOutbound(outboundSummary);
      }
      setSelectedAirlines([]);
      setAirlineQuery('');
      setMaxPriceInr('');
    } catch (err) {
      if (err?.response?.data?.offers) {
        setFlightData(err.response.data);
      }
      setError(
        err?.response?.data?.error ||
          'Flight provider temporarily unavailable. Please check quota or try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const searchFlights = (e) => {
    if (e) e.preventDefault();
    runFlightSearch();
  };

  const fetchBookingOptions = async (offer) => {
    const id = offer.id;
    if (openBookingId === id) {
      setOpenBookingId('');
      return;
    }
    setOpenBookingId(id);
    if (bookingOptionsById[id]) return;
    if (!offer.booking_token) return;

    setBookingBusyId(id);
    try {
      const res = await API.post('/live/flights/booking-options', {
        booking_token: offer.booking_token,
      });
      setBookingOptionsById((prev) => ({ ...prev, [id]: res.data }));
    } catch (err) {
      setBookingOptionsById((prev) => ({
        ...prev,
        [id]: {
          status: 'unavailable',
          error: err?.response?.data?.error || 'Could not load booking options.',
          booking_options: [],
        },
      }));
    } finally {
      setBookingBusyId('');
    }
  };

  const offers = flightData?.offers || [];

  // Populate airlines strictly from actual returned offers (never hardcode unavailable carriers)
  const airlineOptions = useMemo(() => {
    const set = new Set();
    offers.forEach((o) => {
      if (o.airline) set.add(o.airline);
      (o.airlines || []).forEach((a) => set.add(a));
    });
    return Array.from(set).sort();
  }, [offers]);

  const maxObservedInr = useMemo(() => {
    const prices = offers.map(getOfferPriceInr).filter(Number.isFinite);
    return prices.length ? Math.ceil(Math.max(...prices) / 500) * 500 : 100000;
  }, [offers]);

  const filteredOffers = useMemo(
    () =>
      filterAndSortFlights(offers, {
        airlineQuery,
        airlines: selectedAirlines,
        stops: stopsFilter,
        cabinClass: classFilter,
        maxPriceInr: maxPriceInr ? Number(maxPriceInr) : null,
        departureWindow,
        arrivalWindow,
        sortBy,
      }),
    [
      offers,
      airlineQuery,
      selectedAirlines,
      stopsFilter,
      classFilter,
      maxPriceInr,
      departureWindow,
      arrivalWindow,
      sortBy,
    ]
  );

  const toggleAirline = (name) => {
    setSelectedAirlines((prev) =>
      prev.includes(name) ? prev.filter((a) => a !== name) : [...prev, name]
    );
  };

  const resetAllFilters = () => {
    setAirlineQuery('');
    setSelectedAirlines([]);
    setStopsFilter('any');
    setClassFilter('all');
    setDepartureWindow('any');
    setArrivalWindow('any');
    setMaxPriceInr('');
  };

  const isDemoMode = providerMode === 'duffel' || flightData?.status === 'test';

  return (
    <PageTransition className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <PlannerHero
        destination={destAirport.city || 'New Delhi'}
        eyebrow="TripDNA Air · Google Flights via SerpApi"
        title="Compare live flights with clarity."
        subtitle="Real flight schedules, airlines, layovers, INR fares, and booking options powered by SerpApi Google Flights — plus separate Duffel sandbox demonstration mode."
      />

      {/* Search Form */}
      <form onSubmit={searchFlights} className="editorial-panel rounded-3xl p-5 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full bg-[#EFEAE0] dark:bg-[#142D27] p-1 border border-[#CBB89E]/45">
              {[
                ['one_way', 'One-Way'],
                ['round_trip', 'Round-Trip'],
              ].map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setTripType(val)}
                  className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                    tripType === val
                      ? 'bg-[#142D27] text-[#F6F3EB] dark:bg-[#C7754E]'
                      : 'text-[#48504B] dark:text-[#D9D2C5]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-full bg-[#EFEAE0] dark:bg-[#142D27] p-1 border border-[#CBB89E]/45">
              {[
                ['serpapi', 'Live Search (SerpApi)'],
                ['duffel', 'Demo Mode (Duffel Test)'],
              ].map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => {
                    setProviderMode(val);
                    setFlightData(null);
                    setError('');
                  }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                    providerMode === val
                      ? val === 'duffel'
                        ? 'bg-[#C7754E] text-white'
                        : 'bg-[#142D27] text-[#F6F3EB]'
                      : 'text-[#48504B] dark:text-[#D9D2C5]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {flightData?.usage?.session_remaining != null && !isDemoMode && (
              <span className="text-[11px] px-2.5 py-1 rounded-full bg-[#EFEAE0] dark:bg-[#142D27] border border-[#CBB89E]/50">
                SerpApi free-tier budget left: {flightData.usage.session_remaining}/
                {flightData.usage.monthly_limit}
              </span>
            )}
            <DataStateBadge
              state={
                isDemoMode
                  ? 'estimated'
                  : flightData?.status === 'live'
                  ? flightData.cached
                    ? 'cached'
                    : 'live'
                  : 'live'
              }
              label={
                isDemoMode
                  ? 'Duffel Demo Sandbox · Test Data'
                  : flightData?.cached
                  ? 'SerpApi · Cached'
                  : 'SerpApi Google Flights'
              }
            />
          </div>
        </div>

        {/* Origin / Swap / Destination */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr] gap-3 items-end">
          <AirportAutocomplete
            id="flight-origin"
            label="From (City, Airport, or IATA)"
            value={originAirport}
            onSelect={setOriginAirport}
            onClear={() => setOriginAirport({ iata: '', city: '', name: '' })}
          />
          <button
            type="button"
            onClick={swapAirports}
            aria-label="Swap origin and destination"
            title="Swap origin and destination"
            className="mx-auto lg:mb-1 p-3 rounded-full border border-[#CBB89E]/70 dark:border-[#CBB89E]/25 bg-[#EFEAE0] dark:bg-[#142D27] text-[#142D27] dark:text-[#F6F3EB] hover:bg-[#C7754E] hover:text-white transition-colors"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>
          <AirportAutocomplete
            id="flight-destination"
            label="To (City, Airport, or IATA)"
            value={destAirport}
            onSelect={setDestAirport}
            onClear={() => setDestAirport({ iata: '', city: '', name: '' })}
          />
        </div>

        {/* Dates, Passengers, Cabin Class */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <label className="text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] space-y-1">
            <span className="flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-[#C7754E]" /> Departure
            </span>
            <input
              type="date"
              min={todayIso()}
              value={departureDate}
              onChange={(e) => setDepartureDate(e.target.value)}
              className="w-full rounded-xl border border-[#CBB89E]/70 dark:border-[#CBB89E]/25 bg-white dark:bg-[#1D2421] px-3 py-3 text-sm text-[#171A18] dark:text-[#F6F3EB]"
            />
          </label>

          <label className="text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] space-y-1">
            <span className="flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-[#C7754E]" /> Return
            </span>
            <input
              type="date"
              min={departureDate || todayIso()}
              disabled={tripType === 'one_way'}
              value={tripType === 'round_trip' ? returnDate : ''}
              onChange={(e) => setReturnDate(e.target.value)}
              className="w-full rounded-xl border border-[#CBB89E]/70 dark:border-[#CBB89E]/25 bg-white dark:bg-[#1D2421] px-3 py-3 text-sm text-[#171A18] dark:text-[#F6F3EB] disabled:opacity-45"
            />
          </label>

          <label className="text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] space-y-1">
            <span className="flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-[#C7754E]" /> Adults (12+ yrs)
            </span>
            <select
              value={adults}
              onChange={(e) => setAdults(Number(e.target.value))}
              className="w-full rounded-xl border border-[#CBB89E]/70 dark:border-[#CBB89E]/25 bg-white dark:bg-[#1D2421] px-3 py-3 text-sm text-[#171A18] dark:text-[#F6F3EB]"
            >
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? 'Adult' : 'Adults'}
                </option>
              ))}
            </select>
          </label>

          <label className="text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] space-y-1">
            <span>Children (2–11 yrs)</span>
            <select
              value={children}
              onChange={(e) => setChildren(Number(e.target.value))}
              className="w-full rounded-xl border border-[#CBB89E]/70 dark:border-[#CBB89E]/25 bg-white dark:bg-[#1D2421] px-3 py-3 text-sm text-[#171A18] dark:text-[#F6F3EB]"
            >
              {[0, 1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? 'Child' : 'Children'}
                </option>
              ))}
            </select>
          </label>

          <label className="text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] space-y-1">
            <span>Cabin Class</span>
            <select
              value={cabinClass}
              onChange={(e) => setCabinClass(e.target.value)}
              className="w-full rounded-xl border border-[#CBB89E]/70 dark:border-[#CBB89E]/25 bg-white dark:bg-[#1D2421] px-3 py-3 text-sm text-[#171A18] dark:text-[#F6F3EB]"
            >
              <option value="economy">Economy</option>
              <option value="premium_economy">Premium Economy</option>
              <option value="business">Business</option>
              <option value="first">First Class</option>
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="submit"
            disabled={loading || Boolean(dateValidationError) || !user}
            className="inline-flex items-center gap-2 rounded-xl bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] px-6 py-3 text-sm font-semibold transition-colors disabled:opacity-50"
          >
            <Plane className="w-4 h-4" />
            {loading
              ? 'Searching flights…'
              : providerMode === 'duffel'
              ? 'Search Demo Sandbox'
              : 'Search Live Flights'}
          </button>

          {!user ? (
            <Link to="/login" className="text-sm font-semibold text-[#C7754E] underline">
              Sign in to search live flights (free quota protected)
            </Link>
          ) : dateValidationError ? (
            <p className="text-xs text-[#C7754E] font-medium">{dateValidationError}</p>
          ) : (
            <p className="text-xs text-[#6C746F] dark:text-[#CBB89E]">
              Identical searches are cached to conserve free quota; airport typing calls only local data.
            </p>
          )}
        </div>
      </form>

      {/* Round-Trip Outbound Selected Banner */}
      {selectedOutbound && (
        <div className="editorial-panel rounded-2xl p-4 border border-[#C7754E]/50 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div>
            <span className="uppercase tracking-wider font-semibold text-[#C7754E] block">
              Selected Outbound Flight · Now Choose Return Flight ({destAirport.iata} → {originAirport.iata})
            </span>
            <p className="font-semibold text-sm mt-0.5">
              {selectedOutbound.airline} ({selectedOutbound.flight_numbers?.join(', ')}) · ₹
              {Number(selectedOutbound.amount_inr || 0).toLocaleString('en-IN')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => runFlightSearch()}
            className="rounded-xl border border-[#CBB89E]/70 px-3.5 py-2 font-semibold hover:border-[#C7754E]"
          >
            Change Outbound Flight
          </button>
        </div>
      )}

      {/* Error State with Retry */}
      {error && (
        <div
          role="alert"
          className="editorial-panel rounded-2xl p-5 border border-[#C7754E]/50 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 text-sm text-[#171A18] dark:text-[#F6F3EB]">
            <AlertTriangle className="w-5 h-5 text-[#C7754E] shrink-0" />
            <span>{error}</span>
          </div>
          {user && !dateValidationError && (
            <button
              type="button"
              onClick={() => searchFlights()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#142D27] text-white px-4 py-2 text-xs font-semibold hover:bg-[#C7754E]"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Retry Search
            </button>
          )}
        </div>
      )}

      {/* Skeleton Loading State */}
      {loading && (
        <div className="space-y-4">
          {[1, 2, 3].map((k) => (
            <div key={k} className="editorial-panel rounded-2xl p-6 animate-pulse space-y-3">
              <div className="flex justify-between">
                <div className="h-5 w-40 rounded bg-[#CBB89E]/35" />
                <div className="h-6 w-28 rounded bg-[#CBB89E]/35" />
              </div>
              <div className="h-12 w-full rounded-xl bg-[#CBB89E]/25" />
            </div>
          ))}
        </div>
      )}

      {/* Results + Filters */}
      {!loading && flightData && (
        <div className="grid grid-cols-1 lg:grid-cols-[290px_1fr] gap-6 items-start">
          {/* Sidebar Filters */}
          <aside className="editorial-panel rounded-3xl p-5 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-2xl font-semibold flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[#C7754E]" /> Filters
              </h2>
              <button
                type="button"
                onClick={resetAllFilters}
                className="text-xs font-semibold text-[#C7754E] hover:underline"
              >
                Reset
              </button>
            </div>

            {/* Airline Search */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] block">
                Search Airline
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#C7754E] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={airlineQuery}
                  onChange={(e) => setAirlineQuery(e.target.value)}
                  placeholder="e.g. IndiGo, Air India, Akasa..."
                  className="w-full rounded-xl border border-[#CBB89E]/60 bg-white dark:bg-[#1D2421] pl-8 pr-3 py-2 text-xs"
                />
              </div>
            </div>

            {/* Stops */}
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E]">
                Stops
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  ['any', 'Any'],
                  ['nonstop', 'Non-stop'],
                  ['one', '1 Stop'],
                  ['two_plus', '2+ Stops'],
                ].map(([val, lbl]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setStopsFilter(val)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                      stopsFilter === val
                        ? 'bg-[#142D27] text-white border-[#142D27]'
                        : 'border-[#CBB89E]/50 hover:border-[#C7754E]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            {/* Price Range */}
            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E]">
                  Max Fare (INR)
                </span>
                <span className="font-semibold text-[#142D27] dark:text-[#F6F3EB]">
                  {maxPriceInr ? `₹${Number(maxPriceInr).toLocaleString('en-IN')}` : 'Any'}
                </span>
              </div>
              <input
                type="range"
                min={2000}
                max={Math.max(15000, maxObservedInr)}
                step={500}
                value={maxPriceInr || Math.max(15000, maxObservedInr)}
                onChange={(e) => setMaxPriceInr(e.target.value)}
                className="w-full accent-[#C7754E]"
              />
            </div>

            {/* Departure Time */}
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E]">
                Departure Time
              </p>
              <select
                value={departureWindow}
                onChange={(e) => setDepartureWindow(e.target.value)}
                className="w-full rounded-xl border border-[#CBB89E]/60 bg-white dark:bg-[#1D2421] px-3 py-2 text-xs font-medium"
              >
                <option value="any">Any departure</option>
                <option value="morning">Morning (05:00 – 12:00)</option>
                <option value="afternoon">Afternoon (12:00 – 17:00)</option>
                <option value="evening">Evening (17:00 – 21:00)</option>
                <option value="night">Night (21:00 – 05:00)</option>
              </select>
            </div>

            {/* Arrival Time */}
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E]">
                Arrival Time
              </p>
              <select
                value={arrivalWindow}
                onChange={(e) => setArrivalWindow(e.target.value)}
                className="w-full rounded-xl border border-[#CBB89E]/60 bg-white dark:bg-[#1D2421] px-3 py-2 text-xs font-medium"
              >
                <option value="any">Any arrival</option>
                <option value="morning">Morning (05:00 – 12:00)</option>
                <option value="afternoon">Afternoon (12:00 – 17:00)</option>
                <option value="evening">Evening (17:00 – 21:00)</option>
                <option value="night">Night (21:00 – 05:00)</option>
              </select>
            </div>

            {/* Travel Class Filter */}
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E]">
                Travel Class
              </p>
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="w-full rounded-xl border border-[#CBB89E]/60 bg-white dark:bg-[#1D2421] px-3 py-2 text-xs font-medium"
              >
                <option value="all">All Classes</option>
                <option value="economy">Economy</option>
                <option value="premium_economy">Premium Economy</option>
                <option value="business">Business</option>
                <option value="first">First Class</option>
              </select>
            </div>

            {/* Dynamic Airlines */}
            {airlineOptions.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E]">
                  Airlines Returned ({airlineOptions.length})
                </p>
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                  {airlineOptions.map((airline) => {
                    const checked = selectedAirlines.includes(airline);
                    return (
                      <label key={airline} className="flex items-center gap-2 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleAirline(airline)}
                          className="accent-[#C7754E] rounded"
                        />
                        <span>{airline}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </aside>

          {/* Offers List */}
          <div className="space-y-4">
            <div className="editorial-panel rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <DataStateBadge
                    state={flightData.status === 'test' ? 'estimated' : flightData.cached ? 'cached' : 'live'}
                    label={
                      flightData.status === 'test'
                        ? 'TEST DEMO · Not live fares'
                        : flightData.source || 'SerpApi Google Flights'
                    }
                  />
                  <span className="text-xs font-semibold">
                    {filteredOffers.length} of {offers.length} flights
                  </span>
                  {flightData.price_insights?.lowest_price && (
                    <span className="text-xs text-[#C7754E] font-semibold">
                      Lowest observed: ₹{Number(flightData.price_insights.lowest_price).toLocaleString('en-IN')}
                      {flightData.price_insights.price_level ? ` (${flightData.price_insights.price_level})` : ''}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#6C746F] dark:text-[#CBB89E]">
                  Source: {flightData.source} · Retrieved{' '}
                  {flightData.fetched_at ? new Date(flightData.fetched_at).toLocaleString() : 'just now'}
                </p>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold">
                <span>Sort:</span>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="rounded-xl border border-[#CBB89E]/60 bg-white dark:bg-[#1D2421] px-3 py-2 text-xs font-semibold"
                >
                  <option value="cheapest">Cheapest Price</option>
                  <option value="fastest">Fastest Journey</option>
                  <option value="earliest">Earliest Departure</option>
                  <option value="latest">Latest Departure</option>
                </select>
              </label>
            </div>

            {filteredOffers.length === 0 ? (
              <div className="editorial-panel rounded-3xl p-8 text-center space-y-2">
                <Sparkles className="w-6 h-6 text-[#C7754E] mx-auto" />
                <p className="font-editorial text-2xl font-semibold">
                  No flights match your current filters
                </p>
                <p className="text-xs text-[#6C746F] dark:text-[#CBB89E]">
                  Clear airline, stops, arrival/departure window, or max-price filters, or try another date.
                </p>
              </div>
            ) : (
              filteredOffers.map((o) => {
                const inr = o.amount_inr;
                const bookingData = bookingOptionsById[o.id];
                const isBookingOpen = openBookingId === o.id;
                const isBookingBusy = bookingBusyId === o.id;

                return (
                  <article key={o.id} className="editorial-card rounded-3xl p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      {/* Airline + Logo + Flight Numbers */}
                      <div className="flex items-center gap-3">
                        {o.airline_logo ? (
                          <img
                            src={o.airline_logo}
                            alt={o.airline}
                            className="w-10 h-10 rounded-xl object-contain bg-white p-1 border border-[#CBB89E]/40"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-xl bg-[#142D27] text-[#F6F3EB] flex items-center justify-center font-mono text-xs font-bold">
                            {o.airline_iata || 'AIR'}
                          </div>
                        )}
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-editorial text-xl font-semibold text-[#142D27] dark:text-[#F6F3EB]">
                              {o.airline}
                            </h3>
                            {o.is_best_flight && (
                              <span className="px-2 py-0.5 rounded-full bg-[#142D27] text-[#F6F3EB] text-[10px] font-semibold">
                                Best Flight
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#6C746F] dark:text-[#CBB89E]">
                            {o.flight_numbers?.length ? o.flight_numbers.join(' · ') : 'Carrier flight'} ·{' '}
                            <span className="capitalize">{(o.cabin_class || 'economy').replace('_', ' ')}</span>
                          </p>
                        </div>
                      </div>

                      {/* Price */}
                      <div className="text-right">
                        <p className="font-editorial text-3xl font-semibold text-[#142D27] dark:text-[#F6F3EB]">
                          {inr != null
                            ? `₹${Number(inr).toLocaleString('en-IN')}`
                            : o.amount
                            ? `${o.currency} ${o.amount}`
                            : 'Fare unavailable'}
                        </p>
                        <p className="text-[11px] text-[#6C746F] dark:text-[#CBB89E]">
                          {o.fx_source || `${o.currency}`}
                        </p>
                      </div>
                    </div>

                    {/* Legs */}
                    <div className="space-y-3 border-t border-b border-[#CBB89E]/35 dark:border-[#CBB89E]/15 py-3">
                      {(o.legs || []).map((leg, lIdx) => (
                        <div key={lIdx} className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                          <div>
                            <p className="text-lg font-bold font-mono text-[#142D27] dark:text-[#F6F3EB]">
                              {formatIsoTime(leg.departing_at)}{' '}
                              <span className="text-xs font-normal text-[#C7754E]">{leg.origin}</span>
                            </p>
                            <p className="text-[11px] text-[#6C746F] dark:text-[#CBB89E]">
                              {formatIsoDateShort(leg.departing_at)}
                              {leg.origin_name ? ` · ${leg.origin_name}` : ''}
                            </p>
                          </div>

                          <div className="text-center px-2">
                            <p className="text-[11px] font-semibold text-[#48504B] dark:text-[#D9D2C5] flex items-center justify-center gap-1">
                              <Clock className="w-3 h-3 text-[#C7754E]" />
                              {formatDurationMinutes(leg.duration_minutes)}
                            </p>
                            <div className="h-[1px] w-24 bg-[#CBB89E]/70 my-1 mx-auto" />
                            <p className="text-[11px] text-[#6C746F] dark:text-[#CBB89E]">
                              {leg.stops === 0
                                ? 'Non-stop'
                                : `${leg.stops} ${leg.stops === 1 ? 'Stop' : 'Stops'}${
                                    leg.layovers?.length
                                      ? ' · via ' +
                                        leg.layovers
                                          .map(
                                            (ly) =>
                                              `${ly.airport}${
                                                ly.wait_minutes != null
                                                  ? ` (${formatDurationMinutes(ly.wait_minutes)})`
                                                  : ''
                                              }`
                                          )
                                          .join(', ')
                                      : ''
                                  }`}
                            </p>
                          </div>

                          <div className="text-right">
                            <p className="text-lg font-bold font-mono text-[#142D27] dark:text-[#F6F3EB]">
                              <span className="text-xs font-normal text-[#C7754E]">{leg.destination}</span>{' '}
                              {formatIsoTime(leg.arriving_at)}
                            </p>
                            <p className="text-[11px] text-[#6C746F] dark:text-[#CBB89E]">
                              {formatIsoDateShort(leg.arriving_at)}
                              {leg.destination_name ? ` · ${leg.destination_name}` : ''}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Footer: Baggage + Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-3 text-xs text-[#48504B] dark:text-[#D9D2C5]">
                        <span className="inline-flex items-center gap-1.5">
                          <Luggage className="w-3.5 h-3.5 text-[#C7754E]" />
                          {o.baggage || 'Verify baggage rules with airline'}
                        </span>
                        <span className="text-[11px] opacity-75">
                          {flightData.status === 'test' ? 'Sandbox Demo Offer' : 'Live Provider Offer'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {/* Round-trip return flight selection */}
                        {o.departure_token && (
                          <button
                            type="button"
                            onClick={() =>
                              runFlightSearch({
                                departureToken: o.departure_token,
                                outboundSummary: o,
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#C7754E] hover:bg-[#142D27] text-white px-4 py-2 text-xs font-semibold transition-colors"
                          >
                            Select Return Flight →
                          </button>
                        )}

                        {/* SerpApi Booking Options via booking_token */}
                        {o.booking_token && (
                          <button
                            type="button"
                            onClick={() => fetchBookingOptions(o)}
                            disabled={isBookingBusy}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[#142D27]/60 dark:border-[#CBB89E]/50 px-3.5 py-2 text-xs font-semibold hover:border-[#C7754E] transition-colors"
                          >
                            <Ticket className="w-3.5 h-3.5 text-[#C7754E]" />
                            {isBookingBusy
                              ? 'Loading options…'
                              : isBookingOpen
                              ? 'Hide Booking Options'
                              : 'Booking Options'}
                          </button>
                        )}

                        <a
                          href={o.booking_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] px-4 py-2 text-xs font-semibold transition-colors"
                        >
                          {o.is_official_airline ? `Visit ${o.booking_label}` : `Search via ${o.booking_label}`}
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>

                    {o.fare_disclaimer && (
                      <p className="text-[10px] text-[#6C746F] dark:text-[#9E998E] text-right">
                        {o.fare_disclaimer}
                      </p>
                    )}

                    {/* Expandable SerpApi Booking Options */}
                    {isBookingOpen && (
                      <div className="rounded-2xl border border-[#CBB89E]/50 bg-[#EFEAE0]/50 dark:bg-[#142D27]/50 p-4 space-y-2.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-[#C7754E]">
                            Live Booking Partners (Google Flights Booking Token)
                          </span>
                          <button
                            type="button"
                            onClick={() => setOpenBookingId('')}
                            className="inline-flex items-center gap-1 opacity-75 hover:opacity-100"
                          >
                            Close <ChevronUp className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {isBookingBusy && <p className="opacity-75">Retrieving booking options…</p>}
                        {!isBookingBusy && bookingData?.status === 'unavailable' && (
                          <p className="text-[#C7754E]">{bookingData.error}</p>
                        )}
                        {!isBookingBusy && bookingData?.booking_options?.length === 0 && (
                          <p className="opacity-80">
                            Direct partner links unavailable for this token; use the official airline button above.
                          </p>
                        )}
                        {!isBookingBusy && bookingData?.booking_options?.length > 0 && (
                          <div className="grid sm:grid-cols-2 gap-2.5">
                            {bookingData.booking_options.map((opt, bIdx) => (
                              <div
                                key={bIdx}
                                className="rounded-xl border border-[#CBB89E]/45 bg-white/80 dark:bg-[#171A18]/75 p-3 flex items-center justify-between gap-3"
                              >
                                <div>
                                  <p className="font-semibold">
                                    {opt.book_with}
                                    {opt.is_airline && (
                                      <span className="ml-1.5 text-[10px] text-[#C7754E]">
                                        · Airline
                                      </span>
                                    )}
                                  </p>
                                  {opt.option_title && (
                                    <p className="text-[11px] opacity-75">{opt.option_title}</p>
                                  )}
                                  {opt.price_inr != null && (
                                    <p className="font-bold text-[#C7754E] mt-0.5">
                                      ₹{Number(opt.price_inr).toLocaleString('en-IN')}
                                    </p>
                                  )}
                                </div>
                                {opt.booking_url ? (
                                  <a
                                    href={opt.booking_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 rounded-lg bg-[#142D27] hover:bg-[#C7754E] text-white px-3 py-1.5 text-[11px] font-semibold shrink-0"
                                  >
                                    Continue <ExternalLink className="w-3 h-3" />
                                  </a>
                                ) : (
                                  <a
                                    href={bookingData.google_flights_url || o.booking_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 rounded-lg border border-[#CBB89E] px-3 py-1.5 text-[11px] font-semibold shrink-0"
                                  >
                                    View on Google Flights <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </div>
      )}
    </PageTransition>
  );
}
