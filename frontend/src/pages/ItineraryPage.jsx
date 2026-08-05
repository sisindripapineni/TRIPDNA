import React, { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import API from '../services/api';
import { useNotification } from '../context/NotificationContext';
import { useAuth } from '../context/AuthContext';
import html2pdf from 'html2pdf.js';
import { 
  Calendar, Sun, Moon, Sunrise, Sunset, Download, 
  Printer, Save, Plus, Edit3, Trash2, Sparkles, MapPin 
} from 'lucide-react';

const ItineraryPage = () => {
  const location = useLocation();
  const { addToast } = useNotification();
  const { user } = useAuth();
  const itineraryRef = useRef(null);

  const initialDest = location.state?.destination_name || 'Bali';
  const [destName, setDestName] = useState(initialDest);
  const [numDays, setNumDays] = useState(3);
  const [itinerary, setItinerary] = useState([]);
  const [loading, setLoading] = useState(false);
  const [editingDay, setEditingDay] = useState(null);

  useEffect(() => {
    generateItinerary();
  }, [destName, numDays]);

  const generateItinerary = async () => {
    setLoading(true);
    try {
      const res = await API.post('/trips/generate-itinerary', {
        destination_name: destName,
        num_days: numDays
      });
      setItinerary(res.data.itinerary || []);
    } catch (err) {
      console.error(err);
      addToast('Failed to generate AI itinerary.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveTrip = async () => {
    if (!user) {
      addToast('Please login to save your itinerary.', 'info');
      return;
    }

    try {
      await API.post('/trips', {
        destination_name: destName,
        title: `TripDNA Itinerary - ${destName}`,
        num_days: numDays,
        day_itinerary: itinerary
      });
      addToast(`Itinerary for ${destName} saved to your Dashboard! 🎉`, 'success');
    } catch (err) {
      addToast('Failed to save trip.', 'error');
    }
  };

  const handleExportPDF = () => {
    if (!itineraryRef.current) return;
    addToast('Preparing printable PDF document...', 'info');

    const element = itineraryRef.current;
    const opt = {
      margin: 0.5,
      filename: `TripDNA_${destName.replace(/\s+/g, '_')}_Itinerary.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true },
      jsPDF: { unit: 'in', format: 'letter', orientation: 'portrait' }
    };

    try {
      if (typeof html2pdf === 'function') {
        html2pdf().from(element).set(opt).save();
      } else {
        window.print();
      }
    } catch (e) {
      console.warn('html2pdf fallback to window.print:', e);
      window.print();
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-8">
      
      {/* Top Controls */}
      <div className="glass-panel p-6 rounded-3xl border border-slate-700/60 space-y-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-white">AI Day-Wise Itinerary Generator</h1>
            <p className="text-xs text-slate-400 mt-1">Customize, edit, print, or download your daily travel schedule.</p>
          </div>

          <div className="flex flex-wrap gap-2 print:hidden">
            <button
              onClick={handleSaveTrip}
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-md"
            >
              <Save className="w-4 h-4" /> Save Itinerary
            </button>
            <button
              onClick={handleExportPDF}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-md"
            >
              <Download className="w-4 h-4" /> Download PDF
            </button>
            <button
              onClick={handlePrint}
              className="px-4 py-2.5 rounded-xl glass-card text-slate-200 hover:text-white font-bold text-xs flex items-center gap-1.5 border border-slate-700"
            >
              <Printer className="w-4 h-4" /> Print
            </button>
          </div>
        </div>

        {/* Input Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-800 print:hidden">
          <div>
            <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Destination</label>
            <input
              type="text"
              value={destName}
              onChange={(e) => setDestName(e.target.value)}
              placeholder="e.g. Bali, Kyoto, Paris, Manali"
              className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Duration: {numDays} Days</label>
            <input
              type="range"
              min="1"
              max="10"
              value={numDays}
              onChange={(e) => setNumDays(parseInt(e.target.value))}
              className="w-full accent-indigo-500 mt-2"
            />
          </div>

          <div className="flex items-end">
            <button
              onClick={generateItinerary}
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-bold text-xs shadow-md"
            >
              {loading ? 'Regenerating...' : 'Regenerate Itinerary'}
            </button>
          </div>
        </div>
      </div>

      {/* Exportable Printable Document Area */}
      <div ref={itineraryRef} className="space-y-6 bg-slate-950 p-6 sm:p-8 rounded-3xl border border-slate-800 shadow-2xl">
        <div className="text-center pb-6 border-b border-slate-800 space-y-2">
          <span className="px-3 py-1 rounded-full bg-indigo-950 text-indigo-400 text-xs font-bold border border-indigo-800">
            TripDNA Official Itinerary
          </span>
          <h2 className="text-3xl font-extrabold text-white">{numDays}-Day Dream Vacation in {destName}</h2>
          <p className="text-xs text-slate-400">Curated by TripDNA AI Engine • Printed on {new Date().toLocaleDateString()}</p>
        </div>

        <div className="space-y-6">
          {itinerary.map((dayItem) => (
            <div key={dayItem.day} className="glass-card p-6 rounded-2xl border border-slate-800 space-y-4">
              <div className="flex justify-between items-center pb-3 border-b border-slate-800/60">
                <h3 className="text-lg font-bold text-indigo-300 flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-indigo-400" /> {dayItem.title}
                </h3>
                <span className="text-xs font-semibold text-slate-400">Day {dayItem.day} of {numDays}</span>
              </div>

              {/* Time Slots */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                
                {/* Morning */}
                <div className="bg-slate-900/90 p-4 rounded-xl border border-slate-800/80 space-y-2">
                  <span className="text-xs font-bold text-amber-400 flex items-center gap-1.5 uppercase">
                    <Sunrise className="w-4 h-4" /> Morning
                  </span>
                  <p className="text-xs text-slate-300 leading-relaxed font-medium">
                    {dayItem.slots?.Morning || 'Breakfast & Morning Walk'}
                  </p>
                </div>

                {/* Afternoon */}
                <div className="bg-slate-900/90 p-4 rounded-xl border border-slate-800/80 space-y-2">
                  <span className="text-xs font-bold text-blue-400 flex items-center gap-1.5 uppercase">
                    <Sun className="w-4 h-4" /> Afternoon
                  </span>
                  <p className="text-xs text-slate-300 leading-relaxed font-medium">
                    {dayItem.slots?.Afternoon || 'Sightseeing & Local Lunch'}
                  </p>
                </div>

                {/* Evening */}
                <div className="bg-slate-900/90 p-4 rounded-xl border border-slate-800/80 space-y-2">
                  <span className="text-xs font-bold text-purple-400 flex items-center gap-1.5 uppercase">
                    <Sunset className="w-4 h-4" /> Evening
                  </span>
                  <p className="text-xs text-slate-300 leading-relaxed font-medium">
                    {dayItem.slots?.Evening || 'Sunset Viewpoint & Lounge'}
                  </p>
                </div>

                {/* Night */}
                <div className="bg-slate-900/90 p-4 rounded-xl border border-slate-800/80 space-y-2">
                  <span className="text-xs font-bold text-indigo-400 flex items-center gap-1.5 uppercase">
                    <Moon className="w-4 h-4" /> Night
                  </span>
                  <p className="text-xs text-slate-300 leading-relaxed font-medium">
                    {dayItem.slots?.Night || 'Dinner & Night Stroll'}
                  </p>
                </div>

              </div>
            </div>
          ))}
        </div>
      </div>

    </div>
  );
};

export default ItineraryPage;
