import React, { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import API from '../services/api';
import { useNotification } from '../context/NotificationContext';
import { useAuth } from '../context/AuthContext';
import DestinationImage from '../components/DestinationImage';
import DestinationAutocomplete from '../components/DestinationAutocomplete';
import JourneyIntelligencePanel from '../components/JourneyIntelligencePanel';
import DataStateBadge, { DataStatePanel } from '../components/DataStateBadge';
import PageTransition from '../components/PageTransition';
import PlannerHero from '../components/PlannerHero';
import { trackItineraryCreate, tracePerformance } from '../services/firebase';
import {
  Calendar, Sun, Moon, Sunrise, Sunset, Download, Printer, Save, RefreshCw, Edit3, Check
} from 'lucide-react';

const PERIOD_ORDER = [
  { key: 'morning', label: 'Morning', defaultTime: '08:30 AM - 11:30 AM', Icon: Sunrise },
  { key: 'afternoon', label: 'Afternoon', defaultTime: '01:00 PM - 03:30 PM', Icon: Sun },
  { key: 'evening', label: 'Evening', defaultTime: '04:30 PM - 07:00 PM', Icon: Sunset },
  { key: 'night', label: 'Night', defaultTime: '08:00 PM - 09:30 PM', Icon: Moon },
];

function getChronologicalSlots(dayItem) {
  if (Array.isArray(dayItem.timeline) && dayItem.timeline.length > 0) {
    return dayItem.timeline.map((entry) => {
      const match = PERIOD_ORDER.find((p) => entry.period.toLowerCase().includes(p.key)) || PERIOD_ORDER[0];
      return {
        label: entry.period,
        time: entry.time || match.defaultTime,
        activity: entry.activity,
        Icon: match.Icon,
      };
    });
  }

  const entries = Object.entries(dayItem.slots || {});
  return PERIOD_ORDER.map((period) => {
    const found = entries.find(([k]) => k.toLowerCase().includes(period.key));
    if (!found) return null;
    return {
      label: period.label,
      time: period.defaultTime,
      activity: found[1],
      Icon: period.Icon,
    };
  }).filter(Boolean);
}

const ItineraryPage = () => {
  const location = useLocation();
  const { addToast, refreshNotifications } = useNotification();
  const { user } = useAuth();
  const itineraryRef = useRef(null);

  const initialDest = location.state?.destination_name || 'Munnar';
  const initialDays = location.state?.num_days || 3;
  const [originName, setOriginName] = useState('Chennai');
  const [destName, setDestName] = useState(initialDest);
  const [numDays, setNumDays] = useState(initialDays);
  const [itinerary, setItinerary] = useState([]);
  const [intelligence, setIntelligence] = useState(null);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorState, setErrorState] = useState(false);
  const [activeDay, setActiveDay] = useState(1);
  const requestId = useRef(0);

  useEffect(() => {
    if (location.state?.savedItinerary?.length) {
      setItinerary(location.state.savedItinerary);
      setActiveDay(1);
      fetchIntelligence(initialDest, originName, initialDays);
    } else {
      generateItinerary();
    }
  }, []);

  const fetchIntelligence = async (dest, origin, days) => {
    try {
      const res = await API.get('/live/journey/intelligence', {
        params: { destination: dest, origin, days },
      });
      setIntelligence(res.data);
    } catch {
      setIntelligence(null);
    }
  };

  const generateItinerary = async () => {
    const id = ++requestId.current;
    setLoading(true);
    setItinerary([]);
    setErrorState(false);
    setActiveDay(1);
    try {
      const [itinRes, intelRes] = await tracePerformance('itinerary_page_generate', () =>
        Promise.allSettled([
          API.post('/trips/generate-itinerary', {
            destination_name: destName,
            num_days: numDays,
          }),
          API.get('/live/journey/intelligence', {
            params: { destination: destName, origin: originName, days: numDays },
          }),
        ])
      );
      trackItineraryCreate({
        destination: destName,
        days: Number(numDays),
        mode: 'itinerary_page',
      });
      if (id !== requestId.current) return;
      if (itinRes.status === 'fulfilled') {
        setItinerary(itinRes.value.data.itinerary || []);
      } else {
        throw itinRes.reason;
      }
      if (intelRes.status === 'fulfilled') {
        setIntelligence(intelRes.value.data);
      }
    } catch (err) {
      if (id !== requestId.current) return;
      console.error(err);
      setErrorState(true);
      addToast('Unable to generate itinerary right now.', 'error');
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  };

  const updateSlotActivity = (dayNumber, slotLabel, newActivity) => {
    setItinerary((prev) =>
      prev.map((d) => {
        if (d.day !== dayNumber) return d;
        const nextSlots = { ...(d.slots || {}), [slotLabel]: newActivity };
        const nextTimeline = Array.isArray(d.timeline)
          ? d.timeline.map((t) => (t.period === slotLabel ? { ...t, activity: newActivity } : t))
          : d.timeline;
        return { ...d, slots: nextSlots, timeline: nextTimeline };
      })
    );
  };

  const handleSaveTrip = async () => {
    if (!user) {
      addToast('Sign in to save this itinerary to My Trips.', 'info');
      return;
    }

    try {
      await API.post('/trips', {
        destination_name: destName,
        title: `${numDays}-Day ${destName} Itinerary`,
        num_days: numDays,
        itinerary,
      });
      refreshNotifications?.();
      addToast(`Itinerary for ${destName} saved to My Trips.`, 'success');
    } catch {
      addToast('Failed to save trip.', 'error');
    }
  };

  const handleExportPDF = async () => {
    if (!itineraryRef.current) return;
    addToast('Preparing printable PDF itinerary...', 'info');
    const opt = {
      margin: 0.45,
      filename: `TripDNA_${destName.replace(/\s+/g, '_')}_Itinerary.pdf`,
      pagebreak: { mode: ['css', 'legacy'] },
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true },
      jsPDF: { unit: 'in', format: 'letter', orientation: 'portrait' },
    };

    try {
      const [mod, { isNativePlatform, saveAndShareNativePdf }] = await Promise.all([
        import('html2pdf.js'),
        import('../services/nativeAndroid'),
      ]);
      const html2pdf = mod?.default || mod;
      if (typeof html2pdf === 'function') {
        const node = itineraryRef.current;
        node.classList.add('planner-export');
        if (isNativePlatform()) {
          try {
            const dataUri = await html2pdf().from(node).set(opt).outputPdf('datauristring');
            const shared = await saveAndShareNativePdf({
              filename: opt.filename,
              base64Data: dataUri,
              title: `${numDays}-Day ${destName} Itinerary`,
            });
            node.classList.remove('planner-export');
            if (shared.ok) {
              addToast('Itinerary PDF ready to save or share.', 'success');
            } else {
              addToast(shared.error || 'Unable to share PDF itinerary.', 'error');
            }
          } catch {
            node.classList.remove('planner-export');
            addToast('Unable to generate PDF on device.', 'error');
          }
          return;
        }
        html2pdf().from(node).set(opt).save().then(
          () => node.classList.remove('planner-export'),
          () => {
            node.classList.remove('planner-export');
            window.print();
          }
        );
      } else {
        window.print();
      }
    } catch {
      window.print();
    }
  };

  return (
    <PageTransition className="planner-canvas max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      <PlannerHero destination={destName} eyebrow="Your journey · Travel planner" title="Turn your plans into memories." subtitle="Build a day-by-day journey, discover places to explore and keep your travel plans together." />
      <div className="editorial-panel p-6 sm:p-8 rounded-3xl space-y-6">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C7754E]">
                Route Planner
              </span>
              <DataStateBadge state="estimated" label="Suggested Schedule" />
            </div>
            <h1 className="font-editorial text-3xl sm:text-5xl font-semibold leading-tight text-[#171A18] dark:text-[#F6F3EB]">
              Day-by-Day Itinerary
            </h1>
            <p className="text-xs sm:text-sm text-[#48504B] dark:text-[#CBB89E]">
              Chronological morning-to-night travel schedules ready to save or export as PDF.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 print:hidden">
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              disabled={loading || !itinerary.length}
              className={`px-4 py-2.5 rounded-full font-semibold text-xs flex items-center gap-1.5 border transition-colors ${
                editing
                  ? 'bg-[#C7754E] text-[#F6F3EB] border-[#C7754E]'
                  : 'bg-[#EFEAE0] dark:bg-[#142D27] text-[#171A18] dark:text-[#F6F3EB] border-[#CBB89E]/50'
              }`}
            >
              {editing ? <Check className="w-3.5 h-3.5" /> : <Edit3 className="w-3.5 h-3.5" />}
              {editing ? 'Done Editing' : 'Edit Itinerary'}
            </button>
            <button
              type="button"
              onClick={handleSaveTrip}
              disabled={loading || !itinerary.length}
              className="px-4 py-2.5 rounded-full bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] font-semibold text-xs flex items-center gap-1.5 transition-colors"
            >
              <Save className="w-3.5 h-3.5" /> Save Trip
            </button>
            <button
              type="button"
              onClick={handleExportPDF}
              disabled={loading || !itinerary.length}
              className="px-4 py-2.5 rounded-full bg-[#C7754E] hover:bg-[#B2623D] text-[#F6F3EB] font-semibold text-xs flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5" /> Download PDF
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2.5 rounded-full bg-[#EFEAE0] dark:bg-[#142D27] text-[#171A18] dark:text-[#F6F3EB] font-semibold text-xs flex items-center gap-1.5 border border-[#CBB89E]/50"
            >
              <Printer className="w-3.5 h-3.5" /> Print
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 pt-4 border-t border-[#CBB89E]/40 dark:border-[#CBB89E]/15 print:hidden">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1.5">
              Origin City
            </label>
            <DestinationAutocomplete
              value={originName}
              onChange={(raw) => setOriginName(raw)}
              onSelect={(item) => setOriginName(item.name)}
              placeholder="e.g. Chennai, Delhi, Mumbai"
              showCategoryChips={false}
              inputClassName="w-full pl-10 pr-8 py-2.5 rounded-xl editorial-input text-sm"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1.5">
              Destination
            </label>
            <DestinationAutocomplete
              value={destName}
              onChange={(raw) => { setDestName(raw); setItinerary([]); ++requestId.current; setLoading(false); setErrorState(false); }}
              onSelect={(item) => { setDestName(item.name); setItinerary([]); ++requestId.current; setLoading(false); setErrorState(false); }}
              placeholder="e.g. Munnar, Goa, Jaipur, Leh"
              inputClassName="w-full pl-10 pr-8 py-2.5 rounded-xl editorial-input text-sm"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1.5">
              Duration: {numDays} Days
            </label>
            <input
              type="range"
              min="1"
              max="10"
              value={numDays}
              onChange={(e) => { setNumDays(parseInt(e.target.value, 10)); setItinerary([]); ++requestId.current; setLoading(false); setErrorState(false); }}
              className="w-full accent-[#C7754E] mt-2.5"
            />
          </div>

          <div className="flex items-end">
            <button
              type="button"
              onClick={generateItinerary}
              disabled={loading || !destName.trim()}
              className="w-full py-2.5 px-5 rounded-full bg-[#142D27] hover:bg-[#1D3E36] text-[#F6F3EB] font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              {loading ? 'Composing...' : 'Build my itinerary'}
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <div role="status" className="editorial-panel rounded-3xl p-10 text-center">Preparing your suggested journey…</div>
      ) : errorState ? (
        <DataStatePanel
          state="unavailable"
          title="Itinerary service unavailable"
          message="Could not generate schedule right now."
        />
      ) : !itinerary.length ? (
        <div className="editorial-panel rounded-3xl p-8 text-center">Choose a destination and build your itinerary.</div>
      ) : (
        <div ref={itineraryRef} className="editorial-panel rounded-3xl overflow-hidden">
          <div className="relative h-56 overflow-hidden">
            <DestinationImage name={destName} className="w-full h-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#142D27] via-[#142D27]/55 to-transparent" />
            <div className="absolute bottom-6 left-6 right-6 text-[#F6F3EB] flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div>
                <span className="text-[11px] uppercase tracking-[0.2em] text-[#CBB89E] font-semibold">
                  TripDNA Travel Plan
                </span>
                <h2 className="font-editorial text-3xl sm:text-5xl font-semibold leading-snug mt-1">
                  {numDays}-Day Journey in {destName}
                </h2>
              </div>
              <span className="text-xs text-[#E3D7C5]">
                Prepared {new Date().toLocaleDateString()}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 px-6 pt-6 print:hidden" aria-label="Itinerary days">
            {itinerary.map(d => <button type="button" key={d.day} aria-pressed={activeDay === d.day} onClick={() => setActiveDay(d.day)} className={`px-4 py-2 rounded-full border text-sm ${activeDay === d.day ? 'bg-[#142D27] text-white' : 'border-[#CBB89E] hover:border-[#C7754E]'}`}>Day {d.day}</button>)}
          </div>
          <div className="p-6 sm:p-8 space-y-6">
            {itinerary.map((dayItem) => {
              const orderedSlots = getChronologicalSlots(dayItem);
              return (
                <div
                  key={dayItem.day}
                  className={`planner-day p-5 sm:p-6 rounded-2xl bg-[#F6F3EB] dark:bg-[#171A18] border border-[#CBB89E]/45 dark:border-[#CBB89E]/15 space-y-4 ${activeDay === dayItem.day ? "" : "planner-day-inactive"}`}
                >
                  <div className="flex justify-between items-center pb-3 border-b border-[#CBB89E]/40 dark:border-[#CBB89E]/15">
                    <h3 className="font-editorial text-2xl font-semibold text-[#142D27] dark:text-[#F6F3EB] flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-[#C7754E]" /> {dayItem.title}
                    </h3>
                    <span className="text-xs font-semibold text-[#6C746F] dark:text-[#CBB89E]">
                      Day {dayItem.day} / {numDays}
                    </span>
                  </div>

                  {/* Strictly Chronological: Morning -> Afternoon -> Evening -> Night */}
                  <div className="planner-timeline space-y-0">
                    {orderedSlots.map((slot, sIdx) => {
                      const Icon = slot.Icon;
                      return (
                        <div
                          key={`${slot.label}-${sIdx}`}
                          className="planner-stop relative pl-9 sm:pl-12 py-5 border-b border-[#CBB89E]/40 last:border-0 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11px] font-semibold text-[#C7754E] flex items-center gap-1.5 uppercase tracking-wide">
                              <Icon className="w-3.5 h-3.5 shrink-0" /> {slot.label}
                            </span>
                            <span className="text-[10px] text-[#6C746F] dark:text-[#CBB89E]">
                              {slot.time}
                            </span>
                          </div>
                          {editing ? (
                            <input
                              type="text"
                              value={slot.activity}
                              onChange={(e) => updateSlotActivity(dayItem.day, slot.label, e.target.value)}
                              className="w-full rounded-xl border border-[#CBB89E]/70 bg-white dark:bg-[#1D2421] px-3 py-2 text-sm font-medium"
                            />
                          ) : (
                            <p className="font-editorial text-xl sm:text-2xl text-[#171A18] dark:text-[#F6F3EB] leading-relaxed font-medium">
                              {slot.activity}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {intelligence && <JourneyIntelligencePanel intelligence={intelligence} />}
    </PageTransition>
  );
};

export default ItineraryPage;
