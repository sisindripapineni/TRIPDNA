import React, { useState, useEffect } from 'react';
import API from '../services/api';
import { useNotification } from '../context/NotificationContext';
import { Hotel, Utensils, Star, MapPin, Wifi, Coffee, Sparkles, CheckCircle2, Heart } from 'lucide-react';
import Modal from '../components/Modal';

const HotelRestaurantPage = () => {
  const { addToast } = useNotification();
  const [activeTab, setActiveTab] = useState('hotels'); // 'hotels' or 'restaurants'
  const [destinations, setDestinations] = useState([]);
  const [selectedDestId, setSelectedDestId] = useState('');
  const [priceFilter, setPriceFilter] = useState('');
  const [ratingFilter, setRatingFilter] = useState(4.0);
  const [vegOnly, setVegOnly] = useState(false);
  const [bookingModalItem, setBookingModalItem] = useState(null);

  useEffect(() => {
    fetchDestinations();
  }, []);

  const fetchDestinations = async () => {
    try {
      const res = await API.get('/destinations?limit=30');
      setDestinations(res.data.destinations || []);
      if (res.data.destinations?.length > 0) {
        setSelectedDestId(res.data.destinations[0].id.toString());
      }
    } catch (e) {
      console.error(e);
    }
  };

  const currentDest = destinations.find(d => d.id.toString() === selectedDestId);

  const hotelsList = (currentDest?.hotels || [
    { name: 'Grand Horizon Resort & Spa', price: 180, rating: 4.9, luxury: True, facilities: ['WiFi', 'Pool', 'Spa', 'Breakfast'], image: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=600&q=80' },
    { name: 'Azure Bay Sunset Villas', price: 120, rating: 4.7, luxury: False, facilities: ['Ocean View', 'WiFi', 'AC'], image: 'https://images.unsplash.com/photo-1582719508461-905c673771fd?auto=format&fit=crop&w=600&q=80' },
    { name: 'Eco Lodge & Heritage Stay', price: 65, rating: 4.5, luxury: False, facilities: ['Organic Garden', 'Breakfast'], image: 'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=600&q=80' }
  ]).filter(h => h.rating >= ratingFilter);

  const restaurantsList = (currentDest?.restaurants || [
    { name: 'La Spice Fusion', cuisine: 'Local & Continental', is_veg: True, rating: 4.8, price: '$$', distance: 0.6, image: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=600&q=80' },
    { name: 'Oceanic Seafood Grill', cuisine: 'Seafood', is_veg: False, rating: 4.9, price: '$$$', distance: 1.2, image: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=600&q=80' },
    { name: 'Green Garden Organics', cuisine: 'Raw Vegan / Organic', is_veg: True, rating: 4.7, price: '$$', distance: 0.8, image: 'https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=600&q=80' }
  ]).filter(r => (!vegOnly || r.is_veg) && r.rating >= ratingFilter);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-white flex items-center gap-2">
            <Hotel className="w-7 h-7 text-indigo-400" /> Stays & Dining Finder
          </h1>
          <p className="text-xs text-slate-400 mt-1">Discover top-rated luxury resorts, budget hostels, and authentic culinary spots.</p>
        </div>

        {/* Tab Switcher */}
        <div className="flex gap-2 p-1.5 glass-panel rounded-2xl border border-slate-800">
          <button
            onClick={() => setActiveTab('hotels')}
            className={`px-5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
              activeTab === 'hotels' ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Hotel className="w-4 h-4" /> Hotel Recommendations
          </button>
          <button
            onClick={() => setActiveTab('restaurants')}
            className={`px-5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
              activeTab === 'restaurants' ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Utensils className="w-4 h-4" /> Restaurant Guide
          </button>
        </div>
      </div>

      {/* Destination Selector & Filter Bar */}
      <div className="glass-panel p-4 rounded-2xl border border-slate-800 flex flex-wrap gap-4 items-center justify-between">
        <div className="flex items-center gap-3">
          <label className="text-xs font-bold text-slate-300 uppercase">Select Location:</label>
          <select
            value={selectedDestId}
            onChange={(e) => setSelectedDestId(e.target.value)}
            className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs font-semibold focus:outline-none"
          >
            {destinations.map(d => (
              <option key={d.id} value={d.id}>{d.name} ({d.country})</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-4 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-slate-400 font-bold">Min Rating:</span>
            <select
              value={ratingFilter}
              onChange={(e) => setRatingFilter(parseFloat(e.target.value))}
              className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-amber-300 font-bold"
            >
              <option value="4.0">4.0+ ★</option>
              <option value="4.5">4.5+ ★</option>
              <option value="4.8">4.8+ ★</option>
            </select>
          </div>

          {activeTab === 'restaurants' && (
            <label className="flex items-center gap-2 text-slate-300 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={vegOnly}
                onChange={() => setVegOnly(!vegOnly)}
                className="w-4 h-4 rounded bg-slate-900 border-slate-700 text-indigo-600 focus:ring-0"
              />
              Pure Veg / Organic Only
            </label>
          )}
        </div>
      </div>

      {/* Hotels Grid */}
      {activeTab === 'hotels' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {hotelsList.map((hotel, idx) => (
            <div key={idx} className="glass-card rounded-2xl overflow-hidden border border-slate-800 hover:border-indigo-500/60 transition-all flex flex-col justify-between">
              <div className="relative h-48">
                <img src={hotel.image} alt={hotel.name} className="w-full h-full object-cover" />
                <div className="absolute top-3 right-3 px-3 py-1 rounded-full bg-slate-900/80 backdrop-blur-md text-amber-300 text-xs font-bold border border-slate-700">
                  {hotel.rating} ★
                </div>
                {hotel.luxury && (
                  <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-gradient-to-r from-amber-500 to-amber-700 text-white text-[10px] font-extrabold uppercase">
                    Luxury
                  </span>
                )}
              </div>

              <div className="p-5 space-y-3 flex-1 flex flex-col justify-between">
                <div>
                  <h3 className="text-lg font-bold text-white">{hotel.name}</h3>
                  <p className="text-xs text-slate-400 flex items-center gap-1 mt-1">
                    <MapPin className="w-3.5 h-3.5 text-indigo-400" /> {currentDest?.name}, {currentDest?.country}
                  </p>

                  <div className="flex flex-wrap gap-1.5 mt-3">
                    {(hotel.facilities || ['WiFi', 'Breakfast', 'Pool']).map((fac, fIdx) => (
                      <span key={fIdx} className="px-2 py-0.5 rounded bg-slate-800 text-[10px] text-slate-300 border border-slate-700">
                        {fac}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-800 flex justify-between items-center">
                  <div>
                    <span className="text-[10px] text-slate-400 block">Price / Night</span>
                    <span className="text-lg font-extrabold text-emerald-400">${hotel.price}</span>
                  </div>

                  <button
                    onClick={() => {
                      setBookingModalItem(hotel);
                    }}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-md"
                  >
                    Book Stay Now
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Restaurants Grid */}
      {activeTab === 'restaurants' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {restaurantsList.map((rest, idx) => (
            <div key={idx} className="glass-card rounded-2xl overflow-hidden border border-slate-800 hover:border-indigo-500/60 transition-all flex flex-col justify-between">
              <div className="relative h-48">
                <img src={rest.image} alt={rest.name} className="w-full h-full object-cover" />
                <div className="absolute top-3 right-3 px-3 py-1 rounded-full bg-slate-900/80 backdrop-blur-md text-amber-300 text-xs font-bold border border-slate-700">
                  {rest.rating} ★
                </div>
                <span className={`absolute top-3 left-3 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                  rest.is_veg ? 'bg-emerald-900/90 text-emerald-300 border border-emerald-700' : 'bg-rose-900/90 text-rose-300 border border-rose-700'
                }`}>
                  {rest.is_veg ? '🌱 Pure Veg' : '🍖 Non Veg / Seafood'}
                </span>
              </div>

              <div className="p-5 space-y-3 flex-1 flex flex-col justify-between">
                <div>
                  <h3 className="text-lg font-bold text-white">{rest.name}</h3>
                  <p className="text-xs text-indigo-300 font-semibold">{rest.cuisine}</p>
                  <p className="text-xs text-slate-400 flex items-center gap-1 mt-1">
                    <MapPin className="w-3.5 h-3.5 text-indigo-400" /> {rest.distance} km from center
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-800 flex justify-between items-center">
                  <div>
                    <span className="text-[10px] text-slate-400 block">Price Range</span>
                    <span className="text-base font-extrabold text-amber-400">{rest.price}</span>
                  </div>

                  <button
                    onClick={() => addToast(`Table reservation request sent for ${rest.name}!`, 'success')}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-indigo-600 text-slate-200 hover:text-white font-bold text-xs border border-slate-700 transition-all"
                  >
                    Reserve Table
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Booking Confirmation Modal */}
      {bookingModalItem && (
        <Modal
          isOpen={!!bookingModalItem}
          onClose={() => setBookingModalItem(null)}
          title={`Reserve ${bookingModalItem.name}`}
        >
          <div className="space-y-4 text-xs text-slate-200">
            <img src={bookingModalItem.image} alt="" className="w-full h-48 object-cover rounded-xl" />
            <p className="font-semibold text-slate-300">Rate: <span className="text-emerald-400 font-bold">${bookingModalItem.price} / night</span></p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-400 uppercase font-bold mb-1">Check-In Date</label>
                <input type="date" defaultValue="2026-08-10" className="w-full p-2 bg-slate-900 border border-slate-700 rounded-lg text-slate-100" />
              </div>
              <div>
                <label className="block text-slate-400 uppercase font-bold mb-1">Guests</label>
                <input type="number" defaultValue={2} min={1} className="w-full p-2 bg-slate-900 border border-slate-700 rounded-lg text-slate-100" />
              </div>
            </div>
            <button
              onClick={() => {
                setBookingModalItem(null);
                addToast(`Booking confirmed for ${bookingModalItem.name}! Check your email for voucher.`, 'success');
              }}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-bold text-sm shadow-lg mt-4"
            >
              Confirm Booking Reservation
            </button>
          </div>
        </Modal>
      )}

    </div>
  );
};

export default HotelRestaurantPage;
