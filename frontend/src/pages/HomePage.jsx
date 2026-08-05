import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import DestinationCard from '../components/DestinationCard';
import SkeletonCard from '../components/SkeletonCard';
import Modal from '../components/Modal';
import API from '../services/api';
import { 
  Sparkles, Compass, Palmtree, Mountain, Compass as AdventureIcon, 
  Users, Globe, Star, ArrowRight, ShieldCheck, Zap, Heart 
} from 'lucide-react';

const HomePage = () => {
  const navigate = useNavigate();
  const [popularDestinations, setPopularDestinations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState('All');
  const [selectedDest, setSelectedDest] = useState(null);

  useEffect(() => {
    fetchDestinations();
  }, []);

  const fetchDestinations = async () => {
    try {
      const res = await API.get('/destinations?limit=8&sort_by=rating');
      setPopularDestinations(res.data.destinations || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const categories = [
    { name: 'All', icon: Globe },
    { name: 'Beach', icon: Palmtree },
    { name: 'Mountain', icon: Mountain },
    { name: 'Adventure', icon: AdventureIcon },
    { name: 'Family', icon: Users },
  ];

  const filteredDestinations = activeCategory === 'All'
    ? popularDestinations
    : popularDestinations.filter(d => (d.travel_type || []).includes(activeCategory));

  return (
    <div className="space-y-20 pb-16">
      
      {/* Hero Section */}
      <section className="relative min-h-[85vh] flex items-center justify-center overflow-hidden pt-8">
        {/* Hero Background Image & Blur Overlay */}
        <div className="absolute inset-0 z-0">
          <img
            src="https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=1920&q=80"
            alt="TripDNA Travel"
            className="w-full h-full object-cover opacity-25 scale-105 animate-pulse-slow"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-slate-900/60 via-slate-900/90 to-slate-900" />
        </div>

        {/* Hero Content */}
        <div className="relative z-10 max-w-5xl mx-auto px-4 text-center space-y-8">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full glass-panel border border-indigo-500/40 text-indigo-300 text-sm font-semibold shadow-glow"
          >
            <Sparkles className="w-4 h-4 text-amber-400 animate-spin-slow" />
            AI-Powered Personalized Travel Discovery Engine
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.2 }}
            className="text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight text-white leading-tight"
          >
            Discover Your Perfect <br className="hidden sm:inline" />
            <span className="gradient-text">Destination with AI</span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.4 }}
            className="text-lg sm:text-xl text-slate-300 max-w-2xl mx-auto leading-relaxed"
          >
            TripDNA analyzes your unique travel personality, budget preferences, and preferred climate to craft your dream itinerary in seconds.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.6 }}
            className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4"
          >
            <Link
              to="/recommend"
              className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 text-white font-bold text-base shadow-xl shadow-indigo-500/30 hover:scale-105 transition-all flex items-center justify-center gap-2 group"
            >
              <Sparkles className="w-5 h-5" /> Start Planning <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </Link>
            <Link
              to="/explorer"
              className="w-full sm:w-auto px-8 py-4 rounded-2xl glass-panel text-slate-200 hover:text-white font-bold text-base border border-slate-700 hover:border-indigo-500/50 hover:bg-slate-800/60 transition-all flex items-center justify-center gap-2"
            >
              <Compass className="w-5 h-5 text-indigo-400" /> Explore Destinations
            </Link>
          </motion.div>

          {/* Quick Metrics */}
          <div className="pt-12 grid grid-cols-2 md:grid-cols-4 gap-4 max-w-3xl mx-auto">
            <div className="glass-card p-4 rounded-2xl text-center">
              <span className="block text-2xl font-extrabold text-white">1,000+</span>
              <span className="text-xs text-slate-400 font-medium">Curated Destinations</span>
            </div>
            <div className="glass-card p-4 rounded-2xl text-center">
              <span className="block text-2xl font-extrabold text-indigo-400">99.4%</span>
              <span className="text-xs text-slate-400 font-medium">AI Match Accuracy</span>
            </div>
            <div className="glass-card p-4 rounded-2xl text-center">
              <span className="block text-2xl font-extrabold text-emerald-400">50,000+</span>
              <span className="text-xs text-slate-400 font-medium">Happy Travelers</span>
            </div>
            <div className="glass-card p-4 rounded-2xl text-center">
              <span className="block text-2xl font-extrabold text-amber-400">4.9 ★</span>
              <span className="text-xs text-slate-400 font-medium">User Rating</span>
            </div>
          </div>
        </div>
      </section>

      {/* Category Tabs & Popular Destinations */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
          <div>
            <h2 className="text-3xl font-extrabold text-white">Popular Destinations</h2>
            <p className="text-slate-400 text-sm mt-1">Handpicked top-rated places loved by our global travel community.</p>
          </div>

          {/* Category Filter Pills */}
          <div className="flex flex-wrap gap-2">
            {categories.map(cat => {
              const Icon = cat.icon;
              return (
                <button
                  key={cat.name}
                  onClick={() => setActiveCategory(cat.name)}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all ${
                    activeCategory === cat.name
                      ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/30 border border-indigo-400/40'
                      : 'glass-panel text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" /> {cat.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {loading ? (
            Array(4).fill(0).map((_, i) => <SkeletonCard key={i} />)
          ) : (
            filteredDestinations.map(dest => (
              <DestinationCard
                key={dest.id}
                destination={dest}
                onSelect={(d) => setSelectedDest(d)}
              />
            ))
          )}
        </div>
      </section>

      {/* Testimonials */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="text-center space-y-2">
          <h2 className="text-3xl font-extrabold text-white">Loved by Global Travelers</h2>
          <p className="text-slate-400 text-sm">See how TripDNA transformed dream vacations into seamless reality.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="glass-card p-6 rounded-3xl space-y-4">
            <div className="flex gap-1 text-amber-400">
              {Array(5).fill(0).map((_, i) => <Star key={i} className="w-4 h-4 fill-amber-400" />)}
            </div>
            <p className="text-sm text-slate-300 italic leading-relaxed">
              "The AI Recommendation engine matched us to Zermatt, Switzerland perfectly based on our cold climate preference and skiing interest!"
            </p>
            <div className="flex items-center gap-3 pt-2">
              <img src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=100&q=80" alt="Sophia" className="w-10 h-10 rounded-full object-cover ring-2 ring-indigo-500" />
              <div>
                <h4 className="text-sm font-bold text-white">Sophia Martinez</h4>
                <span className="text-xs text-slate-400">Solo Adventurer</span>
              </div>
            </div>
          </div>

          <div className="glass-card p-6 rounded-3xl space-y-4">
            <div className="flex gap-1 text-amber-400">
              {Array(5).fill(0).map((_, i) => <Star key={i} className="w-4 h-4 fill-amber-400" />)}
            </div>
            <p className="text-sm text-slate-300 italic leading-relaxed">
              "The Day-wise Itinerary Generator saved me hours of research for our family trip to Bali. Exporting the PDF itinerary was super convenient!"
            </p>
            <div className="flex items-center gap-3 pt-2">
              <img src="https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=100&q=80" alt="Marcus" className="w-10 h-10 rounded-full object-cover ring-2 ring-indigo-500" />
              <div>
                <h4 className="text-sm font-bold text-white">Marcus Vance</h4>
                <span className="text-xs text-slate-400">Family Traveler</span>
              </div>
            </div>
          </div>

          <div className="glass-card p-6 rounded-3xl space-y-4">
            <div className="flex gap-1 text-amber-400">
              {Array(5).fill(0).map((_, i) => <Star key={i} className="w-4 h-4 fill-amber-400" />)}
            </div>
            <p className="text-sm text-slate-300 italic leading-relaxed">
              "The Budget Planner pie charts kept us right on track during our Amalfi Coast honeymoon. Best travel tool I've used in years."
            </p>
            <div className="flex items-center gap-3 pt-2">
              <img src="https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=100&q=80" alt="Elena" className="w-10 h-10 rounded-full object-cover ring-2 ring-indigo-500" />
              <div>
                <h4 className="text-sm font-bold text-white">Elena & David</h4>
                <span className="text-xs text-slate-400">Honeymooners</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Destination Detail Modal */}
      {selectedDest && (
        <Modal
          isOpen={!!selectedDest}
          onClose={() => setSelectedDest(null)}
          title={selectedDest.name}
        >
          <div className="space-y-4 text-slate-200">
            <img src={selectedDest.image_url} alt={selectedDest.name} className="w-full h-56 object-cover rounded-2xl" />
            <p className="text-sm leading-relaxed">{selectedDest.description}</p>
            <div className="grid grid-cols-2 gap-4 text-xs font-semibold">
              <div className="bg-slate-800 p-3 rounded-xl">Country: <span className="text-indigo-400">{selectedDest.country}</span></div>
              <div className="bg-slate-800 p-3 rounded-xl">Best Season: <span className="text-emerald-400">{selectedDest.best_season}</span></div>
              <div className="bg-slate-800 p-3 rounded-xl">Avg Cost/Day: <span className="text-amber-400">${selectedDest.avg_cost}</span></div>
              <div className="bg-slate-800 p-3 rounded-xl">Climate: <span className="text-blue-400">{selectedDest.climate}</span></div>
            </div>
            <div className="flex justify-end gap-3 pt-4">
              <button
                onClick={() => {
                  setSelectedDest(null);
                  navigate('/itinerary', { state: { destination_name: selectedDest.name } });
                }}
                className="px-6 py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-xs"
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

export default HomePage;
