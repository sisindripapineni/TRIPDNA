import React, { useState, useMemo, useEffect } from 'react';
import {
  Hotel,
  Calendar,
  Users,
  Star,
  MapPin,
  ExternalLink,
  SlidersHorizontal,
  AlertTriangle,
  Sparkles,
  Check,
} from 'lucide-react';
import API from '../services/api';
import DataStateBadge from './DataStateBadge';
import { filterAndSortHotels } from '../utils/transportUtils';
import { trackHotelSearch, tracePerformance } from '../services/firebase';

const plusDaysIso = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};

export default function HotelSearchPanel({
  destination = '',
  defaultCheckIn = '',
  defaultCheckOut = '',
  defaultAdults = 2,
  defaultChildren = 0,
  onSelectHotelQuote = null,
}) {
  const [query, setQuery] = useState(destination);
  const [checkIn, setCheckIn] = useState(defaultCheckIn || plusDaysIso(7));
  const [checkOut, setCheckOut] = useState(defaultCheckOut || plusDaysIso(10));
  const [adults, setAdults] = useState(defaultAdults || 2);
  const [children, setChildren] = useState(defaultChildren || 0);

  const [hotelData, setHotelData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [pinnedHotelId, setPinnedHotelId] = useState('');

  // Client-side filters over retrieved results (conserves SerpApi quota)
  const [maxNightlyInr, setMaxNightlyInr] = useState('');
  const [minRating, setMinRating] = useState('0');
  const [accType, setAccType] = useState('all');
  const [selectedAmenities, setSelectedAmenities] = useState([]);
  const [sortBy, setSortBy] = useState('recommended');

  useEffect(() => {
    if (destination) setQuery(destination);
  }, [destination]);

  useEffect(() => {
    if (defaultCheckIn) setCheckIn(defaultCheckIn);
    if (defaultCheckOut) setCheckOut(defaultCheckOut);
  }, [defaultCheckIn, defaultCheckOut]);

  const searchHotels = async (e) => {
    if (e) e.preventDefault();
    const cleanQ = (query || '').trim();
    if (cleanQ.length < 2) {
      setError('Enter a destination or city name to search hotels.');
      return;
    }
    if (!checkIn || !checkOut || checkOut <= checkIn) {
      setError('Check-out date must be after check-in date.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await tracePerformance('hotel_search', () =>
        API.post('/live/hotels', {
          q: cleanQ,
          check_in_date: checkIn,
          check_out_date: checkOut,
          adults: Number(adults),
          children: Number(children),
        })
      );
      const nights = Math.max(
        1,
        Math.round((new Date(checkOut).getTime() - new Date(checkIn).getTime()) / 86400000) || 1
      );
      trackHotelSearch({ destination: cleanQ, nights });
      setHotelData(res.data);
      setSelectedAmenities([]);
      setAccType('all');
      setMaxNightlyInr('');
    } catch (err) {
      setError(err?.response?.data?.error || 'Could not retrieve live hotel listings right now.');
    } finally {
      setLoading(false);
    }
  };

  const hotels = hotelData?.hotels || [];

  const typeOptions = useMemo(() => {
    const set = new Set();
    hotels.forEach((h) => {
      if (h.accommodation_type) set.add(h.accommodation_type);
    });
    return Array.from(set);
  }, [hotels]);

  const amenityOptions = useMemo(() => {
    const counts = new Map();
    hotels.forEach((h) => {
      (h.amenities || []).forEach((am) => {
        counts.set(am, (counts.get(am) || 0) + 1);
      });
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name]) => name);
  }, [hotels]);

  const maxObservedNightly = useMemo(() => {
    const nums = hotels.map((h) => Number(h.nightly_inr)).filter(Number.isFinite);
    return nums.length ? Math.ceil(Math.max(...nums) / 500) * 500 : 30000;
  }, [hotels]);

  const filteredHotels = useMemo(
    () =>
      filterAndSortHotels(hotels, {
        maxNightlyInr: maxNightlyInr ? Number(maxNightlyInr) : null,
        minRating: Number(minRating || 0),
        accommodationType: accType,
        amenities: selectedAmenities,
        sortBy,
      }),
    [hotels, maxNightlyInr, minRating, accType, selectedAmenities, sortBy]
  );

  const toggleAmenity = (am) => {
    setSelectedAmenities((prev) =>
      prev.includes(am) ? prev.filter((x) => x !== am) : [...prev, am]
    );
  };

  return (
    <section className="editorial-panel rounded-3xl p-5 sm:p-7 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-widest text-[#C7754E] flex items-center gap-1.5">
            <Hotel className="w-3.5 h-3.5" /> Live Accommodation Search · SerpApi Google Hotels
          </span>
          <h2 className="font-editorial text-2xl sm:text-3xl font-semibold mt-0.5">
            Compare verified stays &amp; nightly INR rates
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {hotelData?.usage?.session_remaining != null && (
            <span className="text-[11px] px-2.5 py-1 rounded-full bg-[#EFEAE0] dark:bg-[#142D27] border border-[#CBB89E]/50">
              SerpApi free quota left: {hotelData.usage.session_remaining}/{hotelData.usage.monthly_limit}
            </span>
          )}
          <DataStateBadge
            state={hotelData?.cached ? 'cached' : 'live'}
            label={hotelData?.cached ? 'SerpApi Hotels · Cached' : 'SerpApi Google Hotels'}
          />
        </div>
      </div>

      <form onSubmit={searchHotels} className="grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
        <label className="md:col-span-2 text-xs space-y-1">
          <span className="font-semibold uppercase tracking-wider text-[10px] text-[#6C746F] dark:text-[#CBB89E]">
            Destination
          </span>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g. Munnar, Jaipur, South Goa"
            className="w-full rounded-xl border border-[#CBB89E]/60 bg-white dark:bg-[#1D2421] px-3 py-2.5 text-sm"
          />
        </label>

        <label className="text-xs space-y-1">
          <span className="font-semibold uppercase tracking-wider text-[10px] text-[#6C746F] dark:text-[#CBB89E] flex items-center gap-1">
            <Calendar className="w-3 h-3 text-[#C7754E]" /> Check-in
          </span>
          <input
            type="date"
            min={plusDaysIso(0)}
            value={checkIn}
            onChange={(e) => setCheckIn(e.target.value)}
            className="w-full rounded-xl border border-[#CBB89E]/60 bg-white dark:bg-[#1D2421] px-3 py-2.5 text-sm"
          />
        </label>

        <label className="text-xs space-y-1">
          <span className="font-semibold uppercase tracking-wider text-[10px] text-[#6C746F] dark:text-[#CBB89E] flex items-center gap-1">
            <Calendar className="w-3 h-3 text-[#C7754E]" /> Check-out
          </span>
          <input
            type="date"
            min={checkIn || plusDaysIso(1)}
            value={checkOut}
            onChange={(e) => setCheckOut(e.target.value)}
            className="w-full rounded-xl border border-[#CBB89E]/60 bg-white dark:bg-[#1D2421] px-3 py-2.5 text-sm"
          />
        </label>

        <label className="text-xs space-y-1">
          <span className="font-semibold uppercase tracking-wider text-[10px] text-[#6C746F] dark:text-[#CBB89E] flex items-center gap-1">
            <Users className="w-3 h-3 text-[#C7754E]" /> Guests
          </span>
          <div className="flex gap-1.5">
            <select
              aria-label="Adults"
              value={adults}
              onChange={(e) => setAdults(Number(e.target.value))}
              className="w-1/2 rounded-xl border border-[#CBB89E]/60 bg-white dark:bg-[#1D2421] px-2 py-2.5 text-xs font-semibold"
            >
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>{n}A</option>
              ))}
            </select>
            <select
              aria-label="Children"
              value={children}
              onChange={(e) => setChildren(Number(e.target.value))}
              className="w-1/2 rounded-xl border border-[#CBB89E]/60 bg-white dark:bg-[#1D2421] px-2 py-2.5 text-xs font-semibold"
            >
              {[0, 1, 2, 3, 4].map((n) => (
                <option key={n} value={n}>{n}C</option>
              ))}
            </select>
          </div>
        </label>

        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] px-4 py-2.5 text-sm font-semibold transition-colors disabled:opacity-50"
        >
          <Hotel className="w-4 h-4" />
          {loading ? 'Searching…' : 'Search Stays'}
        </button>
      </form>

      {error && (
        <div role="alert" className="rounded-2xl border border-[#C7754E]/45 bg-[#C7754E]/10 px-4 py-3 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-[#C7754E] shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {hotels.length > 0 && (
        <div className="space-y-4 pt-2 border-t border-[#CBB89E]/35">
          {/* Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold flex items-center gap-1 text-[#C7754E]">
                <SlidersHorizontal className="w-3.5 h-3.5" /> Filter stays:
              </span>
              <select
                value={accType}
                onChange={(e) => setAccType(e.target.value)}
                aria-label="Accommodation type"
                className="rounded-xl border border-[#CBB89E]/60 bg-white dark:bg-[#1D2421] px-2.5 py-1.5 font-medium"
              >
                <option value="all">All Property Types</option>
                {typeOptions.map((tp) => (
                  <option key={tp} value={tp}>{tp}</option>
                ))}
              </select>
              <select
                value={minRating}
                onChange={(e) => setMinRating(e.target.value)}
                aria-label="Minimum guest rating"
                className="rounded-xl border border-[#CBB89E]/60 bg-white dark:bg-[#1D2421] px-2.5 py-1.5 font-medium"
              >
                <option value="0">Any Rating</option>
                <option value="3.5">3.5★ &amp; up</option>
                <option value="4.0">4.0★ &amp; up</option>
                <option value="4.5">4.5★ &amp; up</option>
              </select>
              <label className="flex items-center gap-2">
                <span>
                  Max/night: {maxNightlyInr ? `₹${Number(maxNightlyInr).toLocaleString('en-IN')}` : 'Any'}
                </span>
                <input
                  type="range"
                  min={1000}
                  max={Math.max(5000, maxObservedNightly)}
                  step={500}
                  value={maxNightlyInr || Math.max(5000, maxObservedNightly)}
                  onChange={(e) => setMaxNightlyInr(e.target.value)}
                  className="w-24 accent-[#C7754E]"
                />
              </label>
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Sort stays"
              className="rounded-xl border border-[#CBB89E]/60 bg-white dark:bg-[#1D2421] px-2.5 py-1.5 font-semibold"
            >
              <option value="recommended">Recommended</option>
              <option value="cheapest">Cheapest Nightly Rate</option>
              <option value="highest_rated">Highest Rated</option>
              <option value="most_reviewed">Most Reviewed</option>
            </select>
          </div>

          {amenityOptions.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {amenityOptions.map((am) => {
                const active = selectedAmenities.includes(am);
                return (
                  <button
                    key={am}
                    type="button"
                    onClick={() => toggleAmenity(am)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
                      active
                        ? 'bg-[#142D27] text-white border-[#142D27]'
                        : 'border-[#CBB89E]/60 hover:border-[#C7754E]'
                    }`}
                  >
                    {am}
                  </button>
                );
              })}
            </div>
          )}

          {/* Hotel Cards */}
          {filteredHotels.length === 0 ? (
            <div className="text-center py-6 text-xs opacity-75">
              No properties match your active hotel filters.
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredHotels.map((h) => {
                const isPinned = pinnedHotelId === h.id;
                return (
                  <article key={h.id} className="editorial-card rounded-2xl overflow-hidden flex flex-col">
                    <div className="h-44 bg-[#EFEAE0] dark:bg-[#142D27] relative overflow-hidden">
                      {h.photo ? (
                        <img
                          src={h.photo}
                          alt={h.name}
                          className="w-full h-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-xs opacity-60">
                          Photo unavailable
                        </div>
                      )}
                      <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-[#171A18]/80 text-[#F6F3EB] text-[10px] font-semibold">
                        {h.accommodation_type}
                      </span>
                      {h.rating != null && (
                        <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-[#171A18]/80 text-[#F6F3EB] text-[11px] font-semibold inline-flex items-center gap-1">
                          <Star className="w-3 h-3 text-[#C7754E] fill-[#C7754E]" />
                          {h.rating} {h.reviews ? `(${h.reviews})` : ''}
                        </span>
                      )}
                    </div>

                    <div className="p-4 flex-1 flex flex-col justify-between space-y-3 text-xs">
                      <div className="space-y-1.5">
                        <h3 className="font-editorial text-xl font-semibold leading-snug">{h.name}</h3>
                        <p className="text-[11px] opacity-80 flex items-start gap-1">
                          <MapPin className="w-3 h-3 text-[#C7754E] shrink-0 mt-0.5" />
                          <span>{h.location}</span>
                        </p>
                        <p className="text-[11px] opacity-70">
                          {h.check_in_date} → {h.check_out_date} ({h.nights} {h.nights === 1 ? 'night' : 'nights'})
                        </p>
                        {Array.isArray(h.amenities) && h.amenities.length > 0 && (
                          <p className="text-[11px] opacity-80 line-clamp-2">
                            {h.amenities.slice(0, 4).join(' · ')}
                          </p>
                        )}
                      </div>

                      <div className="pt-2 border-t border-[#CBB89E]/35 space-y-2.5">
                        <div className="flex items-baseline justify-between">
                          <div>
                            <span className="font-editorial text-2xl font-semibold text-[#142D27] dark:text-[#F6F3EB]">
                              {h.nightly_inr != null
                                ? `₹${Number(h.nightly_inr).toLocaleString('en-IN')}`
                                : h.nightly_display || 'Rate N/A'}
                            </span>
                            <span className="text-[11px] opacity-75"> / night</span>
                          </div>
                          {h.total_inr != null && (
                            <span className="text-[11px] font-semibold text-[#C7754E]">
                              ₹{Number(h.total_inr).toLocaleString('en-IN')} total
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {onSelectHotelQuote && h.total_inr != null && (
                            <button
                              type="button"
                              onClick={() => {
                                setPinnedHotelId(h.id);
                                onSelectHotelQuote(h);
                              }}
                              className={`flex-1 inline-flex items-center justify-center gap-1 rounded-xl px-3 py-2 text-[11px] font-semibold border transition-colors ${
                                isPinned
                                  ? 'bg-[#142D27] text-white border-[#142D27]'
                                  : 'border-[#CBB89E] hover:border-[#C7754E]'
                              }`}
                            >
                              {isPinned ? <Check className="w-3 h-3" /> : <Sparkles className="w-3 h-3 text-[#C7754E]" />}
                              {isPinned ? 'Pinned to AI Plan' : 'Use in AI Budget'}
                            </button>
                          )}
                          {h.booking_url && (
                            <a
                              href={h.booking_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#142D27] hover:bg-[#C7754E] text-white px-3 py-2 text-[11px] font-semibold transition-colors"
                            >
                              Book <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
