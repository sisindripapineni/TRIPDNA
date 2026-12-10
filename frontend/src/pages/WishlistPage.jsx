import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import API from '../services/api';
import DestinationCard from '../components/DestinationCard';
import SkeletonCard from '../components/SkeletonCard';
import DataStateBadge, { DataStatePanel } from '../components/DataStateBadge';
import PageTransition from '../components/PageTransition';
import { useAuth } from '../context/AuthContext';
import { Heart, Compass } from 'lucide-react';

const WishlistPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [wishlist, setWishlist] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState(false);

  useEffect(() => {
    if (user) fetchWishlist();
    else setLoading(false);
  }, [user]);

  const fetchWishlist = async () => {
    setLoading(true);
    setErrorState(false);
    try {
      const res = await API.get('/wishlist');
      setWishlist(res.data.wishlist || []);
    } catch (e) {
      console.error(e);
      setErrorState(true);
    } finally {
      setLoading(false);
    }
  };

  const handleWishlistChange = (destId, isSaved) => {
    if (!isSaved) {
      setWishlist((prev) => prev.filter((d) => d.id !== destId));
    }
  };

  return (
    <PageTransition className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#CBB89E]/45 dark:border-[#CBB89E]/15 pb-6">
        <div className="space-y-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C7754E]">
            Personal Collection
          </span>
          <h1 className="font-editorial text-4xl sm:text-5xl font-semibold text-[#171A18] dark:text-[#F6F3EB] flex items-center gap-3">
            <Heart className="w-7 h-7 text-[#C7754E] fill-[#C7754E]" /> Saved Wishlist
          </h1>
          <p className="text-xs sm:text-sm text-[#48504B] dark:text-[#CBB89E]">
            Destinations synced to your TripDNA profile for future itineraries.
          </p>
        </div>
        <DataStateBadge state={errorState ? 'unavailable' : 'live'} label={`${wishlist.length} Saved`} />
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {Array(4).fill(0).map((_, i) => <SkeletonCard key={i} />)}
        </div>
      ) : errorState ? (
        <DataStatePanel
          state="unavailable"
          title="Unable to load wishlist"
          message="Could not retrieve saved destinations from the backend."
        />
      ) : wishlist.length === 0 ? (
        <DataStatePanel
          state="cached"
          title="Your Wishlist is Empty"
          message="Explore the catalog and tap the heart icon on any destination to save it here."
          action={
            <Link
              to="/explorer"
              className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-full bg-[#142D27] text-[#F6F3EB] text-xs font-semibold"
            >
              <Compass className="w-3.5 h-3.5" /> Explore Destinations
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {wishlist.map((dest) => (
            <DestinationCard
              key={dest.id}
              destination={dest}
              initialSaved={true}
              onWishlistChange={handleWishlistChange}
              onSelect={(d) => navigate('/itinerary', { state: { destination_name: d.name } })}
            />
          ))}
        </div>
      )}
    </PageTransition>
  );
};

export default WishlistPage;
