import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import MapComponent from '../components/MapComponent';
import DataStateBadge, { DataStatePanel } from '../components/DataStateBadge';
import PageTransition from '../components/PageTransition';
import { useLocalization } from '../context/LocalizationContext';
import API from '../services/api';
import { Search, MapPin } from 'lucide-react';

const MapPage = () => {
  const location = useLocation();
  const { formatMoney } = useLocalization();
  const focusDest = location.state?.focusDestination || null;

  const [destinations, setDestinations] = useState([]);
  const [activeCategory, setActiveCategory] = useState('All');
  const [errorState, setErrorState] = useState(false);

  const initialQuery = location.state?.query || '';
  const [mapCenter, setMapCenter] = useState(
    focusDest ? [focusDest.latitude, focusDest.longitude] : [20.5937, 78.9629]
  );
  const [mapZoom, setMapZoom] = useState(focusDest ? 10 : 3);
  const [geocodeQuery, setGeocodeQuery] = useState(initialQuery);
  const [geocodeResult, setGeocodeResult] = useState(null);
  const [geocoding, setGeocoding] = useState(false);

  useEffect(() => {
    fetchMarkers();
  }, []);

  useEffect(() => {
    if (!focusDest && initialQuery) {
      setGeocoding(true);
      API.get(`/places/geocode?city=${encodeURIComponent(initialQuery)}`)
        .then((res) => {
          setGeocodeResult(res.data);
          if (res.data && (res.data.lat !== 0 || res.data.lon !== 0)) {
            setMapCenter([res.data.lat, res.data.lon]);
            setMapZoom(11);
          }
        })
        .catch(() => {
          setGeocodeResult({ name: initialQuery, source: 'unavailable' });
        })
        .finally(() => setGeocoding(false));
    }
  }, [initialQuery]);

  const fetchMarkers = async () => {
    setErrorState(false);
    try {
      const res = await API.get('/destinations?limit=30');
      const list = res.data.destinations || [];
      if (focusDest && !list.some((d) => d.id === focusDest.id)) {
        list.unshift(focusDest);
      }
      setDestinations(list);
    } catch (e) {
      console.error(e);
      setErrorState(true);
    }
  };

  const handleGeocode = async (e) => {
    e.preventDefault();
    if (!geocodeQuery.trim()) return;
    setGeocoding(true);
    try {
      const res = await API.get(`/places/geocode?city=${encodeURIComponent(geocodeQuery.trim())}`);
      setGeocodeResult(res.data);
      if (res.data && (res.data.lat !== 0 || res.data.lon !== 0)) {
        setMapCenter([res.data.lat, res.data.lon]);
        setMapZoom(11);
      }
    } catch {
      setGeocodeResult({ name: geocodeQuery, source: 'unavailable' });
    } finally {
      setGeocoding(false);
    }
  };

  const allMarkers = [];

  destinations.forEach((d) => {
    allMarkers.push({
      category: 'Destinations',
      lat: d.latitude,
      lng: d.longitude,
      title: d.name,
      subtitle: `${d.country} • ${d.climate} • ${formatMoney(d.avg_cost, d.base_currency || 'USD')}/day`,
      image: d.image_url,
      price: null,
    });

    // Catalog attractions lack confirmed coordinates: never fabricate map pins.

  });

  if (geocodeResult && (geocodeResult.lat !== 0 || geocodeResult.lon !== 0)) {
    allMarkers.unshift({
      category: 'Destinations',
      lat: geocodeResult.lat,
      lng: geocodeResult.lon,
      title: geocodeResult.name,
      subtitle: geocodeResult.display_name || 'Geocoded Location',
      price: null,
    });
  }

  const filteredMarkers =
    activeCategory === 'All'
      ? allMarkers
      : allMarkers.filter((m) => m.category === activeCategory);

  return (
    <PageTransition className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-5 border-b border-[#CBB89E]/45 dark:border-[#CBB89E]/15 pb-5">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C7754E]">
              Interactive Atlas
            </span>
            <DataStateBadge state={errorState ? 'unavailable' : 'cached'} label={`${filteredMarkers.length} Pins`} />
          </div>
          <h1 className="font-editorial text-4xl sm:text-5xl font-semibold leading-tight text-[#171A18] dark:text-[#F6F3EB]">
            Global Travel Map
          </h1>
          <p className="text-xs sm:text-sm text-[#48504B] dark:text-[#CBB89E]">
            Explore destinations, accommodations, dining venues, and landmarks across the world.
          </p>
        </div>

        <form onSubmit={handleGeocode} className="flex gap-2 w-full lg:w-auto">
          <div className="relative flex-1 lg:w-64">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#C7754E]" />
            <input
              type="text"
              value={geocodeQuery}
              onChange={(e) => setGeocodeQuery(e.target.value)}
              placeholder="Center map on any city..."
              aria-label="Center map on city"
              className="w-full pl-10 pr-3 py-2.5 rounded-full editorial-input text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={geocoding}
            className="px-4 py-2.5 rounded-full bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] text-xs font-semibold transition-colors"
          >
            {geocoding ? 'Locating...' : 'Locate'}
          </button>
        </form>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {['All', 'Destinations', 'Hotels', 'Restaurants', 'Landmarks'].map((cat) => {
            const count =
              cat === 'All' ? allMarkers.length : allMarkers.filter((m) => m.category === cat).length;
            const active = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`px-4 py-2 rounded-full text-xs font-semibold border transition-all flex items-center gap-2 ${
                  active
                    ? 'bg-[#142D27] text-[#F6F3EB] border-[#142D27] dark:bg-[#C7754E] dark:border-[#C7754E]'
                    : 'editorial-card text-[#48504B] dark:text-[#D9D2C5]'
                }`}
              >
                <span>{cat}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] ${
                    active
                      ? 'bg-[#F6F3EB]/15 text-[#F6F3EB]'
                      : 'bg-[#EFEAE0] dark:bg-[#142D27] text-[#142D27] dark:text-[#CBB89E]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {geocodeResult && (
          <div className="flex items-center gap-2 text-xs">
            <MapPin className="w-3.5 h-3.5 text-[#C7754E]" />
            <span>{geocodeResult.display_name || geocodeResult.name}</span>
            <DataStateBadge
              state={geocodeResult.source === 'openstreetmap_live' ? 'live' : 'unavailable'}
            />
          </div>
        )}
      </div>

      {errorState ? (
        <DataStatePanel
          state="unavailable"
          title="Map locations unavailable"
          message="Could not load destination coordinates right now."
        />
      ) : (
        <MapComponent
          center={mapCenter}
          zoom={mapZoom}
          height="580px"
          markers={filteredMarkers}
          showRadius={Boolean(focusDest || geocodeResult)}
        />
      )}
    </PageTransition>
  );
};

export default MapPage;
