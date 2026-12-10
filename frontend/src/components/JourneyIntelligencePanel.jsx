import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plane, Train, Car, MapPin, Hotel, Compass, CloudSun, Wallet, ArrowUpRight, AlertCircle
} from 'lucide-react';
import DataStateBadge from './DataStateBadge';
import LiveWeatherCard from './LiveWeatherCard';
import MapComponent from './MapComponent';

/**
 * Shared Module 5 panel rendering live weather/places/photos separately from
 * catalog hubs and AI/heuristic transport & local cost estimates.
 */
export default function JourneyIntelligencePanel({ intelligence }) {
  const navigate = useNavigate();
  if (!intelligence) return null;

  const live = intelligence.live_data || {};
  const catalog = intelligence.catalog_data || {};
  const estimates = intelligence.estimates || {};
  const coords = intelligence.coordinates;

  const nearestAirport = catalog.nearest_airport;
  const originAirport = catalog.origin_airport;
  const railStations = catalog.nearby_railway_stations || [];
  const originStation = catalog.origin_station;
  const comparison = estimates.flight_vs_train || [];
  const onwardNotes = estimates.onward_road_notes || [];

  const hotels = live.hotels?.length ? live.hotels : catalog.hotels || [];
  const hotelsAreLive = Boolean(live.hotels?.length);
  const attractions = live.attractions?.length ? live.attractions : catalog.nearby_attractions || [];
  const attractionsAreLive = Boolean(live.attractions?.length);

  const mapMarkers = [];
  if (coords?.lat != null && coords?.lon != null) {
    mapMarkers.push({
      category: 'Destinations',
      lat: coords.lat,
      lng: coords.lon,
      title: intelligence.destination,
      subtitle: 'Destination Center',
    });
  }
  if (nearestAirport?.lat != null && nearestAirport?.lon != null) {
    mapMarkers.push({
      category: 'Airport',
      lat: nearestAirport.lat,
      lng: nearestAirport.lon,
      title: `${nearestAirport.city} (${nearestAirport.iata})`,
      subtitle: `${nearestAirport.name} · ${nearestAirport.distance_km ?? '?'} km`,
    });
  }
  railStations.slice(0, 2).forEach((st) => {
    if (st.lat != null && st.lon != null) {
      mapMarkers.push({
        category: 'Railhead',
        lat: st.lat,
        lng: st.lon,
        title: `${st.name} (${st.code})`,
        subtitle: `${st.city} · ${st.distance_km ?? '?'} km`,
      });
    }
  });

  return (
    <section className="editorial-panel rounded-3xl p-5 sm:p-7 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#CBB89E]/40 dark:border-[#CBB89E]/15 pb-4">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C7754E]">
            Transport & Local Intelligence
          </span>
          <h2 className="font-editorial text-3xl font-semibold">
            Getting Around {intelligence.destination}
          </h2>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {live.weather && <DataStateBadge state="live" label="Live Weather" />}
          {live.photo && <DataStateBadge state="live" label="Live Unsplash" />}
          {live.route && <DataStateBadge state="live" label="Live Google Route" />}
          <DataStateBadge state="cached" label="OurAirports & Rail Directory" />
          <DataStateBadge state="estimated" label="Estimated Transit" />
        </div>
      </div>

      {/* Live Weather + Local Transport Estimate Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-[#CBB89E]/45 bg-[#EFEAE0]/60 dark:bg-[#142D27]/50 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#C7754E] flex items-center gap-1">
              <CloudSun className="w-3.5 h-3.5" /> Weather
            </span>
          </div>
          <LiveWeatherCard
            compact
            weather={live.weather}
            cityLabel={intelligence.destination}
          />
        </div>

        <div className="rounded-2xl border border-[#CBB89E]/45 bg-[#EFEAE0]/60 dark:bg-[#142D27]/50 p-4 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#C7754E] flex items-center gap-1">
              <Plane className="w-3.5 h-3.5" /> Nearest Airport
            </span>
            <DataStateBadge state="cached" label="OurAirports" />
          </div>
          {nearestAirport ? (
            <>
              <p className="font-editorial text-xl font-semibold">
                {nearestAirport.city} ({nearestAirport.iata})
              </p>
              <p className="text-xs opacity-80">
                {nearestAirport.name} · ~{nearestAirport.distance_km} km
              </p>
              {live.route && (
                <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                  Live Road Route: {live.route.distance_km} km · ~{Math.round(live.route.duration_minutes / 60 * 10) / 10} hrs ({live.route.source})
                </p>
              )}
            </>
          ) : (
            <p className="text-xs opacity-80">Airport hub unavailable.</p>
          )}
        </div>

        <div className="rounded-2xl border border-[#CBB89E]/45 bg-[#EFEAE0]/60 dark:bg-[#142D27]/50 p-4 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#C7754E] flex items-center gap-1">
              <Wallet className="w-3.5 h-3.5" /> Local Transit Estimate
            </span>
            <DataStateBadge state="estimated" label="Estimate" />
          </div>
          <p className="font-editorial text-2xl font-semibold">
            ₹{Number(estimates.local_transport_total_inr || 0).toLocaleString('en-IN')}
          </p>
          <p className="text-xs opacity-80">
            ~₹{Number(estimates.local_transport_daily_inr || 0).toLocaleString('en-IN')}/day ·{' '}
            {estimates.local_transport_note}
          </p>
        </div>
      </div>

      {/* Onward Road Transfer Notice for Hill Stations / Non-Direct Hubs */}
      {onwardNotes.length > 0 && (
        <div className="rounded-2xl border border-[#C7754E]/50 bg-[#C7754E]/10 p-4 space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#9A4E2B] dark:text-[#E69F7D] flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4" /> Last-Mile & Onward Road Journey Required
          </p>
          {onwardNotes.map((note, idx) => (
            <p key={idx} className="text-xs sm:text-sm leading-relaxed">
              {note}
            </p>
          ))}
        </div>
      )}

      {/* Flight vs. Train vs. Road Comparison */}
      {comparison.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-editorial text-2xl font-semibold">
              Flight vs. Train Comparison
            </h3>
            <DataStateBadge state="estimated" label="Duration Estimates" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {comparison.map((item, idx) => (
              <article
                key={idx}
                className={`editorial-card rounded-2xl p-4 space-y-2 border ${
                  item.recommended ? 'border-[#C7754E]' : 'border-[#CBB89E]/45'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm flex items-center gap-1.5">
                    {item.mode.includes('Flight') ? (
                      <Plane className="w-4 h-4 text-[#C7754E]" />
                    ) : item.mode.includes('Train') ? (
                      <Train className="w-4 h-4 text-[#C7754E]" />
                    ) : (
                      <Car className="w-4 h-4 text-[#C7754E]" />
                    )}
                    {item.mode}
                  </span>
                  {item.recommended && (
                    <span className="px-2 py-0.5 rounded-full bg-[#142D27] text-[#F6F3EB] text-[10px] font-semibold">
                      Suggested
                    </span>
                  )}
                </div>
                <p className="font-editorial text-2xl font-semibold">
                  ~{item.estimated_duration_hrs} hrs
                </p>
                <p className="text-xs font-mono opacity-80">{item.hub_summary}</p>
                <p className="text-xs opacity-75">{item.note}</p>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* Retrieved SerpApi Flight & Hotel Budget Comparison (Strictly Separated from AI Estimates) */}
      {(live.live_budget_summary || (live.serpapi_flights?.length > 0) || (live.serpapi_hotels?.length > 0)) && (
        <div className="rounded-2xl border border-[#1E3B2B]/25 bg-[#EFEAE0]/70 dark:bg-[#142D27]/60 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-editorial text-2xl font-semibold">
              Retrieved Travel &amp; Stay Quotes
            </h3>
            <div className="flex flex-wrap gap-1.5">
              <DataStateBadge state="live" label="Live · SerpApi" />
              <DataStateBadge state="estimated" label="Local Transit · Estimate" />
            </div>
          </div>

          {live.live_budget_summary && (
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              <div className="rounded-xl bg-white/80 dark:bg-[#171A18]/70 p-3 border border-[#CBB89E]/40">
                <span className="uppercase text-[10px] opacity-70 block">Lowest Flight Quote</span>
                <span className="font-bold text-base">
                  {live.live_budget_summary.retrieved_flight_inr != null
                    ? `₹${Number(live.live_budget_summary.retrieved_flight_inr).toLocaleString('en-IN')}`
                    : 'Not retrieved'}
                </span>
              </div>
              <div className="rounded-xl bg-white/80 dark:bg-[#171A18]/70 p-3 border border-[#CBB89E]/40">
                <span className="uppercase text-[10px] opacity-70 block">Lowest Stay Total</span>
                <span className="font-bold text-base">
                  {live.live_budget_summary.retrieved_hotel_total_inr != null
                    ? `₹${Number(live.live_budget_summary.retrieved_hotel_total_inr).toLocaleString('en-IN')}`
                    : 'Not retrieved'}
                </span>
              </div>
              <div className="rounded-xl bg-white/80 dark:bg-[#171A18]/70 p-3 border border-[#CBB89E]/40">
                <span className="uppercase text-[10px] opacity-70 block">Local Transit (Est.)</span>
                <span className="font-bold text-base">
                  ₹{Number(live.live_budget_summary.estimated_local_transport_inr || 0).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="rounded-xl bg-[#142D27] text-[#F6F3EB] p-3">
                <span className="uppercase text-[10px] text-[#CBB89E] block">Combined Total</span>
                <span className="font-bold text-base">
                  ₹{Number(live.live_budget_summary.combined_known_and_estimated_inr || 0).toLocaleString('en-IN')}
                </span>
              </div>
            </div>
          )}

          {live.live_budget_summary?.note && (
            <p className="text-[11px] opacity-80">{live.live_budget_summary.note}</p>
          )}

          {live.serpapi_hotels?.length > 0 && (
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
              {live.serpapi_hotels.map((sh) => (
                <div key={sh.id} className="rounded-xl bg-white/80 dark:bg-[#171A18]/70 p-3 border border-[#CBB89E]/40 space-y-1">
                  <p className="font-semibold truncate">{sh.name}</p>
                  <p className="text-[#C7754E] font-bold">
                    {sh.nightly_inr != null ? `₹${Number(sh.nightly_inr).toLocaleString('en-IN')}/night` : 'Rate N/A'}
                  </p>
                  {sh.rating != null && <p className="opacity-75">★ {sh.rating}</p>}
                  {sh.booking_url && (
                    <a href={sh.booking_url} target="_blank" rel="noopener noreferrer" className="text-[#C7754E] underline inline-flex items-center gap-0.5">
                      View stay <ArrowUpRight className="w-3 h-3" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Railheads + Direct Booking / Comparison Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        {railStations.length > 0 && (
          <div className="text-xs text-[#48504B] dark:text-[#CBB89E]">
            <strong className="text-[#142D27] dark:text-[#F6F3EB]">Nearby Railheads:</strong>{' '}
            {railStations
              .map((s) => `${s.name} (${s.code}, ~${s.distance_km} km)`)
              .join(' · ')}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {nearestAirport && (
            <button
              type="button"
              onClick={() =>
                navigate('/flights', {
                  state: {
                    originIata: originAirport?.iata || 'DEL',
                    originCity: originAirport?.city || 'New Delhi',
                    destIata: nearestAirport.iata,
                    destCity: nearestAirport.city,
                  },
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] px-4 py-2 text-xs font-semibold transition-colors"
            >
              <Plane className="w-3.5 h-3.5" /> Check Flights ({nearestAirport.iata})
            </button>
          )}
          {railStations[0] && (
            <button
              type="button"
              onClick={() =>
                navigate('/trains', {
                  state: {
                    originCode: originStation?.code || 'NDLS',
                    originName: originStation?.name || 'New Delhi Railway Station',
                    originCity: originStation?.city || 'New Delhi',
                    destCode: railStations[0].code,
                    destName: railStations[0].name,
                    destCity: railStations[0].city,
                  },
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBB89E]/70 px-4 py-2 text-xs font-semibold hover:border-[#C7754E] transition-colors"
            >
              <Train className="w-3.5 h-3.5" /> Check Trains ({railStations[0].code})
            </button>
          )}
        </div>
      </div>

      {/* Interactive Map + Nearby Attractions & Hotels */}
      {coords?.lat != null && coords?.lon != null && (
        <MapComponent
          center={[coords.lat, coords.lon]}
          zoom={10}
          height="260px"
          markers={mapMarkers}
          showRadius={true}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Nearby Attractions */}
        {attractions.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-2xl font-semibold flex items-center gap-2">
                <Compass className="w-4 h-4 text-[#C7754E]" /> Nearby Attractions
              </h3>
              <DataStateBadge
                state={attractionsAreLive ? 'live' : 'cached'}
                label={attractionsAreLive ? 'Live · Google Maps' : 'Catalog'}
              />
            </div>
            <div className="grid sm:grid-cols-2 gap-2.5">
              {attractions.map((a, idx) =>
                typeof a === 'string' ? (
                  <div
                    key={idx}
                    className="rounded-xl border border-[#CBB89E]/45 p-3 text-xs font-medium flex items-center gap-2"
                  >
                    <MapPin className="w-3.5 h-3.5 text-[#C7754E] shrink-0" />
                    <span>{a}</span>
                  </div>
                ) : (
                  <a
                    key={a.id || idx}
                    href={a.maps_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-xl border border-[#CBB89E]/45 p-3 text-xs space-y-1 hover:border-[#C7754E]"
                  >
                    <p className="font-semibold flex items-center justify-between gap-1">
                      <span>{a.name}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-[#C7754E] shrink-0" />
                    </p>
                    <p className="opacity-75 truncate">{a.address}</p>
                  </a>
                )
              )}
            </div>
          </div>
        )}

        {/* Hotel Recommendations */}
        {hotels.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-2xl font-semibold flex items-center gap-2">
                <Hotel className="w-4 h-4 text-[#C7754E]" /> Stay Suggestions
              </h3>
              <DataStateBadge
                state={hotelsAreLive ? 'live' : 'cached'}
                label={hotelsAreLive ? 'Live · Google Maps' : 'Catalog Stays'}
              />
            </div>
            <div className="grid sm:grid-cols-2 gap-2.5">
              {hotels.map((h, idx) => (
                <div
                  key={h.id || idx}
                  className="rounded-xl border border-[#CBB89E]/45 p-3 text-xs space-y-1"
                >
                  <p className="font-semibold">{h.name}</p>
                  {h.address ? (
                    <p className="opacity-75 truncate">{h.address}</p>
                  ) : (
                    <p className="opacity-75">
                      {(h.facilities || []).slice(0, 3).join(' · ')}
                    </p>
                  )}
                  {h.maps_url && (
                    <a
                      href={h.maps_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#C7754E] font-semibold inline-flex items-center gap-1"
                    >
                      View on Maps <ArrowUpRight className="w-3 h-3" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
