import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import DestinationCard from '../components/DestinationCard';
import MapComponent from '../components/MapComponent';
import Modal from '../components/Modal';
import API from '../services/api';
import { useNotification } from '../context/NotificationContext';
import { 
  Sparkles, Compass, Calendar, DollarSign, Users, Sun, 
  MapPin, ArrowRight, RefreshCw, CheckCircle2, Star, Hotel, Utensils 
} from 'lucide-react';

const RecommendationPage = () => {
  const navigate = useNavigate();
  const { addToast } = useNotification();

  const [step, setStep] = useState(1);
  const [budget, setBudget] = useState('Mid-Range');
  const [travelMonth, setTravelMonth] = useState('October');
  const [numDays, setNumDays] = useState(5);
  const [companion, setCompanion] = useState('Couple');
  const [climate, setClimate] = useState('Tropical');
  const [selectedInterests, setSelectedInterests] = useState(['Beach', 'Cultural', 'Food']);
  
  const [recommendations, setRecommendations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedDest, setSelectedDest] = useState(null);

  const interestOptions = [
    'Beach', 'Mountain', 'Adventure', 'Cultural', 'Historical',
    'Luxury', 'Family', 'Wildlife', 'Nightlife', 'Food',
    'Photography', 'Shopping'
  ];

  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  const toggleInterest = (item) => {
    if (selectedInterests.includes(item)) {
      setSelectedInterests(selectedInterests.filter(i => i !== item));
    } else {
      setSelectedInterests([...selectedInterests, item]);
    }
  };

  const handleGenerate = async () => {
    setLoading(true);
    try {
      const payload = {
        budget,
        travel_month: travelMonth,
        num_days: numDays,
        companion,
        climate,
        interests: selectedInterests
      };

      const res = await API.post('/recommend', payload);
      setRecommendations(res.data.recommendations || []);
      addToast('AI Match engine vector computation complete!', 'success');
      setStep(4); // Results step
    } catch (err) {
      console.error(err);
      addToast('Failed to generate recommendations.', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      
      {/* Header */}
      <div className="text-center space-y-3 max-w-3xl mx-auto">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-indigo-950/60 border border-indigo-500/40 text-indigo-300 text-xs font-bold">
          <Sparkles className="w-3.5 h-3.5 text-amber-400" /> Scikit-learn TF-IDF Cosine Similarity Engine
        </div>
        <h1 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight">
          AI Travel Personality <span className="gradient-text">Questionnaire</span>
        </h1>
        <p className="text-xs sm:text-sm text-slate-400">
          Answer a few quick questions about your trip style to generate 99% match personalized destination recommendations.
        </p>
      </div>

      {/* Wizard Progress Bar */}
      {step < 4 && (
        <div className="max-w-xl mx-auto flex items-center justify-between relative px-4">
          <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-1 bg-slate-800 z-0" />
          <div
            className="absolute left-0 top-1/2 -translate-y-1/2 h-1 bg-gradient-to-r from-blue-600 to-indigo-600 z-0 transition-all duration-300"
            style={{ width: `${((step - 1) / 2) * 100}%` }}
          />

          {[1, 2, 3].map(num => (
            <div
              key={num}
              className={`relative z-10 w-10 h-10 rounded-full font-bold text-sm flex items-center justify-center transition-all ${
                step >= num
                  ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white ring-4 ring-indigo-950 shadow-lg'
                  : 'bg-slate-800 text-slate-500'
              }`}
            >
              {num}
            </div>
          ))}
        </div>
      )}

      {/* Step Content Card */}
      {step < 4 && (
        <div className="max-w-2xl mx-auto glass-panel rounded-3xl p-6 sm:p-8 shadow-2xl border border-slate-700/80 space-y-6">
          <AnimatePresence mode="wait">
            
            {/* Step 1: Budget, Month, Days */}
            {step === 1 && (
              <motion.div
                key="step1"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <h3 className="text-xl font-bold text-white flex items-center gap-2">
                  <DollarSign className="w-5 h-5 text-emerald-400" /> Step 1: Trip Basics & Budget
                </h3>

                <div className="space-y-3">
                  <label className="block text-xs font-bold text-slate-300 uppercase">Budget Tier</label>
                  <div className="grid grid-cols-3 gap-3">
                    {['Budget', 'Mid-Range', 'Luxury'].map(b => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => setBudget(b)}
                        className={`p-3.5 rounded-2xl text-xs font-bold border transition-all ${
                          budget === b
                            ? 'bg-indigo-600 text-white border-indigo-400 shadow-lg shadow-indigo-500/30'
                            : 'glass-card text-slate-300 hover:bg-slate-800 border-slate-700'
                        }`}
                      >
                        {b}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-300 uppercase mb-2">Travel Month</label>
                    <select
                      value={travelMonth}
                      onChange={(e) => setTravelMonth(e.target.value)}
                      className="w-full p-3 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-sm focus:outline-none"
                    >
                      {months.map(m => <option key={m} value={m}>{m}</option>)}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-300 uppercase mb-2">Number of Days: {numDays}</label>
                    <input
                      type="range"
                      min="1"
                      max="21"
                      value={numDays}
                      onChange={(e) => setNumDays(parseInt(e.target.value))}
                      className="w-full accent-indigo-500 mt-2"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-4">
                  <button
                    onClick={() => setStep(2)}
                    className="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center gap-1.5"
                  >
                    Next Step <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>
            )}

            {/* Step 2: Companion & Climate */}
            {step === 2 && (
              <motion.div
                key="step2"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <h3 className="text-xl font-bold text-white flex items-center gap-2">
                  <Users className="w-5 h-5 text-indigo-400" /> Step 2: Companion & Climate
                </h3>

                <div className="space-y-3">
                  <label className="block text-xs font-bold text-slate-300 uppercase">Who are you traveling with?</label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {['Solo', 'Couple', 'Family', 'Friends'].map(c => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setCompanion(c)}
                        className={`p-3 rounded-2xl text-xs font-bold border transition-all ${
                          companion === c
                            ? 'bg-indigo-600 text-white border-indigo-400 shadow-lg'
                            : 'glass-card text-slate-300 border-slate-700'
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-3">
                  <label className="block text-xs font-bold text-slate-300 uppercase">Preferred Climate</label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {['Tropical', 'Cold', 'Temperate', 'Mediterranean', 'Desert'].map(cl => (
                      <button
                        key={cl}
                        type="button"
                        onClick={() => setClimate(cl)}
                        className={`p-3 rounded-2xl text-xs font-bold border transition-all ${
                          climate === cl
                            ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white border-indigo-400 shadow-lg'
                            : 'glass-card text-slate-300 border-slate-700'
                        }`}
                      >
                        {cl}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex justify-between pt-4">
                  <button
                    onClick={() => setStep(1)}
                    className="px-5 py-2.5 rounded-xl glass-panel text-slate-300 text-xs font-bold"
                  >
                    Back
                  </button>
                  <button
                    onClick={() => setStep(3)}
                    className="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center gap-1.5"
                  >
                    Next Step <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>
            )}

            {/* Step 3: Interests */}
            {step === 3 && (
              <motion.div
                key="step3"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <h3 className="text-xl font-bold text-white flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-amber-400" /> Step 3: Travel Personality Interests
                </h3>

                <p className="text-xs text-slate-400">Select all activities and vibes that excite you most for this trip:</p>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {interestOptions.map(item => {
                    const isSelected = selectedInterests.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => toggleInterest(item)}
                        className={`p-3 rounded-2xl text-xs font-semibold flex items-center justify-between border transition-all ${
                          isSelected
                            ? 'bg-indigo-600 text-white border-indigo-400 shadow-lg shadow-indigo-500/30'
                            : 'glass-card text-slate-300 border-slate-700'
                        }`}
                      >
                        <span>{item}</span>
                        {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-white shrink-0" />}
                      </button>
                    );
                  })}
                </div>

                <div className="flex justify-between pt-4">
                  <button
                    onClick={() => setStep(2)}
                    className="px-5 py-2.5 rounded-xl glass-panel text-slate-300 text-xs font-bold"
                  >
                    Back
                  </button>
                  <button
                    onClick={handleGenerate}
                    disabled={loading}
                    className="px-8 py-3.5 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 text-white font-extrabold text-sm shadow-xl shadow-indigo-500/40 hover:scale-105 transition-all flex items-center gap-2"
                  >
                    {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />} Generate AI Matches
                  </button>
                </div>
              </motion.div>
            )}

          </AnimatePresence>
        </div>
      )}

      {/* Step 4: AI Recommendations Display */}
      {step === 4 && (
        <div className="space-y-8">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 glass-panel p-6 rounded-3xl border border-indigo-500/30">
            <div>
              <h2 className="text-2xl font-extrabold text-white">Your AI-Tailored Destination Matches</h2>
              <p className="text-xs text-slate-400 mt-1">
                Computed via TF-IDF vector similarity for {companion} traveler in {travelMonth} with a {budget} budget.
              </p>
            </div>
            <button
              onClick={() => setStep(1)}
              className="px-4 py-2 rounded-xl glass-card text-xs font-bold text-indigo-300 hover:text-white border border-indigo-500/40 flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Retake Questionnaire
            </button>
          </div>

          {/* Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {recommendations.map((dest, idx) => (
              <DestinationCard
                key={dest.id || idx}
                destination={dest}
                onSelect={(d) => setSelectedDest(d)}
              />
            ))}
          </div>
        </div>
      )}

      {/* Destination Detailed Modal with Map, Hotels & Restaurants */}
      {selectedDest && (
        <Modal
          isOpen={!!selectedDest}
          onClose={() => setSelectedDest(null)}
          title={`AI Analysis: ${selectedDest.name}`}
          maxWidth="max-w-4xl"
        >
          <div className="space-y-6 text-slate-200">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <img src={selectedDest.image_url} alt={selectedDest.name} className="w-full h-64 object-cover rounded-2xl shadow-xl" />
              <div className="space-y-3">
                <span className="px-3 py-1 rounded-full bg-indigo-600 text-white text-xs font-bold">
                  {selectedDest.match_score || 98}% AI DNA Match
                </span>
                <h3 className="text-2xl font-bold text-white">{selectedDest.name}, {selectedDest.country}</h3>
                <p className="text-xs text-indigo-300 font-semibold leading-relaxed bg-indigo-950/60 p-3 rounded-xl border border-indigo-800/50">
                  💡 Match Reason: {selectedDest.reason}
                </p>
                <p className="text-xs text-slate-300 leading-relaxed">{selectedDest.description}</p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="bg-slate-800 p-2.5 rounded-lg">Best Time: <span className="text-emerald-400 font-bold">{selectedDest.best_season}</span></div>
                  <div className="bg-slate-800 p-2.5 rounded-lg">Est Cost: <span className="text-amber-400 font-bold">${selectedDest.avg_cost}/day</span></div>
                </div>
              </div>
            </div>

            {/* Interactive Leaflet Map */}
            <div>
              <h4 className="font-bold text-sm text-slate-100 mb-2">Location & Coordinates</h4>
              <MapComponent
                center={[selectedDest.latitude || 0, selectedDest.longitude || 0]}
                zoom={10}
                height="240px"
                markers={[
                  { lat: selectedDest.latitude || 0, lng: selectedDest.longitude || 0, title: selectedDest.name, image: selectedDest.image_url }
                ]}
              />
            </div>

            {/* Top Hotels & Restaurants */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="bg-slate-900/80 p-4 rounded-2xl border border-slate-800 space-y-2">
                <h5 className="font-bold text-indigo-300 flex items-center gap-1.5"><Hotel className="w-4 h-4" /> Recommended Stay</h5>
                {(selectedDest.hotels || []).slice(0, 2).map((h, i) => (
                  <div key={i} className="flex justify-between items-center p-2 rounded-lg bg-slate-800/60">
                    <span>{h.name}</span>
                    <span className="font-bold text-emerald-400">${h.price}/night</span>
                  </div>
                ))}
              </div>

              <div className="bg-slate-900/80 p-4 rounded-2xl border border-slate-800 space-y-2">
                <h5 className="font-bold text-indigo-300 flex items-center gap-1.5"><Utensils className="w-4 h-4" /> Top Food Spots</h5>
                {(selectedDest.restaurants || []).slice(0, 2).map((r, i) => (
                  <div key={i} className="flex justify-between items-center p-2 rounded-lg bg-slate-800/60">
                    <span>{r.name} ({r.cuisine})</span>
                    <span className="font-bold text-amber-400">{r.rating} ★</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-slate-800">
              <button
                onClick={() => {
                  setSelectedDest(null);
                  navigate('/itinerary', { state: { destination_name: selectedDest.name } });
                }}
                className="px-6 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-bold text-xs shadow-lg"
              >
                Build Day-Wise Itinerary for {selectedDest.name}
              </button>
            </div>
          </div>
        </Modal>
      )}

    </div>
  );
};

export default RecommendationPage;
