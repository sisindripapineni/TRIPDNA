import React from 'react';
import {
  Cloud,
  Droplets,
  Wind,
  Thermometer,
  RefreshCw,
  AlertTriangle,
  MapPin,
  Clock,
} from 'lucide-react';
import DataStateBadge from './DataStateBadge';

const ERROR_COPY = {
  invalid_location: {
    title: 'Location not recognized',
    fallback: 'Could not resolve coordinates for this destination.',
  },
  quota_exceeded: {
    title: 'Weather API quota reached',
    fallback: 'OpenWeather rate limit or quota exceeded. Please try again shortly.',
  },
  network_error: {
    title: 'Weather service unreachable',
    fallback: 'Network error while fetching live weather data.',
  },
  not_configured: {
    title: 'Weather provider not configured',
    fallback: 'OpenWeather API key is not configured on the backend.',
  },
  unavailable: {
    title: 'Weather unavailable',
    fallback: 'Live weather data is currently unavailable for this destination.',
  },
};

function formatUpdatedTime(weather) {
  if (!weather) return '';
  const ts = weather.fetched_at;
  if (ts) {
    try {
      const d = new Date(ts);
      if (!Number.isNaN(d.getTime())) {
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      }
    } catch {
      // ignore formatting failure
    }
  }
  return '';
}

export default function LiveWeatherCard({
  weather,
  cityLabel = '',
  loading = false,
  onRetry = null,
  compact = false,
  dark = false,
}) {
  const cardSurface = dark
    ? 'bg-[#171A18]/90 text-[#F6F3EB] border-[#CBB89E]/25'
    : 'bg-[#F6F3EB]/80 text-[#171A18] border-[#1E3B2B]/15';

  const mutedText = dark ? 'text-[#CBB89E]' : 'text-[#5C665E]';

  if (loading) {
    return (
      <div className={`rounded-2xl border p-4 animate-pulse ${cardSurface}`}>
        <div className="flex items-center justify-between">
          <div className="h-4 w-32 rounded bg-[#1E3B2B]/15" />
          <div className="h-4 w-16 rounded-full bg-[#1E3B2B]/15" />
        </div>
        <div className="mt-3 h-7 w-24 rounded bg-[#1E3B2B]/15" />
        <div className="mt-2 h-3 w-48 rounded bg-[#1E3B2B]/10" />
      </div>
    );
  }

  if (!weather) {
    return (
      <div className={`rounded-2xl border p-4 text-xs ${cardSurface}`}>
        <div className="flex items-center justify-between gap-2">
          <span className={`flex items-center gap-1.5 ${mutedText}`}>
            <Cloud className="w-4 h-4" />
            Select or enter a destination to load live weather.
          </span>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="px-2.5 py-1 rounded-full text-[11px] font-medium border border-current/20 hover:bg-[#1E3B2B]/10"
            >
              Fetch
            </button>
          )}
        </div>
      </div>
    );
  }

  if (weather.status !== 'live') {
    const errType = weather.error_type || 'unavailable';
    const meta = ERROR_COPY[errType] || ERROR_COPY.unavailable;
    const message = weather.error || weather.description || meta.fallback;
    return (
      <div
        className={`rounded-2xl border p-4 text-xs ${
          dark
            ? 'bg-[#2C1A15] text-[#F6F3EB] border-[#C7754E]/40'
            : 'bg-[#C7754E]/10 text-[#171A18] border-[#C7754E]/30'
        }`}
        data-weather-error={errType}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-[#C7754E]">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{meta.title}</span>
              <DataStateBadge state="unavailable" label={errType.replace('_', ' ')} />
            </div>
            <p className={mutedText}>{message}</p>
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border border-[#C7754E]/40 text-[#C7754E] hover:bg-[#C7754E]/15 shrink-0"
            >
              <RefreshCw className="w-3 h-3" /> Retry
            </button>
          )}
        </div>
      </div>
    );
  }

  const updatedLabel = formatUpdatedTime(weather);
  const displayPlace = weather.location_name || cityLabel || 'Selected destination';
  const feelsLike =
    typeof weather.feels_like_c === 'number' ? weather.feels_like_c : weather.temp_c;

  return (
    <div className={`rounded-2xl border ${compact ? 'p-3' : 'p-4'} ${cardSurface}`}>
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 min-w-0">
          <MapPin className="w-3.5 h-3.5 text-[#C7754E] shrink-0" />
          <span className="text-xs font-semibold truncate">{displayPlace}</span>
        </div>
        <DataStateBadge
          state={weather.cached ? 'cached' : 'live'}
          label={weather.cached ? 'Live · Cached' : 'Live · OpenWeather'}
        />
      </div>

      <div className="mt-2 flex items-baseline justify-between gap-3 flex-wrap">
        <div className="flex items-baseline gap-2">
          <span className={`${compact ? 'text-xl' : 'text-2xl'} font-editorial font-semibold`}>
            {weather.temp_c}°C
          </span>
          <span className={`text-xs capitalize ${mutedText}`}>
            {weather.description || weather.condition}
          </span>
        </div>
        <span className={`text-xs flex items-center gap-1 ${mutedText}`}>
          <Thermometer className="w-3 h-3 text-[#C7754E]" />
          Feels like {feelsLike}°C
        </span>
      </div>

      <div
        className={`mt-2.5 pt-2 border-t ${
          dark ? 'border-[#CBB89E]/15' : 'border-[#1E3B2B]/10'
        } flex items-center justify-between gap-3 flex-wrap text-[11px] ${mutedText}`}
      >
        <div className="flex items-center gap-3">
          {typeof weather.humidity === 'number' && (
            <span className="flex items-center gap-1">
              <Droplets className="w-3 h-3" /> {weather.humidity}% humidity
            </span>
          )}
          {typeof weather.wind_kmh === 'number' && (
            <span className="flex items-center gap-1">
              <Wind className="w-3 h-3" /> {weather.wind_kmh} km/h wind
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {updatedLabel && (
            <span className="flex items-center gap-1" title={weather.fetched_at || ''}>
              <Clock className="w-3 h-3" /> Updated {updatedLabel}
            </span>
          )}
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              aria-label="Refresh weather"
              className="hover:opacity-80"
              title="Refresh live weather"
            >
              <RefreshCw className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
