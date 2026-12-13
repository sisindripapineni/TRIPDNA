import React, { useState, useCallback } from 'react';
import { Search, MapPin, Clock, Navigation, Compass } from 'lucide-react';
import API from '../services/api';
import { useLocalization } from '../context/LocalizationContext';
import DataStateBadge from './DataStateBadge';
import SmartAutocomplete from './SmartAutocomplete';

const RECENT_KEY = 'tripdna_recent_searches';

export function loadRecentSearches() {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.slice(0, 5) : [];
  } catch {
    return [];
  }
}

export function saveRecentSearch(item) {
  if (!item?.name) return;
  try {
    const current = loadRecentSearches().filter(
      (x) => x.name.toLowerCase() !== item.name.toLowerCase()
    );
    const next = [
      {
        name: item.name,
        state: item.state || null,
        country: item.country || 'India',
        category: item.category || 'Destination',
      },
      ...current,
    ].slice(0, 5);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

const CATEGORY_QUICK_FILTERS = [
  '',
  'Hill Station',
  'Beach',
  'Historical Monument',
  'Temple & Pilgrimage',
  'Wildlife & National Park',
  'Waterfall',
];

/**
 * Universal Smart Destination Autocomplete built on SmartAutocomplete.
 * Used across Explore, AI Studio, Itinerary Planner, Home, Compare, Travel DNA & Chatbot.
 */
export default function DestinationAutocomplete({
  value = '',
  onChange,
  onSelect,
  placeholder = 'Search city, state, attraction, or category (e.g. Munnar, Bangalore, Bombay)...',
  ariaLabel = 'Search destinations',
  className = '',
  inputClassName = '',
  showCategoryChips = true,
  allowNearMe = true,
  scope: explicitScope,
}) {
  const { prefs } = useLocalization();
  const scope = explicitScope || (prefs.countryCode === 'IN' ? 'india_first' : 'worldwide');

  const [categoryFilter, setCategoryFilter] = useState('');
  const [recent, setRecent] = useState(() => loadRecentSearches());
  const [coords, setCoords] = useState(null);

  const fetchDestinations = useCallback(
    async (q, { signal }) => {
      const res = await API.get('/destinations/autocomplete', {
        params: {
          q: (q || '').trim(),
          scope,
          category: categoryFilter,
          limit: 10,
          ...(coords ? { lat: coords.lat, lon: coords.lon } : {}),
        },
        signal,
      });
      const nearbyItems = (res.data?.nearby || []).map((n) => ({ ...n, _group: 'nearby' }));
      const mainItems = (res.data?.suggestions || []).map((s) => ({ ...s, _group: 'main' }));
      return {
        items: [...nearbyItems, ...mainItems],
        hasQuery: Boolean((q || '').trim()),
      };
    },
    [scope, categoryFilter, coords]
  );

  const handleChoose = (item) => {
    saveRecentSearch(item);
    setRecent(loadRecentSearches());
    const formatted =
      item.state && item.country === 'India'
        ? `${item.name}, ${item.state}, India`
        : item.name;
    onChange?.(item.name, formatted, item);
    onSelect?.(item, formatted);
  };

  const requestNearby = async () => {
    const { getNativeCurrentPosition } = await import('../services/nativeAndroid');
    const pos = await getNativeCurrentPosition({ timeout: 8000, maximumAge: 60000 });
    if (pos?.ok) {
      setCoords({ lat: pos.lat, lon: pos.lon });
    }
  };

  return (
    <SmartAutocomplete
      freeTextValue={value}
      onFreeTextChange={(raw) => onChange?.(raw, raw, null)}
      onSelect={handleChoose}
      onClear={() => onChange?.('', '', null)}
      fetchResults={fetchDestinations}
      getItems={(data) => data?.items || []}
      getOptionKey={(item, idx) => `${item._group || 'm'}-${item.source}-${item.id || idx}`}
      icon={Search}
      placeholder={placeholder}
      ariaLabel={ariaLabel}
      className={className}
      inputClassName={inputClassName}
      loadingMessage="Searching destinations…"
      emptyMessage="No exact match found. Try another spelling or clear filters."
      debounceMs={220}
      deps={[scope, categoryFilter, coords]}
      renderHeader={({ choose }) => (
        <div className="space-y-2">
          {(showCategoryChips || allowNearMe) && (
            <div className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-[#CBB89E]/35 dark:border-[#CBB89E]/15">
              {showCategoryChips &&
                CATEGORY_QUICK_FILTERS.map((cat) => (
                  <button
                    key={cat || 'all'}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                      categoryFilter === cat
                        ? 'bg-[#142D27] text-[#F6F3EB] dark:bg-[#C7754E]'
                        : 'bg-[#EFEAE0] dark:bg-[#142D27]/70 text-[#48504B] dark:text-[#CBB89E] hover:border-[#C7754E]'
                    }`}
                  >
                    {cat || 'All'}
                  </button>
                ))}
              {allowNearMe && (
                <button
                  type="button"
                  onClick={requestNearby}
                  className="ml-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#C7754E]/15 text-[#9A4E2B] dark:text-[#E69F7D] hover:bg-[#C7754E]/25"
                >
                  <Navigation className="w-3 h-3" /> Near me
                </button>
              )}
            </div>
          )}

          {!value.trim() && recent.length > 0 && (
            <div className="space-y-1 pb-1">
              <p className="px-2 text-[10px] font-semibold uppercase tracking-widest text-[#6C746F] dark:text-[#CBB89E] flex items-center gap-1">
                <Clock className="w-3 h-3 text-[#C7754E]" /> Recent Searches
              </p>
              <div className="flex flex-wrap gap-1.5 px-1">
                {recent.map((item) => (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => choose(item)}
                    className="px-2.5 py-1 rounded-full border border-[#CBB89E]/55 bg-[#F6F3EB] dark:bg-[#142D27]/60 text-xs font-medium hover:border-[#C7754E]"
                  >
                    {item.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <p className="px-2 text-[10px] font-semibold uppercase tracking-widest text-[#6C746F] dark:text-[#CBB89E] flex items-center gap-1">
            <Compass className="w-3 h-3 text-[#C7754E]" />
            {value.trim() ? 'Matching Destinations & Attractions' : 'Popular Destinations'}
          </p>
        </div>
      )}
      renderOption={(item) => {
        const isLive = item.source === 'google_places';
        return (
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-start gap-2.5 min-w-0">
              {item._group === 'nearby' ? (
                <Navigation className="w-3.5 h-3.5 text-[#C7754E] mt-1 shrink-0" />
              ) : (
                <MapPin className="w-3.5 h-3.5 text-[#C7754E] mt-1 shrink-0" />
              )}
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-semibold truncate">{item.name}</p>
                <p className="text-[11px] opacity-75 truncate">
                  {item.state ? `${item.state}, ` : ''}
                  {item.country || item.match_reason}
                  {item.district && item.district !== item.name ? ` · ${item.district}` : ''}
                  {item._group === 'nearby' && item.distance_km != null
                    ? ` · ${item.distance_km} km away`
                    : ''}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#EFEAE0] dark:bg-[#142D27] text-[#142D27] dark:text-[#CBB89E]">
                {item.category || 'Destination'}
              </span>
              {isLive && <DataStateBadge state="live" label="Places" />}
            </div>
          </div>
        );
      }}
    />
  );
}
