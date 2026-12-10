import React, { useState, useEffect } from 'react';
import { Star, MapPin, Heart, Sparkles, ArrowUpRight, Thermometer } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';
import { useLocalization } from '../context/LocalizationContext';
import API from '../services/api';
import DestinationImage from './DestinationImage';

const DestinationCard = ({ destination, onSelect, initialSaved = false, onWishlistChange }) => {
  const { user } = useAuth();
  const { addToast } = useNotification();
  const { formatMoney } = useLocalization();
  const [isSaved, setIsSaved] = useState(initialSaved);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setIsSaved(initialSaved);
  }, [initialSaved]);

  const toggleWishlist = async (e) => {
    e.stopPropagation();
    if (!user) {
      addToast('Sign in to save destinations to your wishlist.', 'info');
      return;
    }
    if (saving) return;
    setSaving(true);
    try {
      if (isSaved) {
        await API.delete(`/wishlist/${destination.id}`);
        setIsSaved(false);
        addToast(`Removed ${destination.name} from wishlist.`, 'info');
        onWishlistChange?.(destination.id, false);
      } else {
        await API.post('/wishlist', { destination_id: destination.id });
        setIsSaved(true);
        addToast(`Saved ${destination.name} to your wishlist.`, 'success');
        onWishlistChange?.(destination.id, true);
      }
    } catch {
      addToast('Unable to update wishlist right now.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const weatherState =
    destination.weather?.source === 'open_weather_live'
      ? 'Live weather'
      : destination.weather
      ? 'Estimated seasonal weather'
      : null;

  const hasReviews = (destination.review_count || 0) > 0 && destination.avg_rating != null;

  return (
    <article
      onClick={() => onSelect?.(destination)}
      className="editorial-card rounded-2xl overflow-hidden group flex flex-col h-full cursor-pointer"
    >
      {/* Destination Photography */}
      <div className="relative h-56 overflow-hidden">
        <DestinationImage
          name={destination.name}
          country={destination.country}
          climate={destination.climate}
          src={destination.image_url}
          alt={`${destination.name}, ${destination.country}`}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 ease-out"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#142D27]/90 via-[#142D27]/20 to-black/25 pointer-events-none" />

        {/* Top Badges */}
        <div className="absolute top-3.5 left-3.5 right-3.5 flex justify-between items-start gap-2">
          {destination.match_score ? (
            <span className="px-3 py-1 rounded-full bg-[#C7754E] text-[#F6F3EB] text-[11px] font-semibold tracking-wide shadow-md flex items-center gap-1.5">
              <Sparkles className="w-3 h-3" /> {destination.match_score}% Match
            </span>
          ) : (
            <span className="px-3 py-1 rounded-full bg-[#F6F3EB]/90 dark:bg-[#171A18]/85 backdrop-blur-md text-[#142D27] dark:text-[#CBB89E] text-[11px] font-semibold tracking-wide">
              {destination.climate}
            </span>
          )}

          <div className="flex items-center gap-1.5">
            {destination.weather && typeof destination.weather.temp_c === 'number' && (
              <span
                title={
                  typeof destination.weather.feels_like_c === 'number'
                    ? `${weatherState} · Feels like ${destination.weather.feels_like_c}°C`
                    : weatherState
                }
                className="px-2.5 py-1 rounded-full bg-[#171A18]/75 backdrop-blur-md text-[#F6F3EB] text-[11px] font-medium flex items-center gap-1 border border-[#F6F3EB]/15"
              >
                <Thermometer className="w-3 h-3 text-[#CBB89E]" />
                {destination.weather.temp_c}°C
              </span>
            )}
            <button
              type="button"
              onClick={toggleWishlist}
              aria-label={isSaved ? `Remove ${destination.name} from wishlist` : `Save ${destination.name} to wishlist`}
              className={`p-2 rounded-full backdrop-blur-md transition-all border ${
                isSaved
                  ? 'bg-[#C7754E] border-[#C7754E] text-[#F6F3EB]'
                  : 'bg-[#171A18]/55 border-[#F6F3EB]/20 text-[#F6F3EB] hover:bg-[#142D27]'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
            </button>
          </div>
        </div>

        {/* Location & Title Overlay */}
        <div className="absolute bottom-3.5 left-4 right-4 text-[#F6F3EB]">
          <div className="flex items-center gap-1 text-[11px] text-[#E3D7C5] font-medium tracking-wide uppercase">
            <MapPin className="w-3 h-3 text-[#C7754E] shrink-0" />
            <span className="truncate">
              {destination.state ? `${destination.state}, ` : ''}
              {destination.country}
            </span>
          </div>
          <h3 className="font-editorial text-2xl font-semibold leading-snug text-[#F6F3EB] mt-0.5 line-clamp-1">
            {destination.name}
          </h3>
        </div>
      </div>

      {/* Editorial Body */}
      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        <div className="space-y-3">
          <p className="text-xs sm:text-[13px] text-[#48504B] dark:text-[#D9D2C5] line-clamp-2 leading-relaxed">
            {destination.reason || destination.description}
          </p>

          <div className="flex flex-wrap gap-1.5">
            {(destination.travel_type || []).slice(0, 3).map((tag, idx) => (
              <span
                key={idx}
                className="px-2.5 py-0.5 rounded-full bg-[#EFEAE0] dark:bg-[#142D27] text-[#142D27] dark:text-[#CBB89E] text-[11px] font-medium border border-[#CBB89E]/50 dark:border-[#CBB89E]/20"
              >
                {tag}
              </span>
            ))}
          </div>
        </div>

        {/* Cost & Review Footer */}
        <div className="pt-3.5 border-t border-[#CBB89E]/40 dark:border-[#CBB89E]/15 flex items-center justify-between gap-2">
          <div>
            <span className="text-[10px] uppercase tracking-widest text-[#6C746F] dark:text-[#9E998E] block font-semibold">
              Est. / day
            </span>
            <span className="text-base font-bold text-[#142D27] dark:text-[#F6F3EB]">
              {destination.avg_cost != null
                ? formatMoney(destination.avg_cost, destination.base_currency || 'USD')
                : 'N/A'}
            </span>
          </div>

          {hasReviews ? (
            <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EFEAE0] dark:bg-[#142D27] border border-[#CBB89E]/60 dark:border-[#CBB89E]/25">
              <Star className="w-3.5 h-3.5 text-[#C7754E] fill-[#C7754E]" />
              <span className="text-xs font-semibold text-[#171A18] dark:text-[#F6F3EB]">
                {destination.avg_rating}
              </span>
            </div>
          ) : (
            <span className="text-[11px] text-[#6C746F] dark:text-[#CBB89E] font-medium">
              {destination.budget_category}
            </span>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelect?.(destination);
            }}
            className="px-3.5 py-2 rounded-full bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] text-xs font-semibold flex items-center gap-1 transition-colors"
          >
            Explore <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </article>
  );
};

export default DestinationCard;
