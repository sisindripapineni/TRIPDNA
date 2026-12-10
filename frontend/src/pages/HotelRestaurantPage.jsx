import React, { useState, useEffect } from 'react';
import API from '../services/api';
import { useNotification } from '../context/NotificationContext';
import { useLocalization } from '../context/LocalizationContext';
import DestinationImage from '../components/DestinationImage';
import DataStateBadge, { DataStatePanel } from '../components/DataStateBadge';
import PageTransition from '../components/PageTransition';
import Modal from '../components/Modal';
import { Hotel, Utensils, MapPin } from 'lucide-react';

const HotelRestaurantPage = () => {
  const { addToast } = useNotification();
  const { formatMoney } = useLocalization();

  const [activeTab, setActiveTab] = useState('hotels');
  const [destinations, setDestinations] = useState([]);
  const [selectedDestId, setSelectedDestId] = useState('');
  const [luxuryOnly, setLuxuryOnly] = useState(false);
  const [vegOnly, setVegOnly] = useState(false);
  const [bookingModalItem, setBookingModalItem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState(false);

  useEffect(() => {
    fetchDestinations();
  }, []);

  const fetchDestinations = async () => {
    setLoading(true);
    setErrorState(false);
    try {
      const res = await API.get('/destinations?limit=30');
      const list = res.data.destinations || [];
      setDestinations(list);
      if (list.length > 0) {
        setSelectedDestId(list[0].id.toString());
      }
    } catch (e) {
      console.error(e);
      setErrorState(true);
    } finally {
      setLoading(false);
    }
  };

  const currentDest = destinations.find((d) => d.id.toString() === selectedDestId);

  const hotelsList = (currentDest?.hotels || [])
    .map((h) => ({
      ...h,
      resolvedPrice: h.price ?? h.price_per_night,
      resolvedCurrency: h.currency || 'USD',
      resolvedImage: h.image || h.image_url,
    }))
    .filter((h) => !luxuryOnly || h.luxury);

  const restaurantsList = (currentDest?.restaurants || [])
    .map((r) => ({
      ...r,
      resolvedPrice: r.price ?? r.price_range,
      resolvedImage: r.image || r.image_url,
    }))
    .filter((r) => !vegOnly || r.is_veg);

  return (
    <PageTransition className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-5 border-b border-[#CBB89E]/45 dark:border-[#CBB89E]/15 pb-5">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C7754E]">
              Hospitality & Culinary
            </span>
            <DataStateBadge state={errorState ? 'unavailable' : 'cached'} label="Curated Guide" />
          </div>
          <h1 className="font-editorial text-4xl sm:text-5xl font-semibold leading-tight text-[#171A18] dark:text-[#F6F3EB]">
            Stays & Dining Guide
          </h1>
          <p className="text-xs sm:text-sm text-[#48504B] dark:text-[#CBB89E]">
            Browse notable accommodations and dining spots by destination with estimated nightly rates.
          </p>
        </div>

        <div className="flex gap-1.5 p-1.5 editorial-panel rounded-full">
          <button
            type="button"
            onClick={() => setActiveTab('hotels')}
            className={`px-5 py-2 rounded-full text-xs font-semibold transition-all flex items-center gap-2 ${
              activeTab === 'hotels'
                ? 'bg-[#142D27] text-[#F6F3EB] dark:bg-[#C7754E]'
                : 'text-[#48504B] dark:text-[#D9D2C5]'
            }`}
          >
            <Hotel className="w-3.5 h-3.5" /> Stays ({hotelsList.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('restaurants')}
            className={`px-5 py-2 rounded-full text-xs font-semibold transition-all flex items-center gap-2 ${
              activeTab === 'restaurants'
                ? 'bg-[#142D27] text-[#F6F3EB] dark:bg-[#C7754E]'
                : 'text-[#48504B] dark:text-[#D9D2C5]'
            }`}
          >
            <Utensils className="w-3.5 h-3.5" /> Dining ({restaurantsList.length})
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="editorial-panel p-4 sm:p-5 rounded-2xl flex flex-wrap gap-4 items-center justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-xs font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E]">
            Destination
          </label>
          <select
            value={selectedDestId}
            onChange={(e) => setSelectedDestId(e.target.value)}
            aria-label="Select destination for stays and dining"
            className="px-4 py-2 rounded-xl editorial-input text-xs font-semibold"
          >
            {destinations.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.country})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          {activeTab === 'hotels' ? (
            <label className="flex items-center gap-2 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={luxuryOnly}
                onChange={() => setLuxuryOnly(!luxuryOnly)}
                className="w-4 h-4 accent-[#C7754E] rounded"
              />
              Luxury Collection Only
            </label>
          ) : (
            <label className="flex items-center gap-2 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={vegOnly}
                onChange={() => setVegOnly(!vegOnly)}
                className="w-4 h-4 accent-[#C7754E] rounded"
              />
              Vegetarian / Plant-Based Friendly
            </label>
          )}
        </div>
      </div>

      {errorState ? (
        <DataStatePanel
          state="unavailable"
          title="Listings unavailable"
          message="Could not load destination stay and dining guides right now."
        />
      ) : loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {Array(3).fill(0).map((_, i) => (
            <div key={i} className="h-80 rounded-2xl bg-[#EFEAE0] dark:bg-[#1D2421] animate-pulse" />
          ))}
        </div>
      ) : activeTab === 'hotels' ? (
        hotelsList.length === 0 ? (
          <DataStatePanel
            state="unavailable"
            title="No stays matching filters"
            message={`No listed stays matched your filter for ${currentDest?.name || 'this destination'}.`}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {hotelsList.map((hotel, idx) => (
              <article key={idx} className="editorial-card rounded-2xl overflow-hidden flex flex-col justify-between">
                <div className="relative h-52">
                  <DestinationImage
                    name={`${hotel.name} ${currentDest?.name || ''}`}
                    country={currentDest?.country}
                    climate={currentDest?.climate}
                    src={hotel.resolvedImage || currentDest?.image_url}
                    alt={hotel.name}
                  />
                  <span className="absolute top-3 left-3 px-3 py-1 rounded-full bg-[#171A18]/80 text-[#F6F3EB] text-[10px] font-semibold uppercase tracking-wider">
                    {hotel.luxury ? 'Luxury Stay' : 'Boutique Stay'}
                  </span>
                </div>

                <div className="p-5 space-y-4 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="font-editorial text-2xl font-semibold leading-snug text-[#171A18] dark:text-[#F6F3EB]">
                      {hotel.name}
                    </h3>
                    <p className="text-xs text-[#6C746F] dark:text-[#CBB89E] flex items-center gap-1 mt-1">
                      <MapPin className="w-3.5 h-3.5 text-[#C7754E]" /> {currentDest?.name}, {currentDest?.country}
                    </p>
                    <div className="flex flex-wrap gap-1.5 mt-3">
                      {(hotel.facilities || []).map((fac, fIdx) => (
                        <span
                          key={fIdx}
                          className="px-2.5 py-0.5 rounded-full bg-[#EFEAE0] dark:bg-[#142D27] text-[10px] font-medium text-[#142D27] dark:text-[#CBB89E]"
                        >
                          {fac}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#CBB89E]/40 dark:border-[#CBB89E]/15 flex justify-between items-center">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] block">
                        Est. / Night
                      </span>
                      <span className="text-lg font-bold text-[#142D27] dark:text-[#F6F3EB]">
                        {hotel.resolvedPrice != null
                          ? formatMoney(hotel.resolvedPrice, hotel.resolvedCurrency)
                          : 'Unavailable'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setBookingModalItem(hotel)}
                      className="px-4 py-2 rounded-full bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] font-semibold text-xs transition-colors"
                    >
                      Save Note
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )
      ) : restaurantsList.length === 0 ? (
        <DataStatePanel
          state="unavailable"
          title="No dining spots matching filters"
          message={`No listed restaurants matched your filters for ${currentDest?.name || 'this destination'}.`}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {restaurantsList.map((rest, idx) => (
            <article key={idx} className="editorial-card rounded-2xl overflow-hidden flex flex-col justify-between">
              <div className="relative h-52">
                <DestinationImage
                  name={`${rest.cuisine || ''} ${currentDest?.name || ''}`}
                  country={currentDest?.country}
                  climate={currentDest?.climate}
                  src={rest.resolvedImage || currentDest?.image_url}
                  alt={rest.name}
                />
                <span
                  className={`absolute top-3 left-3 px-3 py-1 rounded-full text-[10px] font-semibold uppercase tracking-wider ${
                    rest.is_veg
                      ? 'bg-[#142D27] text-[#F6F3EB]'
                      : 'bg-[#C7754E] text-[#F6F3EB]'
                  }`}
                >
                  {rest.is_veg ? 'Veg Friendly' : 'Regional & Seafood'}
                </span>
              </div>

              <div className="p-5 space-y-4 flex-1 flex flex-col justify-between">
                <div>
                  <h3 className="font-editorial text-2xl font-semibold leading-snug text-[#171A18] dark:text-[#F6F3EB]">
                    {rest.name}
                  </h3>
                  <p className="text-xs text-[#C7754E] font-semibold mt-0.5">{rest.cuisine}</p>
                  <p className="text-xs text-[#6C746F] dark:text-[#CBB89E] flex items-center gap-1 mt-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#C7754E]" /> {currentDest?.name}
                  </p>
                </div>

                <div className="pt-3 border-t border-[#CBB89E]/40 dark:border-[#CBB89E]/15 flex justify-between items-center">
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] block">
                      Price Tier
                    </span>
                    <span className="text-base font-bold text-[#142D27] dark:text-[#F6F3EB]">
                      {rest.resolvedPrice || 'N/A'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => addToast(`Added ${rest.name} to your dining shortlist.`, 'info')}
                    className="px-4 py-2 rounded-full bg-[#EFEAE0] dark:bg-[#142D27] hover:bg-[#142D27] hover:text-[#F6F3EB] text-[#171A18] dark:text-[#F6F3EB] font-semibold text-xs transition-colors"
                  >
                    Shortlist Spot
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {bookingModalItem && (
        <Modal
          isOpen={!!bookingModalItem}
          onClose={() => setBookingModalItem(null)}
          title={bookingModalItem.name}
          subtitle="Planning Note — Live booking inventory will connect in a later release"
        >
          <div className="space-y-4 text-xs">
            <div className="h-48 rounded-2xl overflow-hidden">
              <DestinationImage
                name={bookingModalItem.name}
                src={bookingModalItem.resolvedImage || currentDest?.image_url}
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="font-semibold">
                Estimated Rate:{' '}
                <strong className="text-[#C7754E]">
                  {bookingModalItem.resolvedPrice != null
                    ? `${formatMoney(bookingModalItem.resolvedPrice, bookingModalItem.resolvedCurrency)} / night`
                    : 'Unavailable'}
                </strong>
              </span>
              <DataStateBadge state="estimated" label="Catalog Estimate" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] uppercase font-semibold text-[#6C746F] mb-1">Check-In</label>
                <input type="date" defaultValue="2026-08-10" className="w-full p-2.5 rounded-xl editorial-input" />
              </div>
              <div>
                <label className="block text-[10px] uppercase font-semibold text-[#6C746F] mb-1">Guests</label>
                <input type="number" defaultValue={2} min={1} className="w-full p-2.5 rounded-xl editorial-input" />
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const name = bookingModalItem.name;
                setBookingModalItem(null);
                addToast(`Stay note saved for ${name}.`, 'success');
              }}
              className="w-full py-3 rounded-full bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] font-semibold text-xs transition-colors"
            >
              Save Stay Note
            </button>
          </div>
        </Modal>
      )}
    </PageTransition>
  );
};

export default HotelRestaurantPage;
