import React, { useState, useMemo, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Train,
  ArrowLeftRight,
  Calendar,
  ExternalLink,
  Clock,
  AlertCircle,
  RotateCcw,
  IndianRupee,
  ListChecks,
  Radio,
  Utensils,
  Route,
  ChevronUp,
} from 'lucide-react';
import API from '../services/api';
import PlannerHero from '../components/PlannerHero';
import PageTransition from '../components/PageTransition';
import DataStateBadge from '../components/DataStateBadge';
import StationAutocomplete from '../components/StationAutocomplete';
import { trackTrainSearch, tracePerformance } from '../services/firebase';
import {
  TRAIN_CATEGORIES_PRESET,
  formatDurationMinutes,
  filterAndSortTrains,
  getTrainCategoryLabel,
  buildIrctcBookingUrl,
  buildNtesEnquiryUrl,
} from '../utils/transportUtils';

const todayIso = () => new Date().toISOString().slice(0, 10);
const plusDaysIso = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};

const ERROR_TITLES = {
  not_configured: 'Authorized Railway API Credentials Required',
  invalid_credentials: 'Railway API Key Invalid or Disabled',
  quota_exceeded: 'Free-Plan Monthly Request Quota Reached',
  rate_limited: 'Railway API Rate Limit Reached',
  plan_or_scope_restricted: 'Feature Restricted by Current Plan / Scope',
  upstream_unavailable: 'Indian Railways Upstream Feed Temporarily Unavailable',
  network_error: 'Network Error Reaching Railway API',
  validation_error: 'Invalid Railway Search Parameters',
};

export default function TrainsPage() {
  const location = useLocation();

  const [originStation, setOriginStation] = useState({
    code: location.state?.originCode || 'NDLS',
    name: location.state?.originName || 'New Delhi Railway Station',
    city: location.state?.originCity || 'New Delhi',
  });
  const [destStation, setDestStation] = useState({
    code: location.state?.destCode || 'MMCT',
    name: location.state?.destName || 'Mumbai Central',
    city: location.state?.destCity || 'Mumbai',
  });
  const [journeyDate, setJourneyDate] = useState(location.state?.journeyDate || plusDaysIso(5));
  const [quota, setQuota] = useState('GN');
  const [matchMode, setMatchMode] = useState('city');

  const [railData, setRailData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [faresLoading, setFaresLoading] = useState(false);
  const [faresMeta, setFaresMeta] = useState(null);
  const [error, setError] = useState('');

  // On-demand per-train inspection states (caches schedule/live/fare by train_number)
  const [schedulesByTrain, setSchedulesByTrain] = useState({});
  const [liveByTrain, setLiveByTrain] = useState({});
  const [detailBusy, setDetailBusy] = useState({});
  const [expandedPanel, setExpandedPanel] = useState({}); // { [trainNum]: 'schedule' | 'live' | null }

  const [categoryFilter, setCategoryFilter] = useState('All');
  const [classFilter, setClassFilter] = useState('All');
  const [sortBy, setSortBy] = useState('departure');

  useEffect(() => {
    if (location.state?.originCode) {
      setOriginStation({
        code: location.state.originCode,
        name: location.state.originName || location.state.originCode,
        city: location.state.originCity || location.state.originCode,
      });
    }
    if (location.state?.destCode) {
      setDestStation({
        code: location.state.destCode,
        name: location.state.destName || location.state.destCode,
        city: location.state.destCity || location.state.destCode,
      });
    }
  }, [location.state]);

  const swapStations = () => {
    setOriginStation(destStation);
    setDestStation(originStation);
  };

  const searchTrains = async (e) => {
    if (e) e.preventDefault();
    if (!originStation?.code || !destStation?.code) {
      setError('Select both origin and destination railway stations.');
      return;
    }
    if (originStation.code === destStation.code) {
      setError('Origin and destination railway stations must be different.');
      return;
    }
    if (!journeyDate || journeyDate < todayIso()) {
      setError('Select today or a future journey date.');
      return;
    }
    setLoading(true);
    setError('');
    setFaresMeta(null);
    setSchedulesByTrain({});
    setLiveByTrain({});
    setExpandedPanel({});
    try {
      const res = await tracePerformance('train_search', () =>
        API.post('/live/rail/trains', {
          origin: originStation.code,
          destination: destStation.code,
          journey_date: journeyDate,
          quota,
          match: matchMode,
        })
      );
      trackTrainSearch({
        origin: originStation.code,
        destination: destStation.code,
        quota,
        matchMode,
      });
      setRailData(res.data);
    } catch (err) {
      if (err?.response?.data) {
        setRailData(err.response.data);
      } else {
        setError('Unable to reach railway service right now. Use official IRCTC or NTES links below.');
      }
    } finally {
      setLoading(false);
    }
  };

  const loadRouteFares = async () => {
    if (!railData?.origin || !railData?.destination || faresLoading) return;
    setFaresLoading(true);
    setError('');
    try {
      const res = await API.get('/live/rail/fares/search', {
        params: {
          from: railData.origin,
          to: railData.destination,
          date: railData.journey_date || journeyDate,
          quota: railData.quota || quota,
        },
      });
      const fareMap = res.data?.fares_by_train || {};
      setRailData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          rate_limits: res.data?.rate_limits || prev.rate_limits,
          trains: (prev.trains || []).map((tr) => ({
            ...tr,
            fares_by_class: fareMap[tr.train_number]
              ? { ...(tr.fares_by_class || {}), ...fareMap[tr.train_number] }
              : tr.fares_by_class,
          })),
        };
      });
      setFaresMeta({
        count: Object.keys(fareMap).length,
        cached: res.data?.cached,
        quota: res.data?.quota || quota,
        fetched_at: res.data?.fetched_at,
      });
    } catch (err) {
      const msg =
        err?.response?.data?.error || 'Could not load route fare estimates from RailCore.';
      setError(msg);
    } finally {
      setFaresLoading(false);
    }
  };

  const loadTrainFareEstimate = async (train) => {
    const num = train.train_number;
    const key = `${num}:fare`;
    if (detailBusy[key]) return;
    setDetailBusy((p) => ({ ...p, [key]: true }));
    setError('');
    try {
      const res = await API.get('/live/rail/fares/estimate', {
        params: {
          train_number: num,
          from: train.origin_station || railData?.origin || originStation.code,
          to: train.dest_station || railData?.destination || destStation.code,
          quota: railData?.quota || quota,
        },
      });
      const clsMap = res.data?.fares_by_class || {};
      setRailData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          rate_limits: res.data?.rate_limits || prev.rate_limits,
          trains: (prev.trains || []).map((tr) =>
            tr.train_number === num
              ? { ...tr, fares_by_class: { ...(tr.fares_by_class || {}), ...clsMap } }
              : tr
          ),
        };
      });
    } catch (err) {
      setError(err?.response?.data?.error || `Fare estimate unavailable for train ${num}.`);
    } finally {
      setDetailBusy((p) => ({ ...p, [key]: false }));
    }
  };

  const toggleSchedule = async (trainNum) => {
    if (expandedPanel[trainNum] === 'schedule') {
      setExpandedPanel((p) => ({ ...p, [trainNum]: null }));
      return;
    }
    setExpandedPanel((p) => ({ ...p, [trainNum]: 'schedule' }));
    if (schedulesByTrain[trainNum]) return;

    const key = `${trainNum}:schedule`;
    setDetailBusy((p) => ({ ...p, [key]: true }));
    try {
      const res = await API.get(`/live/rail/trains/${encodeURIComponent(trainNum)}/schedule`);
      setSchedulesByTrain((p) => ({ ...p, [trainNum]: res.data }));
    } catch (err) {
      setSchedulesByTrain((p) => ({
        ...p,
        [trainNum]: err?.response?.data || { status: 'unavailable', error: 'Schedule unavailable.' },
      }));
    } finally {
      setDetailBusy((p) => ({ ...p, [key]: false }));
    }
  };

  const toggleLiveStatus = async (train) => {
    const trainNum = train.train_number;
    if (expandedPanel[trainNum] === 'live') {
      setExpandedPanel((p) => ({ ...p, [trainNum]: null }));
      return;
    }
    setExpandedPanel((p) => ({ ...p, [trainNum]: 'live' }));
    if (liveByTrain[trainNum]) return;

    const key = `${trainNum}:live`;
    setDetailBusy((p) => ({ ...p, [key]: true }));
    try {
      const res = await API.get(`/live/rail/trains/${encodeURIComponent(trainNum)}/live`, {
        params: {
          from: train.origin_station || undefined,
          to: train.dest_station || undefined,
        },
      });
      setLiveByTrain((p) => ({ ...p, [trainNum]: res.data }));
    } catch (err) {
      setLiveByTrain((p) => ({
        ...p,
        [trainNum]: err?.response?.data || { status: 'unavailable', error: 'Live status unavailable.' },
      }));
    } finally {
      setDetailBusy((p) => ({ ...p, [key]: false }));
    }
  };

  const trains = railData?.trains || [];
  const availableClasses = useMemo(() => {
    const found = new Set(['1A', '2A', '3A', '3E', 'SL', 'CC', 'EC', '2S']);
    trains.forEach((t) => (t.classes || []).forEach((c) => found.add(c)));
    return Array.from(found);
  }, [trains]);

  const filteredTrains = useMemo(
    () =>
      filterAndSortTrains(trains, {
        category: categoryFilter,
        travelClass: classFilter,
        sortBy,
      }),
    [trains, categoryFilter, classFilter, sortBy]
  );

  const irctcUrl = railData?.official_links?.irctc_booking || buildIrctcBookingUrl();
  const ntesUrl = railData?.official_links?.ntes_live || buildNtesEnquiryUrl();
  const enquiryUrl =
    railData?.official_links?.indian_rail_enquiry ||
    'https://www.indianrail.gov.in/enquiry/StaticPages/StaticEnquiry.jsp?StaticPage=index.html';

  const statusErrorTitle =
    ERROR_TITLES[railData?.error_type] || 'Railway Data Temporarily Unavailable';

  return (
    <PageTransition className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <PlannerHero
        destination={destStation.city || 'Varanasi'}
        eyebrow="TripDNA Rail · RailCore Indian Railways"
        title="Travel across India by rail."
        subtitle="Live Indian Railways schedules, fares, and running status powered by RailCore with local station search and official IRCTC booking links."
      />

      {/* Search Card */}
      <form onSubmit={searchTrains} className="editorial-panel rounded-3xl p-5 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-widest text-[#C7754E]">
            Indian Railway Route Search
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {railData?.rate_limits?.credits_remaining != null && (
              <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#EFEAE0] dark:bg-[#142D27] border border-[#CBB89E]/50">
                Free-plan credits left: {railData.rate_limits.credits_remaining}
              </span>
            )}
            <DataStateBadge
              state={railData?.status === 'live' ? (railData.cached ? 'cached' : 'live') : 'unavailable'}
              label={
                railData?.status === 'live'
                  ? railData.cached
                    ? 'RailCore · Cached'
                    : 'RailCore · Live'
                  : 'RailCore Adapter'
              }
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr] gap-3 items-end">
          <StationAutocomplete
            id="rail-origin"
            label="From Station (City, Name, or Code)"
            value={originStation}
            onSelect={setOriginStation}
            onClear={() => setOriginStation({ code: '', name: '', city: '' })}
          />
          <button
            type="button"
            onClick={swapStations}
            aria-label="Swap origin and destination stations"
            title="Swap stations"
            className="mx-auto lg:mb-1 p-3 rounded-full border border-[#CBB89E]/70 dark:border-[#CBB89E]/25 bg-[#EFEAE0] dark:bg-[#142D27] text-[#142D27] dark:text-[#F6F3EB] hover:bg-[#C7754E] hover:text-white transition-colors"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>
          <StationAutocomplete
            id="rail-destination"
            label="To Station (City, Name, or Code)"
            value={destStation}
            onSelect={setDestStation}
            onClear={() => setDestStation({ code: '', name: '', city: '' })}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] space-y-1">
            <span className="flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-[#C7754E]" /> Journey Date
            </span>
            <input
              type="date"
              min={todayIso()}
              value={journeyDate}
              onChange={(e) => setJourneyDate(e.target.value)}
              className="w-full rounded-xl border border-[#CBB89E]/70 dark:border-[#CBB89E]/25 bg-white dark:bg-[#1D2421] px-3 py-2.5 text-sm text-[#171A18] dark:text-[#F6F3EB]"
            />
          </label>

          <label className="text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] space-y-1">
            <span>Reservation Quota</span>
            <select
              value={quota}
              onChange={(e) => setQuota(e.target.value)}
              className="w-full rounded-xl border border-[#CBB89E]/70 dark:border-[#CBB89E]/25 bg-white dark:bg-[#1D2421] px-3 py-2.5 text-sm text-[#171A18] dark:text-[#F6F3EB]"
            >
              <option value="GN">GN · General Quota</option>
              <option value="TQ">TQ · Tatkal Quota</option>
              <option value="LD">LD · Ladies Quota</option>
              <option value="SS">SS · Senior Citizen</option>
            </select>
          </label>

          <label className="text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] space-y-1">
            <span>Station Matching</span>
            <select
              value={matchMode}
              onChange={(e) => setMatchMode(e.target.value)}
              className="w-full rounded-xl border border-[#CBB89E]/70 dark:border-[#CBB89E]/25 bg-white dark:bg-[#1D2421] px-3 py-2.5 text-sm text-[#171A18] dark:text-[#F6F3EB]"
            >
              <option value="city">City-wide (include metro satellite stations)</option>
              <option value="station">Exact station codes only</option>
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] px-6 py-3 text-sm font-semibold transition-colors disabled:opacity-50"
            >
              <Train className="w-4 h-4" />
              {loading ? 'Searching trains…' : 'Search Trains'}
            </button>

            {railData?.status === 'live' && trains.length > 0 && (
              <button
                type="button"
                onClick={loadRouteFares}
                disabled={faresLoading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#142D27]/40 dark:border-[#CBB89E]/40 bg-[#EFEAE0]/70 dark:bg-[#142D27]/60 hover:border-[#C7754E] px-4 py-3 text-xs font-semibold transition-colors disabled:opacity-50"
              >
                <IndianRupee className="w-3.5 h-3.5 text-[#C7754E]" />
                {faresLoading
                  ? 'Fetching route fares…'
                  : faresMeta
                  ? `Fares loaded (${faresMeta.count} trains)`
                  : 'Compare Route Fares (1 API call)'}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <a
              href={irctcUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-[#C7754E] hover:underline"
            >
              IRCTC Official Booking <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <a
              href={ntesUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-[#142D27] dark:text-[#E3D7C5] hover:underline"
            >
              NTES Live Train Enquiry <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </form>

      {/* Category Filters & Sorting Controls */}
      <div className="editorial-panel rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {['All', ...TRAIN_CATEGORIES_PRESET].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                categoryFilter === cat
                  ? 'bg-[#142D27] text-white border-[#142D27] dark:bg-[#C7754E] dark:border-[#C7754E]'
                  : 'border-[#CBB89E]/60 text-[#48504B] dark:text-[#D9D2C5] hover:border-[#C7754E]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            aria-label="Filter by train class"
            className="rounded-xl border border-[#CBB89E]/60 bg-white dark:bg-[#1D2421] px-3 py-2 font-semibold"
          >
            <option value="All">All Classes</option>
            {availableClasses.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sort trains"
            className="rounded-xl border border-[#CBB89E]/60 bg-white dark:bg-[#1D2421] px-3 py-2 font-semibold"
          >
            <option value="departure">Earliest Departure</option>
            <option value="arrival">Earliest Arrival</option>
            <option value="fastest">Shortest Duration</option>
            <option value="cheapest">Cheapest Fare (INR)</option>
          </select>
        </div>
      </div>

      {error && (
        <div role="alert" className="editorial-panel rounded-2xl p-5 border border-[#C7754E]/50 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm">{error}</p>
          <button
            type="button"
            onClick={() => searchTrains()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#142D27] text-white px-4 py-2 text-xs font-semibold"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Retry
          </button>
        </div>
      )}

      {/* Skeleton Loader */}
      {loading && (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div key={i} className="editorial-panel rounded-2xl p-6 animate-pulse space-y-3">
              <div className="h-5 w-48 rounded bg-[#CBB89E]/35" />
              <div className="h-12 w-full rounded-xl bg-[#CBB89E]/25" />
            </div>
          ))}
        </div>
      )}

      {/* Provider Error / Not Configured State */}
      {!loading && railData && railData.status === 'unavailable' && (
        <section className="editorial-panel rounded-3xl p-6 sm:p-8 space-y-4 border border-[#CBB89E]/60">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-5 h-5 text-[#C7754E]" />
              <h2 className="font-editorial text-2xl sm:text-3xl font-semibold">
                {statusErrorTitle}
              </h2>
            </div>
            <DataStateBadge
              state="unavailable"
              label={railData.error_code || (railData.configured ? 'Provider Error' : 'Not Configured')}
            />
          </div>

          <p className="text-sm text-[#48504B] dark:text-[#D9D2C5] leading-relaxed">
            {railData.error}
          </p>

          <div className="rounded-2xl bg-[#EFEAE0]/70 dark:bg-[#142D27]/60 p-4 text-xs sm:text-sm space-y-1">
            <p className="font-semibold text-[#142D27] dark:text-[#F6F3EB]">
              Selected Route: {originStation.name} ({originStation.code}) → {destStation.name} ({destStation.code}) · {journeyDate}
            </p>
            <p className="opacity-80">
              TripDNA never fabricates train schedules, fares, or seat availability. Confirm booking and live berths on official Indian Railways portals.
            </p>
          </div>

          <div className="flex flex-wrap gap-3 pt-1">
            <a
              href={irctcUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] px-5 py-2.5 text-xs font-semibold transition-colors"
            >
              Book on Official IRCTC <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <a
              href={ntesUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl border border-[#CBB89E]/70 px-5 py-2.5 text-xs font-semibold hover:border-[#C7754E] transition-colors"
            >
              Check NTES Live Running Status <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <a
              href={enquiryUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl border border-[#CBB89E]/70 px-5 py-2.5 text-xs font-semibold hover:border-[#C7754E] transition-colors"
            >
              Indian Railways Official Enquiry <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </section>
      )}

      {/* Empty Route Result */}
      {!loading && railData && railData.status === 'empty' && (
        <section className="editorial-panel rounded-3xl p-6 sm:p-8 space-y-3 text-center">
          <h2 className="font-editorial text-2xl font-semibold">
            No Direct Trains Found for {railData.origin} → {railData.destination}
          </h2>
          <p className="text-sm text-[#48504B] dark:text-[#D9D2C5]">
            {railData.message || 'Try switching Station Matching to "City-wide", choosing another journey date, or checking connecting trains on IRCTC.'}
          </p>
          <div className="pt-2 flex flex-wrap justify-center gap-3">
            {matchMode === 'station' && (
              <button
                type="button"
                onClick={() => {
                  setMatchMode('city');
                }}
                className="rounded-xl bg-[#142D27] text-white px-4 py-2 text-xs font-semibold"
              >
                Switch to City-wide Matching
              </button>
            )}
            <a
              href={irctcUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBB89E]/70 px-4 py-2 text-xs font-semibold"
            >
              Search IRCTC <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </section>
      )}

      {/* Live Train Results */}
      {!loading && railData?.status === 'live' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6C746F] dark:text-[#CBB89E]">
            <span>
              Showing {filteredTrains.length} of {trains.length} trains · {railData.origin} → {railData.destination} · Matched by {railData.matched_by || matchMode} · Source: {railData.source}
            </span>
            <span>
              Updated {railData.fetched_at ? new Date(railData.fetched_at).toLocaleString() : 'just now'}
              {railData.meta?.request_id ? ` · Req ${railData.meta.request_id.slice(0, 14)}…` : ''}
            </span>
          </div>

          <div className="rounded-2xl border border-[#CBB89E]/50 bg-[#EFEAE0]/50 dark:bg-[#142D27]/40 px-4 py-2.5 text-[11px] flex flex-wrap items-center justify-between gap-2">
            <span>
              Schedules &amp; fare estimates come live from RailCore. Free tier limits seat availability queries—verify live berths and complete booking on IRCTC.
            </span>
            <span className="font-semibold text-[#C7754E]">
              Click “Compare Route Fares” or per-train Fare/Schedule/Live buttons on demand
            </span>
          </div>

          {filteredTrains.length === 0 ? (
            <div className="editorial-panel rounded-3xl p-8 text-center text-sm space-y-3">
              <p>No trains match your selected category or class filter.</p>
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter('All');
                  setClassFilter('All');
                }}
                className="rounded-xl bg-[#142D27] text-white px-4 py-2 text-xs font-semibold"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            filteredTrains.map((t) => {
              const catLabel = getTrainCategoryLabel(t);
              const openKind = expandedPanel[t.train_number];
              const schedData = schedulesByTrain[t.train_number];
              const liveData = liveByTrain[t.train_number];
              const isFareBusy = detailBusy[`${t.train_number}:fare`];
              const isSchedBusy = detailBusy[`${t.train_number}:schedule`];
              const isLiveBusy = detailBusy[`${t.train_number}:live`];

              return (
                <article key={t.train_number} className="editorial-card rounded-3xl p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full bg-[#142D27] text-[#F6F3EB] font-mono text-xs font-bold">
                          {t.train_number}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-[#C7754E]/15 text-[#C7754E] text-xs font-semibold">
                          {catLabel}
                        </span>
                        {t.has_pantry === true && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EFEAE0] dark:bg-[#142D27] text-[11px] font-medium">
                            <Utensils className="w-3 h-3 text-[#C7754E]" /> Pantry
                          </span>
                        )}
                        <DataStateBadge state="live" label="Live · RailCore" />
                      </div>
                      <h3 className="font-editorial text-2xl font-semibold mt-1">
                        {t.train_name}
                      </h3>
                      {Array.isArray(t.running_days) && t.running_days.length > 0 && (
                        <p className="text-[11px] opacity-75 mt-0.5">
                          Runs: {t.running_days.join(' · ')}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => loadTrainFareEstimate(t)}
                        disabled={isFareBusy}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#CBB89E]/70 px-3 py-2 text-xs font-semibold hover:border-[#C7754E] transition-colors disabled:opacity-50"
                      >
                        <IndianRupee className="w-3.5 h-3.5 text-[#C7754E]" />
                        {isFareBusy ? 'Loading…' : 'Fare Estimate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleSchedule(t.train_number)}
                        disabled={isSchedBusy}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#CBB89E]/70 px-3 py-2 text-xs font-semibold hover:border-[#C7754E] transition-colors disabled:opacity-50"
                      >
                        <ListChecks className="w-3.5 h-3.5 text-[#C7754E]" />
                        {isSchedBusy ? 'Loading…' : openKind === 'schedule' ? 'Hide Schedule' : 'Schedule'}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleLiveStatus(t)}
                        disabled={isLiveBusy}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#CBB89E]/70 px-3 py-2 text-xs font-semibold hover:border-[#C7754E] transition-colors disabled:opacity-50"
                      >
                        <Radio className="w-3.5 h-3.5 text-[#C7754E]" />
                        {isLiveBusy ? 'Checking…' : openKind === 'live' ? 'Hide Live' : 'Live Status'}
                      </button>
                      <a
                        href={irctcUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#142D27] hover:bg-[#C7754E] text-white px-4 py-2 text-xs font-semibold transition-colors"
                      >
                        Book on IRCTC <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>

                  <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 border-t border-b border-[#CBB89E]/35 py-3">
                    <div>
                      <p className="text-lg font-bold font-mono">{t.departure_time || '—'}</p>
                      <p className="text-xs opacity-80">
                        {t.origin_station_name ? `${t.origin_station_name} (${t.origin_station})` : t.origin_station}
                      </p>
                    </div>
                    <div className="text-center space-y-0.5">
                      <p className="text-xs font-semibold flex items-center justify-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-[#C7754E]" />
                        {formatDurationMinutes(t.duration_minutes)}
                      </p>
                      {t.distance_km != null && (
                        <p className="text-[11px] opacity-70">{t.distance_km} km</p>
                      )}
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-bold font-mono">{t.arrival_time || '—'}</p>
                      <p className="text-xs opacity-80">
                        {t.dest_station_name ? `${t.dest_station_name} (${t.dest_station})` : t.dest_station}
                      </p>
                    </div>
                  </div>

                  {Array.isArray(t.classes) && t.classes.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {t.classes.map((cls) => {
                        const fare = t.fares_by_class?.[cls];
                        const avail = t.availability?.[cls];
                        return (
                          <div
                            key={cls}
                            className="rounded-xl border border-[#CBB89E]/55 bg-[#EFEAE0]/60 dark:bg-[#142D27]/50 px-3 py-2 text-xs space-y-0.5"
                          >
                            <div className="flex items-center gap-2 font-semibold">
                              <span>{cls}</span>
                              {fare != null && (
                                <span className="text-[#C7754E]">
                                  ₹{Number(fare).toLocaleString('en-IN')}
                                </span>
                              )}
                            </div>
                            {avail && <p className="text-[11px] opacity-80">{avail}</p>}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Expandable Train Schedule Drawer */}
                  {openKind === 'schedule' && (
                    <div className="rounded-2xl border border-[#CBB89E]/45 bg-[#EFEAE0]/50 dark:bg-[#142D27]/45 p-4 space-y-3 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold flex items-center gap-1.5 text-[#C7754E]">
                          <Route className="w-3.5 h-3.5" /> Train Timetable &amp; Halts
                        </span>
                        <button
                          type="button"
                          onClick={() => setExpandedPanel((p) => ({ ...p, [t.train_number]: null }))}
                          className="inline-flex items-center gap-1 opacity-75 hover:opacity-100"
                        >
                          Close <ChevronUp className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {isSchedBusy && <p className="opacity-75">Loading full timetable…</p>}
                      {!isSchedBusy && schedData?.status === 'unavailable' && (
                        <p className="text-[#C7754E]">{schedData.error}</p>
                      )}
                      {!isSchedBusy && schedData?.schedule && (
                        <div className="space-y-2">
                          <div className="flex flex-wrap gap-3 opacity-80">
                            {schedData.schedule.rake_type && (
                              <span>Coach: {schedData.schedule.rake_type}</span>
                            )}
                            {schedData.schedule.distance_km != null && (
                              <span>Route: {schedData.schedule.distance_km} km</span>
                            )}
                            {schedData.schedule.total_duration_minutes != null && (
                              <span>
                                Total Run: {formatDurationMinutes(schedData.schedule.total_duration_minutes)}
                              </span>
                            )}
                          </div>
                          <div className="max-h-60 overflow-y-auto rounded-xl border border-[#CBB89E]/35 bg-white/70 dark:bg-[#171A18]/60 divide-y divide-[#CBB89E]/25">
                            {(schedData.schedule.stops || []).map((st) => (
                              <div
                                key={`${st.sequence}-${st.station_code}`}
                                className="px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                              >
                                <div className="font-medium">
                                  <span className="font-mono text-[11px] opacity-60 mr-2">
                                    #{st.sequence}
                                  </span>
                                  {st.station_name} ({st.station_code})
                                  {st.platform ? (
                                    <span className="ml-2 text-[10px] opacity-70">PF {st.platform}</span>
                                  ) : null}
                                </div>
                                <div className="font-mono text-[11px] flex items-center gap-3 opacity-85">
                                  <span>Arr {st.arrival_time || '—'}</span>
                                  <span>Dep {st.departure_time || '—'}</span>
                                  {st.halt_minutes != null && st.halt_minutes > 0 && (
                                    <span>{st.halt_minutes}m halt</span>
                                  )}
                                  {st.day != null && <span>Day {st.day}</span>}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Expandable Live Running Status Drawer */}
                  {openKind === 'live' && (
                    <div className="rounded-2xl border border-[#CBB89E]/45 bg-[#EFEAE0]/50 dark:bg-[#142D27]/45 p-4 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold flex items-center gap-1.5 text-[#C7754E]">
                          <Radio className="w-3.5 h-3.5" /> Live Running Status
                        </span>
                        <button
                          type="button"
                          onClick={() => setExpandedPanel((p) => ({ ...p, [t.train_number]: null }))}
                          className="inline-flex items-center gap-1 opacity-75 hover:opacity-100"
                        >
                          Close <ChevronUp className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {isLiveBusy && <p className="opacity-75">Checking live telemetry…</p>}
                      {!isLiveBusy && liveData?.status === 'unavailable' && (
                        <p className="text-[#C7754E]">{liveData.error}</p>
                      )}
                      {!isLiveBusy && liveData?.live_status && (
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-sm">
                              {liveData.live_status.status_text || liveData.live_status.run_status || 'Status reported'}
                            </span>
                            {liveData.live_status.delay_minutes != null && (
                              <span className="px-2 py-0.5 rounded-full bg-[#C7754E]/15 text-[#C7754E] font-semibold">
                                Delay: {liveData.live_status.delay_minutes} min
                              </span>
                            )}
                          </div>
                          {liveData.live_status.current_station_name && (
                            <p className="opacity-85">
                              Last reported near: <strong>{liveData.live_status.current_station_name}</strong> ({liveData.live_status.current_station_code})
                              {liveData.live_status.progress_percent != null
                                ? ` · ${Math.round(liveData.live_status.progress_percent)}% route covered`
                                : ''}
                            </p>
                          )}
                          {liveData.live_status.next_stop?.station_name && (
                            <p className="opacity-80">
                              Next halt: {liveData.live_status.next_stop.station_name} ({liveData.live_status.next_stop.station_code})
                            </p>
                          )}
                          {liveData.live_status.cancellation?.fully_cancelled && (
                            <p className="text-[#C7754E] font-semibold">
                              {liveData.live_status.cancellation.message || 'This run is cancelled.'}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      )}
    </PageTransition>
  );
}
