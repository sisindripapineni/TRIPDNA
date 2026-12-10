import React, { useCallback } from 'react';
import { Train } from 'lucide-react';
import API from '../services/api';
import SmartAutocomplete from './SmartAutocomplete';

/**
 * Searchable Indian Railways station autocomplete powered by SmartAutocomplete.
 * Supports city names, multi-station metro hubs, aliases, typos, and station codes.
 */
export default function StationAutocomplete({
  label,
  value,
  onSelect,
  onClear,
  placeholder = 'City, station name, or code (e.g. Delhi, NDLS, CSMT)',
  id,
}) {
  const selectedLabel = value?.code
    ? value.name
      ? `${value.city} · ${value.name} (${value.code})`
      : value.code
    : '';

  const fetchStations = useCallback(async (q, { signal }) => {
    const res = await API.get('/live/rail/stations', {
      params: { q: (q || '').trim(), limit: 14 },
      signal,
    });
    return { items: res.data?.stations || [], source: res.data?.source };
  }, []);

  return (
    <SmartAutocomplete
      id={id}
      label={label}
      selectedLabel={selectedLabel}
      onSelect={(st) => onSelect?.(st)}
      onClear={onClear}
      fetchResults={fetchStations}
      getItems={(data) => data?.items || []}
      getOptionKey={(st) => st.code}
      icon={Train}
      placeholder={placeholder}
      loadingMessage="Searching Indian railway stations…"
      emptyMessage="No matching station found. Try a city name, alternate spelling, or code like NDLS, CSMT, SBC, MAS."
      renderOption={(st) => (
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-semibold truncate">{st.name}</p>
            <p className="text-[11px] opacity-75 truncate">
              {st.city}, {st.state} · Zone {st.zone}
              {st.metro ? ' · Metro Hub' : ''}
            </p>
          </div>
          <span className="px-2 py-0.5 rounded-md bg-[#C7754E]/15 text-[#C7754E] font-mono text-xs font-bold shrink-0">
            {st.code}
          </span>
        </div>
      )}
      renderFooter={() => (
        <p className="px-3 pt-1.5 pb-1 text-[10px] text-[#6C746F] dark:text-[#9E998E] border-t border-[#CBB89E]/30">
          Open Indian Railways Station Directory
        </p>
      )}
    />
  );
}
