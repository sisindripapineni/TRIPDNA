import React, { useCallback } from 'react';
import { Plane, MapPin } from 'lucide-react';
import API from '../services/api';
import SmartAutocomplete from './SmartAutocomplete';

/**
 * Searchable airport autocomplete powered by SmartAutocomplete & OurAirports.
 * Separates selected airport object from live search text and avoids searching formatted labels.
 */
export default function AirportAutocomplete({
  label,
  value,
  onSelect,
  onClear,
  placeholder = 'City, airport name, or IATA (e.g. Delhi, DEL)',
  id,
}) {
  const selectedLabel = value?.iata
    ? value.city
      ? `${value.city} (${value.iata})`
      : value.iata
    : '';

  const fetchAirports = useCallback(async (q, { signal }) => {
    const res = await API.get('/live/airports/search', {
      params: { q: (q || '').trim(), limit: 10 },
      signal,
    });
    const primary = (res.data?.airports || []).map((a) => ({ ...a, _group: 'primary' }));
    const nearby = (res.data?.nearby || [])
      .filter((n) => !primary.some((a) => a.iata === n.iata))
      .map((n) => ({ ...n, _group: 'nearby' }));
    return { items: [...primary, ...nearby], source: res.data?.source };
  }, []);

  return (
    <SmartAutocomplete
      id={id}
      label={label}
      selectedLabel={selectedLabel}
      onSelect={(ap) => onSelect?.(ap)}
      onClear={onClear}
      fetchResults={fetchAirports}
      getItems={(data) => data?.items || []}
      getOptionKey={(ap, idx) => `${ap._group || 'p'}-${ap.iata}-${idx}`}
      icon={Plane}
      placeholder={placeholder}
      loadingMessage="Searching airports…"
      emptyMessage="No matching airport found. Try a city name, alternate spelling, or 3-letter IATA code."
      renderOption={(ap) => (
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-semibold truncate">
              {ap._group === 'nearby' && (
                <MapPin className="w-3 h-3 inline mr-1 text-[#C7754E]" />
              )}
              {ap.city}, {ap.state || ap.country}
              {ap._group === 'nearby' && ap.distance_km != null ? ` · ${ap.distance_km} km away` : ''}
            </p>
            <p className="text-[11px] opacity-75 truncate">
              {ap._group === 'nearby' ? 'Nearby airport · ' : ''}
              {ap.name}
            </p>
          </div>
          <span className="px-2 py-0.5 rounded-md bg-[#C7754E]/15 text-[#C7754E] font-mono text-xs font-bold shrink-0">
            {ap.iata}
          </span>
        </div>
      )}
      renderFooter={() => (
        <p className="px-3 pt-1.5 pb-1 text-[10px] text-[#6C746F] dark:text-[#9E998E] border-t border-[#CBB89E]/30">
          Airport directory via OurAirports (Public Domain)
        </p>
      )}
    />
  );
}
