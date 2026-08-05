import React, { useState, useEffect } from 'react';
import API from '../services/api';
import DestinationCard from '../components/DestinationCard';
import SkeletonCard from '../components/SkeletonCard';
import { Heart, Compass } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Link } from 'react-router-dom';

const WishlistPage = () => {
  const { user } = useAuth();
  const [wishlist, setWishlist] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user) fetchWishlist();
    else setLoading(false);
  }, [user]);

  const fetchWishlist = async () => {
    try {
      const res = await API.get('/wishlist');
      setWishlist(res.data.wishlist || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  if (!user) {
    return (
      <div className="max-w-md mx-auto my-16 p-8 glass-panel rounded-3xl text-center space-y-4">
        <Heart className="w-12 h-12 text-rose-500 mx-auto animate-bounce" />
        <h2 className="text-xl font-bold text-white">Login to View Wishlist</h2>
        <p className="text-xs text-slate-400">Save your dream places and access them anytime on any device.</p>
        <Link to="/login" className="inline-block px-6 py-3 rounded-xl bg-indigo-600 text-white font-bold text-xs">
          Log In Now
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      
      <div>
        <h1 className="text-3xl font-extrabold text-white flex items-center gap-2">
          <Heart className="w-7 h-7 text-rose-500 fill-rose-500" /> Saved Travel Wishlist
        </h1>
        <p className="text-xs text-slate-400 mt-1">Destinations you favorited for future dream trips.</p>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {Array(4).fill(0).map((_, i) => <SkeletonCard key={i} />)}
        </div>
      ) : wishlist.length === 0 ? (
        <div className="text-center py-16 glass-panel rounded-3xl space-y-4">
          <Compass className="w-12 h-12 text-slate-600 mx-auto" />
          <h3 className="text-xl font-bold text-white">Your Wishlist is Empty</h3>
          <p className="text-xs text-slate-400">Explore destinations and click the heart icon to save places here.</p>
          <Link to="/explorer" className="inline-block px-6 py-3 rounded-xl bg-indigo-600 text-white font-bold text-xs">
            Explore Destinations
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {wishlist.map(dest => (
            <DestinationCard key={dest.id} destination={dest} />
          ))}
        </div>
      )}

    </div>
  );
};

export default WishlistPage;
