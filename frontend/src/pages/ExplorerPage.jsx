import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import API from '../services/api';
import DestinationCard from '../components/DestinationCard';
import SkeletonCard from '../components/SkeletonCard';
import Modal from '../components/Modal';
import MapComponent from '../components/MapComponent';
import { Search, Filter, SlidersHorizontal, ChevronLeft, ChevronRight, MapPin, Star, Hotel, Utensils } from 'lucide-react';

const ExplorerPage = () => {
  const navigate = useNavigate();
  const [destinations, setDestinations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [budgetFilter, setBudgetFilter] = useState('');
  const [climateFilter, setClimateFilter] = useState('');
  const [travelTypeFilter, setTravelTypeFilter] = useState('');
  const [sortBy, setSortBy] = useState('rating');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [selectedDest, setSelectedDest] = useState(null);

  useEffect(() => {
    fetchDestinations();
  }, [searchQuery, budgetFilter, climateFilter, travelTypeFilter, sortBy, page]);

  const fetchDestinations = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        q: searchQuery,
        budget: budgetFilter,
        climate: climateFilter,
        travel_type: travelTypeFilter,
        sort_by: sortBy,
        page: page.toString(),
        limit: '12'
      });

      const res = await API.get(`/destinations?${params.toString()}`);
      const rawDests = res.data.destinations || [];
      
      // Fetch live weather for destinations asynchronously
      const enrichedDests = await Promise.all(rawDests.map(async (d) => {
        try {
          const wRes = await API.get(`/weather?city=${encodeURIComponent(d.name)}&lat=${d.latitude}&lon=${d.longitude}`);
          return { ...d, weather: wRes.data };
        } catch {
          return d;
        }
      }));

      setDestinations(enrichedDests);
      setTotalPages(res.data.pages || 1);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      
      {/* Search Header */}
      <div className="space-y-4">
        <h1 className="text-3xl sm:text-4xl font-extrabold text-white">Destination Explorer</h1>
        <p className="text-xs sm:text-sm text-slate-400">Search and filter across our dataset of 1,000+ destinations worldwide.</p>

        {/* Search Bar & Sort */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-5 h-5 absolute left-3.5 top-3.5 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
              placeholder="Search by destination, country, state or tags (e.g. Bali, Japan, Beach)..."
              className="w-full pl-11 pr-4 py-3 rounded-2xl bg-slate-900 border border-slate-700/80 text-slate-100 text-sm focus:outline-none focus:border-indigo-500 shadow-xl"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="px-4 py-3 rounded-2xl bg-slate-900 border border-slate-700 text-slate-200 text-xs font-semibold focus:outline-none"
          >
            <option value="rating">Top Rated (Highest First)</option>
            <option value="cost_low">Price: Low to High</option>
            <option value="cost_high">Price: High to Low</option>
          </select>
        </div>

        {/* Filter Pills */}
        <div className="flex flex-wrap gap-2 pt-2">
          {/* Budget Pills */}
          <div className="flex items-center gap-1.5 bg-slate-900/80 p-1.5 rounded-xl border border-slate-800 text-xs">
            <span className="text-slate-400 font-bold px-2">Budget:</span>
            {['', 'Budget', 'Mid-Range', 'Luxury'].map(b => (
              <button
                key={b}
                onClick={() => { setBudgetFilter(b); setPage(1); }}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                  budgetFilter === b ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                {b === '' ? 'All' : b}
              </button>
            ))}
          </div>

          {/* Climate Pills */}
          <div className="flex items-center gap-1.5 bg-slate-900/80 p-1.5 rounded-xl border border-slate-800 text-xs">
            <span className="text-slate-400 font-bold px-2">Climate:</span>
            {['', 'Tropical', 'Cold', 'Temperate', 'Mediterranean'].map(c => (
              <button
                key={c}
                onClick={() => { setClimateFilter(c); setPage(1); }}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                  climateFilter === c ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                {c === '' ? 'All' : c}
              </button>
            ))}
          </div>

          {/* Type Pills */}
          <div className="flex items-center gap-1.5 bg-slate-900/80 p-1.5 rounded-xl border border-slate-800 text-xs">
            <span className="text-slate-400 font-bold px-2">Vibe:</span>
            {['', 'Beach', 'Mountain', 'Cultural', 'Adventure', 'Family'].map(t => (
              <button
                key={t}
                onClick={() => { setTravelTypeFilter(t); setPage(1); }}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                  travelTypeFilter === t ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                {t === '' ? 'All' : t}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Destination Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        {loading ? (
          Array(8).fill(0).map((_, i) => <SkeletonCard key={i} />)
        ) : destinations.length === 0 ? (
          <div className="col-span-full text-center py-16 space-y-3 glass-panel rounded-3xl">
            <MapPin className="w-12 h-12 text-slate-600 mx-auto" />
            <h3 className="text-xl font-bold text-white">No Destinations Found</h3>
            <p className="text-xs text-slate-400">Try clearing your filters or searching for another keyword.</p>
          </div>
        ) : (
          destinations.map(dest => (
            <DestinationCard
              key={dest.id}
              destination={dest}
              onSelect={(d) => setSelectedDest(d)}
            />
          ))
        )}
      </div>

      {/* Pagination Bar */}
      {totalPages > 1 && (
        <div className="flex justify-center items-center gap-4 pt-6">
          <button
            onClick={() => setPage(p => Math.max(1, p - 1))}
            disabled={page === 1}
            className="p-2.5 rounded-xl glass-panel text-slate-300 hover:text-white disabled:opacity-40"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <span className="text-xs font-bold text-slate-300">
            Page {page} of {totalPages}
          </span>
          <button
            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            className="p-2.5 rounded-xl glass-panel text-slate-300 hover:text-white disabled:opacity-40"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* Destination Detail Modal */}
      {selectedDest && (
        <Modal
          isOpen={!!selectedDest}
          onClose={() => setSelectedDest(null)}
          title={selectedDest.name}
          maxWidth="max-w-4xl"
        >
          <div className="space-y-6 text-slate-200">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <img src={selectedDest.image_url} alt={selectedDest.name} className="w-full h-64 object-cover rounded-2xl shadow-xl" />
              <div className="space-y-3">
                <h3 className="text-2xl font-bold text-white">{selectedDest.name}, {selectedDest.country}</h3>
                <p className="text-xs text-slate-300 leading-relaxed">{selectedDest.description}</p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="bg-slate-800 p-2.5 rounded-lg">Best Season: <span className="text-emerald-400 font-bold">{selectedDest.best_season}</span></div>
                  <div className="bg-slate-800 p-2.5 rounded-lg">Est Cost: <span className="text-amber-400 font-bold">${selectedDest.avg_cost}/day</span></div>
                  <div className="bg-slate-800 p-2.5 rounded-lg">Rating: <span className="text-amber-300 font-bold">{selectedDest.avg_rating} ★</span></div>
                  <div className="bg-slate-800 p-2.5 rounded-lg">Climate: <span className="text-blue-400 font-bold">{selectedDest.climate}</span></div>
                </div>
              </div>
            </div>

            <MapComponent
              center={[selectedDest.latitude || 0, selectedDest.longitude || 0]}
              zoom={10}
              height="220px"
              markers={[{ lat: selectedDest.latitude || 0, lng: selectedDest.longitude || 0, title: selectedDest.name }]}
            />

            <div className="flex justify-end gap-3 pt-4 border-t border-slate-800">
              <button
                onClick={() => {
                  setSelectedDest(null);
                  navigate('/itinerary', { state: { destination_name: selectedDest.name } });
                }}
                className="px-6 py-3 rounded-xl bg-indigo-600 text-white font-bold text-xs"
              >
                Generate Itinerary for {selectedDest.name}
              </button>
            </div>
          </div>
        </Modal>
      )}

    </div>
  );
};

export default ExplorerPage;
