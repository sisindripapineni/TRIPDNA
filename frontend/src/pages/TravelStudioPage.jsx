import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Sparkles, Send, ArrowUpRight, Navigation, Trash2, Map as MapIcon, Edit3
} from 'lucide-react';
import API from '../services/api';
import PlannerHero from '../components/PlannerHero';
import DestinationImage from '../components/DestinationImage';
import DestinationAutocomplete from '../components/DestinationAutocomplete';
import JourneyIntelligencePanel from '../components/JourneyIntelligencePanel';
import HotelSearchPanel from '../components/HotelSearchPanel';
import DataStateBadge from '../components/DataStateBadge';
import LiveWeatherCard from '../components/LiveWeatherCard';
import { trackItineraryCreate, tracePerformance } from '../services/firebase';
import ChatMessageList from '../components/ChatMessageList';
import { isValidStructuredPlan, structuredPlanToMarkdown } from '../components/StructuredTravelCard';
import { useLocalization } from '../context/LocalizationContext';
import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';

const field =
  'w-full rounded-xl border border-[#CBB89E]/60 bg-white/80 dark:bg-[#1D2421] px-4 py-3 text-sm text-[#171A18] dark:text-[#F6F3EB]';
const btn =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-[#142D27] text-white px-5 py-3 text-sm font-semibold hover:bg-[#C7754E] transition-colors disabled:opacity-50';
const panel = 'editorial-panel rounded-3xl p-5 sm:p-7 space-y-4';
const errorText = (e) =>
  e?.response?.data?.error || 'Service unavailable. Check configuration and try again.';
const label = (x) => (
  <span className="text-[11px] font-semibold uppercase tracking-widest text-[#C7754E]">{x}</span>
);
const source = (data) =>
  data && (
    <p className="text-xs opacity-70">
      {data.status === 'test'
        ? 'TEST DATA · Not a live fare'
        : data.status === 'estimated'
        ? 'Suggested plan · ' + (data.source || 'verify before travel')
        : data.status === 'unavailable'
        ? 'Unavailable'
        : data.source || 'Provider response'}
      {data.fetched_at ? ' · ' + new Date(data.fetched_at).toLocaleString() : ''}
    </p>
  );
const directions = (s) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s)}`;

function sanitizeHistory(messages) {
  return messages
    .filter(
      (m) => (m.role === 'user' || m.role === 'model') && typeof m.text === 'string' && m.text.trim()
    )
    .slice(-16)
    .map((m) => ({ role: m.role, text: m.text }));
}

function PlaceCards({ data }) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <DataStateBadge
          state={data?.status === 'live' ? 'live' : 'unavailable'}
          label={data?.status === 'live' ? 'Live · Google Maps' : 'Unavailable'}
        />
        {source(data)}
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        {(data?.places || []).map((p) => (
          <article key={p.id} className="editorial-card rounded-2xl p-4 space-y-2">
            <h3 className="font-editorial text-xl">{p.name}</h3>
            <p className="text-xs opacity-80">{p.address}</p>
            <p className="text-sm">
              {p.rating != null
                ? `★ ${p.rating} (${p.rating_count ?? 0} ratings)`
                : 'Rating unavailable'}
              {p.open_now != null ? ` · ${p.open_now ? 'Open now' : 'Closed now'}` : ''}
            </p>
            <a
              className="text-[#C7754E] text-xs font-semibold inline-flex gap-1"
              href={p.maps_url || directions(p.address || p.name)}
              target="_blank"
              rel="noreferrer"
            >
              Open in Google Maps <ArrowUpRight size={14} />
            </a>
          </article>
        ))}
      </div>
      {data && !data.places?.length && <p className="text-sm">No places returned for this search.</p>}
      <p className="text-xs opacity-70">
        Place data by Google Maps. Room prices and booking availability are not provided by place search.
      </p>
    </div>
  );
}

function Photo({ photo }) {
  return (
    photo && (
      <figure className="h-full flex flex-col">
        <img
          src={photo.url}
          alt={photo.label}
          className="w-full h-52 object-cover rounded-2xl"
        />
        <figcaption className="text-xs opacity-80 pt-2">
          Photo by{' '}
          <a className="underline" href={photo.profile} target="_blank" rel="noreferrer">
            {photo.credit}
          </a>{' '}
          on{' '}
          <a
            className="underline"
            href="https://unsplash.com/?utm_source=tripdna&utm_medium=referral"
            target="_blank"
            rel="noreferrer"
          >
            Unsplash
          </a>{' '}
          · Live search result
        </figcaption>
      </figure>
    )
  );
}

export default function TravelStudioPage({ mode = 'studio', initialCategory = 'attraction' }) {
  const { user } = useAuth();
  const { prefs, formatMoney } = useLocalization();
  const { refreshNotifications } = useNotification();
  const location = useLocation();
  const navigate = useNavigate();

  const [city, setCity] = useState(
    location.state?.initialQuery || (prefs.countryCode === 'IN' ? 'Munnar, Kerala, India' : '')
  );
  const [origin, setOrigin] = useState(prefs.countryCode === 'IN' ? 'Chennai, India' : '');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [days, setDays] = useState(4);
  const [people, setPeople] = useState(2);
  const [budget, setBudget] = useState(prefs.currency === 'INR' ? 30000 : 1000);
  const [pace, setPace] = useState('Balanced');
  const [interests, setInterests] = useState('Nature, local food');
  const [category, setCategory] = useState(initialCategory);
  const [places, setPlaces] = useState(null);
  const [weather, setWeather] = useState(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [selectedDestCoords, setSelectedDestCoords] = useState(null);
  const [selectedDestItem, setSelectedDestItem] = useState(null);
  const weatherReqSeq = useRef(0);
  const skipNextWeatherEffect = useRef(false);
  const [photo, setPhoto] = useState(null);
  const [route, setRoute] = useState(null);
  const [plan, setPlan] = useState(null);
  const [activeDay, setActiveDay] = useState(0);
  const [message, setMessage] = useState('');
  const [chat, setChat] = useState([]);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [notice, setNotice] = useState('');
  const [coords, setCoords] = useState(null);
  const [expenseName, setExpenseName] = useState('');
  const [expenseValue, setExpenseValue] = useState('');
  const [expenses, setExpenses] = useState([]);
  const [airportFrom, setAirportFrom] = useState('MAA');
  const [airportTo, setAirportTo] = useState('DXB');
  const [flightData, setFlightData] = useState(null);
  const [compareNames, setCompareNames] = useState('Goa, Munnar, Coorg');
  const [comparison, setComparison] = useState([]);
  const [includeLiveQuotes, setIncludeLiveQuotes] = useState(false);
  const [pinnedHotelQuote, setPinnedHotelQuote] = useState(null);

  const travelBrief = {
    origin,
    destination: city,
    start: start || null,
    end: end || null,
    days: Number(days),
    people: Number(people),
    budget: Number(budget),
    currency: prefs.currency,
    pace,
    interests,
    ...(pinnedHotelQuote
      ? {
          retrieved_hotel_quote: `${pinnedHotelQuote.name} (${pinnedHotelQuote.nightly_inr} INR/night, ${pinnedHotelQuote.total_inr} INR total via SerpApi Google Hotels)`,
        }
      : {}),
  };

  async function work(name, fn) {
    setBusy(name);
    setErr('');
    setNotice('');
    try {
      await fn();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy('');
    }
  }

  async function fetchDestinationWeather({ queryCity, queryCoords, signal } = {}) {
    const seq = ++weatherReqSeq.current;
    const targetCity = (queryCity ?? city).trim();
    const targetCoords = queryCoords ?? coords ?? selectedDestCoords;
    if (!targetCity && !targetCoords) {
      setWeather(null);
      setWeatherLoading(false);
      return;
    }
    setWeatherLoading(true);
    try {
      const params = targetCoords
        ? {
            lat: targetCoords.latitude,
            lon: targetCoords.longitude,
            ...(targetCity ? { city: targetCity } : {}),
          }
        : { city: targetCity };
      const res = await API.get('/weather', { params, signal });
      if (seq === weatherReqSeq.current) {
        setWeather(res.data);
      }
    } catch (e) {
      if (e?.name === 'CanceledError' || e?.code === 'ERR_CANCELED') return;
      if (seq === weatherReqSeq.current) {
        setWeather(
          e?.response?.data || {
            status: 'unavailable',
            error_type: 'network_error',
            error: errorText(e),
          }
        );
      }
    } finally {
      if (seq === weatherReqSeq.current) {
        setWeatherLoading(false);
      }
    }
  }

  useEffect(() => {
    if (!['studio', 'discover', 'live'].includes(mode)) return;
    if (skipNextWeatherEffect.current) {
      skipNextWeatherEffect.current = false;
      return undefined;
    }
    const trimmed = city.trim();
    if (!trimmed && !coords && !selectedDestCoords) {
      setWeather(null);
      return;
    }
    if (trimmed.length < 2 && !coords && !selectedDestCoords) return;

    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetchDestinationWeather({
        queryCity: trimmed,
        queryCoords: coords || selectedDestCoords,
        signal: controller.signal,
      });
    }, 350);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [city, selectedDestCoords, coords, mode]);

  async function discover() {
    await work('discover', async () => {
      setPlaces(null);
      setWeather(null);
      setPhoto(null);
      const effectiveCoords = coords || selectedDestCoords;
      const query = coords ? `near ${coords.latitude}, ${coords.longitude}` : city;
      const responses = await Promise.allSettled([
        API.get('/live/places', {
          params: {
            q: query,
            category,
            ...(effectiveCoords ? { lat: effectiveCoords.latitude, lon: effectiveCoords.longitude } : {}),
          },
        }),
        API.get('/weather', {
          params: effectiveCoords
            ? { lat: effectiveCoords.latitude, lon: effectiveCoords.longitude, ...(city ? { city } : {}) }
            : { city },
        }),
        API.get('/live/photo', { params: { q: city + ' travel landscape' } }),
      ]);
      if (responses[0].status === 'fulfilled') setPlaces(responses[0].value.data);
      else setErr(errorText(responses[0].reason));
      if (responses[1].status === 'fulfilled') setWeather(responses[1].value.data);
      else {
        setWeather(
          responses[1].reason?.response?.data || {
            status: 'unavailable',
            error_type: 'network_error',
            error: errorText(responses[1].reason),
          }
        );
      }
      if (responses[2].status === 'fulfilled') setPhoto(responses[2].value.data.photo);
    });
  }

  async function generate() {
    await work('plan', async () => {
      const r = await tracePerformance('itinerary_create', () =>
        API.post('/live/journey', {
          destination: city,
          origin,
          days: Number(days),
          people: Number(people),
          budget: Number(budget),
          currency: prefs.currency,
          start,
          end,
          pace,
          interests,
          include_live_travel: includeLiveQuotes,
        })
      );
      trackItineraryCreate({
        destination: city.split(',')[0].trim(),
        days: Number(days),
        mode,
      });
      setPlan(r.data);
      setActiveDay(0);
    });
  }

  async function requestAiReply(q, baseMessages) {
    setBusy('chat');
    try {
      const r = await API.post('/chatbot/ask', {
        message: q,
        destination: city,
        travel_brief: travelBrief,
        history: sanitizeHistory(baseMessages),
      });
      const aiMsg = {
        id: `m-${Date.now()}`,
        role: 'model',
        text: r.data.reply,
        structured: r.data.structured || null,
        liveContext: r.data.live_context || null,
        model: r.data.model || 'Gemini',
      };
      setChat([...baseMessages, aiMsg]);
    } catch (e) {
      setChat([
        ...baseMessages,
        {
          id: `e-${Date.now()}`,
          role: 'error',
          text: errorText(e),
          retryPrompt: q,
        },
      ]);
    } finally {
      setBusy('');
    }
  }

  async function ask(e, presetPrompt) {
    if (e) e.preventDefault();
    const q = (presetPrompt ?? message).trim();
    if (!q || busy || !user) return;
    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: q,
      displayText: q,
    };
    const nextChat = [...chat, userMsg];
    if (!presetPrompt) setMessage('');
    setChat(nextChat);
    await requestAiReply(q, nextChat);
  }

  async function handleRetryChat(targetIdx, explicitPrompt) {
    if (busy) return;
    let promptText = explicitPrompt;
    if (!promptText) {
      for (let i = targetIdx - 1; i >= 0; i--) {
        if (chat[i]?.role === 'user') {
          promptText = chat[i].text;
          break;
        }
      }
    }
    if (!promptText) return;
    const baseMessages = chat.slice(0, targetIdx);
    setChat(baseMessages);
    await requestAiReply(promptText, baseMessages);
  }

  function handleUpdateStructuredPlan(idx, updatedPlan) {
    setChat((prev) =>
      prev.map((m, i) =>
        i === idx
          ? {
              ...m,
              structured: updatedPlan,
              text: isValidStructuredPlan(updatedPlan)
                ? structuredPlanToMarkdown(updatedPlan)
                : m.text,
            }
          : m
      )
    );
  }

  async function compare() {
    await work('compare', async () => {
      const names = compareNames
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean)
        .slice(0, 3);
      const result = await Promise.all(
        names.map(async (name) => {
          let row = { name };
          try {
            const r = await API.get('/destinations', { params: { q: name, limit: 3 } });
            const matches = r.data.destinations || [];
            row.catalog =
              matches.find((d) => d.name.toLowerCase() === name.toLowerCase()) ||
              matches[0] ||
              null;
          } catch {}
          try {
            const wParams =
              row.catalog?.latitude != null && row.catalog?.longitude != null
                ? { lat: row.catalog.latitude, lon: row.catalog.longitude, city: row.catalog.name || name }
                : { city: name };
            row.weather = (await API.get('/weather', { params: wParams })).data;
          } catch (e) {
            row.weather = e?.response?.data || {
              status: 'unavailable',
              error_type: 'network_error',
              error: errorText(e),
            };
          }
          return row;
        })
      );
      setComparison(result);
    });
  }

  function locate() {
    if (!navigator.geolocation) {
      setErr('Location is not supported on this device.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setCoords({ latitude: p.coords.latitude, longitude: p.coords.longitude });
        setNotice(
          'Location received for this session only. Select Search nearby to use it.'
        );
      },
      () => setErr('Location permission unavailable. Enter a destination instead.'),
      { timeout: 10000, maximumAge: 60000 }
    );
  }

  const localTime =
    weather?.status === 'live' && Number.isFinite(weather.timezone_offset)
      ? new Intl.DateTimeFormat(prefs.locale, {
          timeStyle: 'short',
          timeZone: 'UTC',
        }).format(new Date(Date.now() + weather.timezone_offset * 1000))
      : null;

  const shortCity = (city || 'your destination').split(',')[0].trim();
  const studioQuickPrompts = [
    `Build a ${days}-day ${shortCity} visual itinerary & budget breakdown`,
    `Suggest authentic local dining & hidden gems in ${shortCity}`,
    'Make Day 2 more relaxed with lower travel time',
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-8 space-y-8">
      <PlannerHero
        destination={mode === 'flights' ? 'Dubai' : city.split(',')[0]}
        eyebrow={
          mode === 'live'
            ? 'Your destination, in your pocket'
            : mode === 'compare'
            ? 'Find your perfect escape'
            : mode === 'flights'
            ? 'Search air travel'
            : mode === 'discover'
            ? 'Go beyond the guidebook'
            : 'TripDNA · Journey Studio'
        }
        title={
          mode === 'live'
            ? 'Make the most of every moment.'
            : mode === 'compare'
            ? 'Two worlds. One perfect trip.'
            : mode === 'flights'
            ? 'Your next takeoff.'
            : mode === 'discover'
            ? 'Discover real places.'
            : 'A journey built around you.'
        }
        subtitle="Explore beautiful destinations, plan with real information, and make every day your own."
      />

      <nav className="flex gap-2 flex-wrap text-sm font-semibold">
        {[
          ['/studio', 'AI Journey Studio'],
          ['/explorer', 'Explore 500+'],
          ['/discover', 'Discover places'],
          ['/compare', 'Smart compare'],
          ['/flights', 'Flights'],
          ['/trains', 'Trains'],
          ['/live', 'Live companion'],
          ['/recommend', 'Travel DNA'],
        ].map(([path, name]) => (
          <Link
            key={path}
            to={path}
            className="border border-[#CBB89E]/60 rounded-full px-4 py-2 hover:bg-[#CBB89E]/30 transition-colors"
          >
            {name}
          </Link>
        ))}
      </nav>

      {err && (
        <p role="alert" className="rounded-xl border border-[#C7754E] bg-[#C7754E]/10 p-4 text-sm">
          {err}
        </p>
      )}
      {notice && (
        <p role="status" className="p-3 border border-[#CBB89E]/60 rounded-xl text-sm">
          {notice}
        </p>
      )}

      {mode === 'flights' ? (
        <section className={panel}>
          {label('Flight offer search · no bookings')}
          <p className="text-sm">
            Enter airport codes. Test token results are explicitly labelled and are not genuine bookable fares.
          </p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {[
              ['From (IATA)', airportFrom, setAirportFrom],
              ['To (IATA)', airportTo, setAirportTo],
              ['Departure', start, setStart],
              ['Return (optional)', end, setEnd],
              ['Adults', people, setPeople],
            ].map(([n, v, s], i) => (
              <label key={n} className="text-xs space-y-1">
                {n}
                <input
                  className={field}
                  value={v}
                  onChange={(e) => s(e.target.value)}
                  type={i === 2 || i === 3 ? 'date' : i === 4 ? 'number' : 'text'}
                />
              </label>
            ))}
          </div>
          <button
            className={btn}
            disabled={!!busy || !start || !user}
            onClick={() =>
              work('flight', async () => {
                setFlightData(null);
                setFlightData(
                  (
                    await API.post('/live/flights', {
                      origin: airportFrom,
                      destination: airportTo,
                      departure: start,
                      return_date: end || null,
                      adults: Number(people),
                    })
                  ).data
                );
              })
            }
          >
            {busy ? 'Searching…' : 'Search flight offers'}
          </button>
          {!user && (
            <Link to="/login" className="ml-3 underline">
              Sign in to search
            </Link>
          )}
          {source(flightData)}
          {flightData?.offers?.map((o) => (
            <article key={o.id} className="editorial-card p-5 rounded-2xl space-y-2">
              <div className="flex justify-between gap-3">
                <strong>{o.airline}</strong>
                <span>{formatMoney(o.amount, o.currency)} · group total</span>
              </div>
              {o.legs.map((l, i) => (
                <p key={i} className="text-sm">
                  {l.origin} → {l.destination} · {l.departing_at} → {l.arriving_at} · {l.stops} stops
                </p>
              ))}
              <p className="text-xs opacity-70">
                Original offer: {o.amount} {o.currency} · expires {o.expires_at || 'not supplied'}
              </p>
            </article>
          ))}
          {flightData && !flightData.offers?.length && <p>No offers returned.</p>}
        </section>
      ) : mode === 'compare' ? (
        <section className={panel}>
          {label('Compare up to three destinations')}
          <div className="grid sm:grid-cols-[1fr_1fr] gap-3 items-end">
            <DestinationAutocomplete
              value=""
              onChange={() => {}}
              onSelect={(item) => {
                const list = compareNames
                  .split(',')
                  .map((x) => x.trim())
                  .filter(Boolean);
                if (!list.some((x) => x.toLowerCase() === item.name.toLowerCase())) {
                  const next = [...list.slice(-2), item.name].join(', ');
                  setCompareNames(next);
                }
              }}
              placeholder="Add destination to compare (e.g. Udaipur, Coorg, Sikkim)..."
              showCategoryChips={false}
            />
            <input
              className={field}
              value={compareNames}
              onChange={(e) => setCompareNames(e.target.value)}
              aria-label="Comma-separated destination names to compare"
            />
          </div>
          <button className={btn} disabled={!!busy} onClick={compare}>
            {busy ? 'Comparing…' : 'Compare destinations'}
          </button>
          <div className="grid md:grid-cols-3 gap-4">
            {comparison.map((r, i) => (
              <article key={i} className="editorial-card rounded-2xl overflow-hidden">
                <div className="h-44">
                  <DestinationImage name={r.catalog?.name || r.name} />
                </div>
                <div className="p-4 space-y-3">
                  <h2 className="font-editorial text-2xl">{r.name}</h2>
                  <LiveWeatherCard
                    compact
                    weather={r.weather}
                    cityLabel={r.catalog?.name || r.name}
                  />
                  <p>
                    {r.catalog
                      ? `${formatMoney(r.catalog.avg_cost, 'USD')}/person/day · catalog estimate`
                      : 'Catalog cost unavailable'}
                  </p>
                  <p>{r.catalog?.best_season || 'Season information unavailable'}</p>
                  <Link
                    className="underline text-[#C7754E]"
                    to="/itinerary"
                    state={{ destination_name: r.catalog?.name || r.name }}
                  >
                    Plan this trip
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : (
        <>
          <div className="grid lg:grid-cols-[1fr_1fr] gap-6">
            <section className={panel}>
              {label(mode === 'live' ? 'Location and local information' : 'Your travel brief')}
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="text-xs space-y-1">
                  <span className="block">From</span>
                  <DestinationAutocomplete
                    value={origin}
                    onChange={(raw) => setOrigin(raw)}
                    onSelect={(item, formatted) => setOrigin(formatted || item.name)}
                    placeholder="Origin city (e.g. Chennai, Delhi)"
                    showCategoryChips={false}
                    inputClassName="w-full pl-10 pr-8 py-3 rounded-xl border border-[#CBB89E]/60 bg-white/80 dark:bg-[#1D2421] text-sm text-[#171A18] dark:text-[#F6F3EB]"
                  />
                </div>
                <div className="text-xs space-y-1">
                  <span className="block">Destination</span>
                  <DestinationAutocomplete
                    value={city}
                    onChange={(raw, _formatted, item) => {
                      if (item) return;
                      setCity(raw);
                      setCoords(null);
                      setSelectedDestItem(null);
                      setSelectedDestCoords(null);
                      setPlaces(null);
                      setPhoto(null);
                      setRoute(null);
                      if (raw.trim().length >= 2) {
                        setWeatherLoading(true);
                      } else {
                        setWeather(null);
                      }
                    }}
                    onSelect={(item, formatted) => {
                      const nextLabel = formatted || item.name;
                      const nextCoords =
                        item?.latitude != null && item?.longitude != null
                          ? { latitude: item.latitude, longitude: item.longitude }
                          : null;
                      skipNextWeatherEffect.current = true;
                      setCity(nextLabel);
                      setCoords(null);
                      setSelectedDestItem(item);
                      setSelectedDestCoords(nextCoords);
                      setPlaces(null);
                      setPhoto(null);
                      setRoute(null);
                      fetchDestinationWeather({
                        queryCity: item.name || nextLabel,
                        queryCoords: nextCoords,
                      });
                    }}
                    placeholder="Destination (e.g. Munnar, Jaipur, Sikkim)"
                    inputClassName="w-full pl-10 pr-8 py-3 rounded-xl border border-[#CBB89E]/60 bg-white/80 dark:bg-[#1D2421] text-sm text-[#171A18] dark:text-[#F6F3EB]"
                  />
                </div>
              </div>
              {mode === 'studio' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      ['Departure', start, setStart, 'date'],
                      ['Return', end, setEnd, 'date'],
                      ['Days', days, setDays, 'number'],
                      ['Travellers', people, setPeople, 'number'],
                      ['Total budget ' + prefs.currency, budget, setBudget, 'number'],
                    ].map(([n, v, s, t]) => (
                      <label key={n} className="text-xs space-y-1">
                        {n}
                        <input
                          className={field}
                          type={t}
                          value={v}
                          onChange={(e) => s(e.target.value)}
                        />
                      </label>
                    ))}
                    <label className="text-xs space-y-1">
                      Pace
                      <select
                        className={field}
                        value={pace}
                        onChange={(e) => setPace(e.target.value)}
                      >
                        {['Relaxed', 'Balanced', 'Fast'].map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <label className="text-xs space-y-1">
                    Interests
                    <input
                      className={field}
                      value={interests}
                      onChange={(e) => setInterests(e.target.value)}
                    />
                  </label>
                  <label className="flex items-center gap-2 text-xs text-[#48504B] dark:text-[#D9D2C5] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeLiveQuotes}
                      onChange={(e) => setIncludeLiveQuotes(e.target.checked)}
                      className="accent-[#C7754E] rounded"
                    />
                    <span>
                      Fetch live SerpApi flight &amp; hotel quotes into journey budget (uses up to 2 free searches)
                    </span>
                  </label>
                  <button className={btn} disabled={!!busy || !user} onClick={generate}>
                    <Sparkles size={17} />{' '}
                    {busy === 'plan' ? 'Building your journey…' : 'Build my visual journey'}
                  </button>
                  {!user && (
                    <Link to="/login" className="block underline text-sm">
                      Sign in to generate and save a journey
                    </Link>
                  )}
                </>
              )}
              {mode === 'live' && (
                <>
                  <button className={btn} onClick={locate}>
                    <Navigation size={16} /> Use my location once
                  </button>
                  {coords && (
                    <button className="underline text-sm" onClick={() => setCoords(null)}>
                      Stop using location
                    </button>
                  )}
                  <p className="text-xs">
                    Location is optional, used for your search only, and not continuously tracked.{' '}
                    {localTime
                      ? `Destination time: ${localTime}.`
                      : 'Destination time available after weather lookup.'}
                  </p>
                </>
              )}
              <div className="flex flex-wrap gap-2">
                <select
                  className="rounded-lg border border-[#CBB89E]/60 p-2 text-sm dark:bg-[#1D2421]"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  <option value="attraction">Attractions</option>
                  <option value="hotel">Hotels</option>
                  <option value="restaurant">Restaurants</option>
                  <option value="destination">Places</option>
                </select>
                <button className={btn} disabled={!!busy} onClick={discover}>
                  {busy === 'discover'
                    ? 'Searching…'
                    : coords
                    ? 'Search nearby'
                    : 'Discover live places'}
                </button>
              </div>
              <button
                className="text-sm underline"
                disabled={!!busy || !user}
                onClick={() =>
                  work('route', async () => {
                    setRoute(
                      (await API.post('/live/route', { origin, destination: city })).data
                    );
                  })
                }
              >
                Check driving route (sign-in required)
              </button>
              {route && (
                <p className="text-sm">
                  {route.routes?.[0]
                    ? `${(route.routes[0].distanceMeters / 1000).toFixed(1)} km · ${Math.round(
                        parseFloat(route.routes[0].duration) / 60
                      )} min driving`
                    : 'No driving route returned'}{' '}
                  · Google Maps
                </p>
              )}
            </section>

            <section className={panel}>
              <div className="flex items-center justify-between gap-2">
                {label('Destination intelligence')}
                <DataStateBadge
                  state={photo ? 'live' : 'cached'}
                  label={photo ? 'Live · Unsplash' : 'Curated Media'}
                />
              </div>
              <div className="h-60 overflow-hidden rounded-2xl">
                {photo ? (
                  <Photo photo={photo} />
                ) : (
                  <DestinationImage
                    name={selectedDestItem?.name || city.split(',')[0].trim()}
                    climate={selectedDestItem?.climate || ''}
                    src={selectedDestItem?.image_url || ''}
                    priority
                  />
                )}
              </div>
              <h2 className="font-editorial text-3xl">{city || 'Choose a destination'}</h2>
              <LiveWeatherCard
                weather={weather}
                cityLabel={city}
                loading={weatherLoading}
                onRetry={() => fetchDestinationWeather()}
              />
              <div className="flex flex-wrap items-center gap-4 pt-1">
                <button
                  type="button"
                  onClick={() => navigate('/map', { state: { query: city } })}
                  className="text-[#142D27] dark:text-[#E3D7C5] hover:text-[#C7754E] text-sm font-semibold inline-flex gap-1.5 items-center"
                >
                  <MapIcon size={15} /> View in TripDNA Map
                </button>
                <a
                  href={directions(city)}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#C7754E] text-sm font-semibold inline-flex gap-1 items-center"
                >
                  Open Google Maps <ArrowUpRight size={16} />
                </a>
              </div>
            </section>
          </div>

          {places && (
            <section className={panel}>
              <h2 className="font-editorial text-3xl">Explore around you</h2>
              <PlaceCards data={places} />
            </section>
          )}

          {plan && (
            <section className={panel}>
              <div className="flex justify-between items-center flex-wrap gap-2">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[#C7754E] uppercase text-xs tracking-widest font-semibold">
                      Your journey
                    </span>
                    <DataStateBadge state="estimated" label="Suggested Schedule" />
                  </div>
                  <h2 className="font-editorial text-3xl">
                    {plan.origin} → {plan.destination}
                  </h2>
                </div>
                <span className="text-sm font-medium">
                  {plan.days.length} days · {plan.people} travellers ·{' '}
                  {formatMoney(plan.budget, plan.currency)} target
                </span>
              </div>
              {source(plan)}
              <p className="text-xs opacity-80">
                Suggested schedule; verify travel time, opening hours and reservations. No booking has been made.
              </p>
              <div className="flex gap-2 flex-wrap">
                {plan.days.map((d, i) => (
                  <button
                    key={i}
                    className={`px-4 py-2 border border-[#CBB89E]/60 rounded-full text-xs font-semibold transition-colors ${
                      i === activeDay ? 'bg-[#142D27] text-white border-[#142D27]' : ''
                    }`}
                    onClick={() => setActiveDay(i)}
                  >
                    Day {i + 1}
                  </button>
                ))}
              </div>
              <div className="space-y-3 border-l-2 border-[#C7754E]/40 pl-5">
                {plan.days[activeDay]?.activities.map((a, i) => (
                  <article key={i} className="editorial-card p-4 rounded-xl space-y-1">
                    <span className="text-xs text-[#C7754E] uppercase font-semibold">{a.period}</span>
                    <h3 className="font-editorial text-xl">{a.title}</h3>
                    <p className="text-sm opacity-80">{a.note}</p>
                    {a.maps_url && (
                      <a
                        className="underline text-xs text-[#C7754E]"
                        href={a.maps_url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Map and directions
                      </a>
                    )}
                  </article>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  className={btn}
                  disabled={!!busy}
                  onClick={() =>
                    work('save', async () => {
                      await API.post('/live/journey/save', plan);
                      refreshNotifications?.();
                      setNotice('Journey saved to My Trips.');
                    })
                  }
                >
                  Save to My Trips
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/map', { state: { query: plan.destination } })}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBB89E]/70 px-4 py-2.5 text-sm font-semibold hover:border-[#C7754E]"
                >
                  <MapIcon size={15} /> View Map
                </button>
                <button
                  type="button"
                  onClick={() =>
                    navigate('/itinerary', {
                      state: {
                        destination_name: plan.destination.split(',')[0].trim(),
                        num_days: plan.days.length,
                      },
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBB89E]/70 px-4 py-2.5 text-sm font-semibold hover:border-[#C7754E]"
                >
                  <Edit3 size={15} /> Edit Itinerary
                </button>
                <button className="underline text-sm" onClick={() => window.print()}>
                  Print / Save PDF
                </button>
              </div>
            </section>
          )}

          {plan?.intelligence && <JourneyIntelligencePanel intelligence={plan.intelligence} />}

          {(mode === 'studio' || (mode === 'discover' && initialCategory === 'hotel')) && (
            <HotelSearchPanel
              destination={city.split(',')[0].trim()}
              defaultCheckIn={start}
              defaultCheckOut={end}
              defaultAdults={people}
              onSelectHotelQuote={(h) => {
                setPinnedHotelQuote(h);
                setNotice(
                  `Pinned ${h.name} (₹${Number(h.total_inr || 0).toLocaleString('en-IN')} total) into AI Concierge context.`
                );
              }}
            />
          )}

          {mode === 'studio' && (
            <section className={panel}>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#CBB89E]/40 dark:border-[#CBB89E]/15 pb-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#C7754E]" />
                    <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C7754E]">
                      Interactive AI Concierge
                    </span>
                  </div>
                  <h2 className="font-editorial text-3xl font-semibold text-[#142D27] dark:text-[#F6F3EB]">
                    Ask TripDNA AI
                  </h2>
                  <p className="text-xs sm:text-sm text-[#48504B] dark:text-[#CBB89E] max-w-2xl">
                    Your travel brief above is shared automatically so you never need to repeat origin, destination, dates, group size, or budget. AI responses are estimates; live photos and weather are clearly badged.
                  </p>
                </div>

                {chat.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setChat([])}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBB89E]/60 px-3 py-2 text-xs font-semibold text-[#48504B] dark:text-[#CBB89E] hover:border-[#C7754E] hover:text-[#C7754E] transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear chat
                  </button>
                )}
              </div>

              {!user ? (
                <div className="rounded-2xl border border-[#CBB89E]/50 bg-[#EFEAE0]/50 dark:bg-[#142D27]/40 p-6 text-center space-y-3">
                  <p className="text-sm text-[#171A18] dark:text-[#F6F3EB]">
                    Sign in to ask TripDNA AI for visual itineraries, budget charts, and multi-turn refinements.
                  </p>
                  <Link to="/login" className={btn}>
                    Sign in to start chatting
                  </Link>
                </div>
              ) : (
                <>
                  <ChatMessageList
                    messages={chat}
                    busy={busy === 'chat'}
                    compact={false}
                    travelBrief={travelBrief}
                    maxHeightClass="max-h-[42rem]"
                    onRetry={handleRetryChat}
                    onUpdateStructuredPlan={handleUpdateStructuredPlan}
                    emptyState={
                      <div className="rounded-2xl border border-dashed border-[#CBB89E]/70 dark:border-[#CBB89E]/25 bg-[#F6F3EB]/60 dark:bg-[#142D27]/30 p-5 space-y-3">
                        <p className="text-sm text-[#48504B] dark:text-[#D9D2C5]">
                          Ask for a complete itinerary with expense chart, local food stops, or adjustments to your travel brief:
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {studioQuickPrompts.map((p) => (
                            <button
                              key={p}
                              type="button"
                              onClick={() => ask(null, p)}
                              className="rounded-full border border-[#CBB89E]/70 dark:border-[#CBB89E]/25 bg-[#FCFBF8] dark:bg-[#1D2421] px-3.5 py-2 text-xs font-medium text-[#142D27] dark:text-[#E3D7C5] hover:border-[#C7754E] hover:text-[#C7754E] transition-colors"
                            >
                              {p}
                            </button>
                          ))}
                        </div>
                      </div>
                    }
                  />

                  <form className="flex gap-2 pt-2" onSubmit={ask}>
                    <input
                      className={field}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Ask for a day-by-day plan, budget breakdown, or make day two more relaxed…"
                      disabled={busy === 'chat'}
                    />
                    <button
                      type="submit"
                      className={btn}
                      disabled={busy === 'chat' || !message.trim()}
                      aria-label="Send message"
                    >
                      <Send size={18} />
                      <span className="hidden sm:inline">Send</span>
                    </button>
                  </form>
                </>
              )}
            </section>
          )}

          {mode === 'live' && (
            <section className={panel}>
              <h2 className="font-editorial text-3xl">Trip wallet</h2>
              <p className="text-sm">
                Session-only expenses in {prefs.currency}. Individual items preserve their original currency. The total includes items in the currently selected currency only.
              </p>
              <div className="flex flex-wrap gap-2">
                <input
                  className={field + ' sm:w-1/3'}
                  placeholder="Expense name"
                  value={expenseName}
                  onChange={(e) => setExpenseName(e.target.value)}
                />
                <input
                  className={field + ' sm:w-1/3'}
                  type="number"
                  min="0"
                  placeholder="Amount"
                  value={expenseValue}
                  onChange={(e) => setExpenseValue(e.target.value)}
                />
                <button
                  className={btn}
                  onClick={() => {
                    if (expenseName.trim() && Number(expenseValue) > 0) {
                      setExpenses([
                        ...expenses,
                        { name: expenseName, amount: Number(expenseValue), currency: prefs.currency },
                      ]);
                      setExpenseName('');
                      setExpenseValue('');
                    }
                  }}
                >
                  Add
                </button>
              </div>
              {expenses.map((e, i) => (
                <div key={i} className="flex justify-between">
                  <span>{e.name}</span>
                  <span>
                    {formatMoney(e.amount, e.currency)}{' '}
                    <button
                      className="ml-2 underline"
                      onClick={() => setExpenses(expenses.filter((_, j) => j !== i))}
                    >
                      Remove
                    </button>
                  </span>
                </div>
              ))}
              <p className="font-semibold">
                Total:{' '}
                {formatMoney(
                  expenses
                    .filter((e) => e.currency === prefs.currency)
                    .reduce((s, e) => s + e.amount, 0),
                  prefs.currency
                )}{' '}
                in selected currency
              </p>
            </section>
          )}
        </>
      )}
    </div>
  );
}
