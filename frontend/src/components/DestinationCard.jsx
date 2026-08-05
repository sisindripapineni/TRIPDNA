import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Star, MapPin, DollarSign, Heart, Sparkles, Calendar, ChevronRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';
import API from '../services/api';

const DestinationCard = ({ destination, onSelect }) => {
  const { user } = useAuth();
  const { addToast } = useNotification();
  const [isSaved, setIsSaved] = useState(false);

  const toggleWishlist = async (e) => {
    e.stopPropagation();
    if (!user) {
      addToast('Please login to save destinations to your wishlist.', 'info');
      return;
    }

    try {
      if (isSaved) {
        await API.delete(`/wishlist/${destination.id}`);
        setIsSaved(false);
        addToast(`Removed ${destination.name} from wishlist.`, 'info');
      } else {
        await API.post('/wishlist', { destination_id: destination.id });
        setIsSaved(true);
        addToast(`Added ${destination.name} to wishlist! ❤️`, 'success');
      }
    } catch (err) {
      addToast('Failed to update wishlist.', 'error');
    }
  };

  return (
    <div className="glass-card rounded-2xl overflow-hidden group flex flex-col h-full border border-slate-700/50 hover:border-indigo-500/60 transition-all duration-300">
      
      {/* Image Container */}
      <div className="relative h-52 overflow-hidden">
        <img
          src={destination.image_url}
          alt={destination.name}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          loading="lazy"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-transparent to-black/30" />

        {/* Top Badges */}
        <div className="absolute top-3 left-3 right-3 flex justify-between items-center">
          {destination.match_score ? (
            <span className="px-3 py-1 rounded-full bg-gradient-to-r from-indigo-600 to-purple-600 text-white text-xs font-bold shadow-lg flex items-center gap-1 border border-indigo-400/40">
              <Sparkles className="w-3.5 h-3.5" /> {destination.match_score}% Match
            </span>
          ) : (
            <span className="px-3 py-1 rounded-full bg-slate-900/80 backdrop-blur-md text-indigo-300 text-xs font-semibold border border-slate-700">
              {destination.climate}
            </span>
          )}

          <div className="flex items-center gap-2">
            {destination.weather && (
              <span className="px-2.5 py-1 rounded-full bg-slate-900/80 backdrop-blur-md text-sky-300 text-xs font-bold border border-sky-500/30 flex items-center gap-1">
                {destination.weather.temp_c}°C
              </span>
            )}
            <button
              onClick={toggleWishlist}
              className={`p-2 rounded-full backdrop-blur-md transition-all ${
                isSaved ? 'bg-rose-500 text-white' : 'bg-slate-900/70 text-slate-300 hover:text-white hover:bg-slate-900'
              }`}
            >
              <Heart className={`w-4 h-4 ${isSaved ? 'fill-white' : ''}`} />
            </button>
          </div>
        </div>

        {/* Bottom Title on Image */}
        <div className="absolute bottom-3 left-3 right-3 text-white">
          <div className="flex items-center gap-1 text-xs text-indigo-300 font-medium">
            <MapPin className="w-3.5 h-3.5" /> {destination.state ? `${destination.state}, ` : ''}{destination.country}
          </div>
          <h3 className="text-xl font-bold tracking-tight text-white group-hover:text-indigo-300 transition-colors">
            {destination.name}
          </h3>
        </div>
      </div>

      {/* Card Content */}
      <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
        
        {/* Description or Reason */}
        <p className="text-xs text-slate-300 dark:text-slate-300 line-clamp-2 leading-relaxed">
          {destination.reason || destination.description}
        </p>

        {/* Tags */}
        <div className="flex flex-wrap gap-1.5">
          {(destination.travel_type || []).slice(0, 3).map((tag, idx) => (
            <span key={idx} className="px-2.5 py-0.5 rounded-md bg-slate-800/80 text-slate-300 text-[10px] font-medium border border-slate-700/60">
              {tag}
            </span>
          ))}
        </div>

        {/* Stats Footer */}
        <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between">
          <div>
            <span className="text-[10px] text-slate-400 block uppercase font-semibold">Est. Cost / day</span>
            <span className="text-base font-extrabold text-emerald-400">${destination.avg_cost}</span>
          </div>

          <div className="flex items-center gap-1 bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 rounded-lg">
            <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
            <span className="text-xs font-bold text-amber-300">{destination.avg_rating}</span>
          </div>

          <button
            onClick={() => onSelect ? onSelect(destination) : null}
            className="px-3.5 py-2 rounded-xl bg-indigo-600/30 hover:bg-indigo-600 text-indigo-200 hover:text-white border border-indigo-500/40 text-xs font-semibold flex items-center gap-1 transition-all"
          >
            Explore <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

      </div>
    </div>
  );
};

export default DestinationCard;
