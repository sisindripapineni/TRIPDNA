import React, { useState, useEffect } from 'react';
import MapComponent from '../components/MapComponent';
import API from '../services/api';
import { MapPin, Hotel, Utensils, Shield, Compass, Landmark } from 'lucide-react';

const MapPage = () => {
  const [destinations, setDestinations] = useState([]);
  const [activeCategory, setActiveCategory] = useState('All');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchMarkers();
  }, []);

  const fetchMarkers = async () => {
    try {
      const res = await API.get('/destinations?limit=20');
      setDestinations(res.data.destinations || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const allMarkers = [];

  destinations.forEach(d => {
    // Destination marker
    allMarkers.push({
      category: 'Destinations',
      lat: d.latitude,
      lng: d.longitude,
      title: d.name,
      subtitle: `${d.country} • ${d.climate}`,
      image: d.image_url,
      price: d.avg_cost
    });

    // Extract hotels if present
    if (Array.isArray(d.hotels)) {
      d.hotels.forEach((h, idx) => {
        allMarkers.push({
          category: 'Hotels',
          lat: d.latitude + (idx + 1) * 0.012,
          lng: d.longitude + (idx + 1) * 0.012,
          title: h.name || `Hotel near ${d.name}`,
          subtitle: `Hotel • ${d.name}`,
          image: h.image_url,
          price: h.price_per_night
        });
      });
    }

    // Extract restaurants if present
    if (Array.isArray(d.restaurants)) {
      d.restaurants.forEach((r, idx) => {
        allMarkers.push({
          category: 'Restaurants',
          lat: d.latitude - (idx + 1) * 0.01,
          lng: d.longitude + (idx + 1) * 0.015,
          title: r.name || `Dining at ${d.name}`,
          subtitle: `${r.cuisine || 'Local'} • ${r.price_range || '$$'}`,
          image: r.image_url,
          price: null
        });
      });
    }

    // Extract landmarks if present
    if (Array.isArray(d.nearby_attractions)) {
      d.nearby_attractions.forEach((att, idx) => {
        allMarkers.push({
          category: 'Landmarks',
          lat: d.latitude + (idx + 1) * 0.008,
          lng: d.longitude - (idx + 1) * 0.01,
          title: typeof att === 'string' ? att : att.name || 'Attraction',
          subtitle: `Landmark • ${d.name}`,
          image: d.image_url,
          price: null
        });
      });
    }
  });

  const filteredMarkers = activeCategory === 'All'
    ? allMarkers
    : allMarkers.filter(m => m.category === activeCategory);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-white">Interactive Global Map Hub</h1>
          <p className="text-xs text-slate-400">Explore Leaflet interactive location pins for top global destinations, hotels, and attractions.</p>
        </div>

        <div className="flex flex-wrap gap-2">
          {['All', 'Destinations', 'Hotels', 'Restaurants', 'Landmarks'].map(cat => {
            const count = cat === 'All' ? allMarkers.length : allMarkers.filter(m => m.category === cat).length;
            return (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-all flex items-center gap-1.5 ${
                  activeCategory === cat ? 'bg-indigo-600 text-white border-indigo-400 shadow-md' : 'glass-panel text-slate-300 border-slate-700 hover:border-slate-500'
                }`}
              >
                <span>{cat}</span>
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${activeCategory === cat ? 'bg-indigo-800 text-white' : 'bg-slate-800 text-slate-400'}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Map Container */}
      <MapComponent
        center={[20.5937, 78.9629]}
        zoom={3}
        height="620px"
        markers={filteredMarkers}
      />

    </div>
  );
};

export default MapPage;
