import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import DestinationCard from '../components/DestinationCard';
import DestinationImage from '../components/DestinationImage';
import DestinationAutocomplete from '../components/DestinationAutocomplete';
import MapComponent from '../components/MapComponent';
import Modal from '../components/Modal';
import DataStateBadge, { DataStatePanel } from '../components/DataStateBadge';
import PageTransition from '../components/PageTransition';
import PlannerHero from '../components/PlannerHero';
import API from '../services/api';
import { useNotification } from '../context/NotificationContext';
import { useLocalization } from '../context/LocalizationContext';
import {
  Sparkles, DollarSign, Users, ArrowRight, RefreshCw,
  CheckCircle2, Hotel, Utensils, Calendar
} from 'lucide-react';

const RecommendationPage = () => {
  const navigate = useNavigate();
  const { addToast } = useNotification();
  const { formatMoney, prefs } = useLocalization();
  const [scope, setScope] = useState(prefs.countryCode === 'IN' ? 'india_first' : 'worldwide');
  const shouldReduceMotion = useReducedMotion();

  const [step, setStep] = useState(1);
  const [budget, setBudget] = useState('Mid-Range');
  const [travelMonth, setTravelMonth] = useState('October');
  const [numDays, setNumDays] = useState(5);
  const [companion, setCompanion] = useState('Couple');
  const [climate, setClimate] = useState('Tropical');
  const [selectedInterests, setSelectedInterests] = useState(['Beach', 'Cultural', 'Food']);
  const [quickJumpDest, setQuickJumpDest] = useState('');

  const [recommendations, setRecommendations] = useState([]);
  const [international,setInternational]=useState([]);
  const interestPhoto={Beach:'Goa',Mountain:'Manali',Adventure:'Ladakh',Cultural:'Jaipur',Historical:'Rome',Luxury:'Dubai',Family:'Singapore',Wildlife:'Wildlife',Nightlife:'Tokyo',Food:'Kyoto',Photography:'Photography',Shopping:'Paris'};
  const [loading, setLoading] = useState(false);
  const [errorState, setErrorState] = useState(false);
  const [selectedDest, setSelectedDest] = useState(null);

  const interestOptions = [
    'Beach', 'Mountain', 'Adventure', 'Cultural', 'Historical',
    'Luxury', 'Family', 'Wildlife', 'Nightlife', 'Food',
    'Photography', 'Shopping',
  ];

  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];

  const toggleInterest = (item) => {
    setSelectedInterests((prev) =>
      prev.includes(item) ? prev.filter((i) => i !== item) : [...prev, item]
    );
  };

  const handleGenerate = async () => {
    setLoading(true);
    setErrorState(false);
    try {
      const res = await API.post('/recommend', {
        budget,
        travel_month: travelMonth,
        num_days: numDays,
        companion,
        climate,
        interests: selectedInterests,
        scope,
      });
      setRecommendations(res.data.recommendations || []);setInternational(res.data.international_alternatives||[]);
      addToast('Your personalized destination matches are ready.', 'success');
      setStep(4);
    } catch (err) {
      console.error(err);
      setErrorState(true);
      addToast('Unable to generate destination matches.', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <PageTransition className="planner-canvas max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      <PlannerHero destination="Munnar" eyebrow="Travel DNA · Discover your next escape" title="A journey as unique as you." subtitle="Start close to home or explore the world. Tell us what you love and discover destinations that match your travel style." />
      <div className="text-center space-y-3 max-w-3xl mx-auto">
        <div className="flex justify-center">
          <DataStateBadge state="estimated" label="Preference Match Scoring" />
        </div>
        <h1 className="font-editorial text-4xl sm:text-5xl font-semibold leading-tight text-[#171A18] dark:text-[#F6F3EB]">
          Travel DNA <span className="italic text-[#C7754E]">Trip Planner</span>
        </h1>
        <p className="text-xs sm:text-sm text-[#48504B] dark:text-[#CBB89E] max-w-xl mx-auto">
          Share your preferred budget tier, travel season, companions, and favorite experiences to discover destinations that fit your style.
        </p>
        <div className="max-w-md mx-auto pt-2 text-left">
          <DestinationAutocomplete
            value={quickJumpDest}
            onChange={(raw) => setQuickJumpDest(raw)}
            onSelect={(item) => {
              setQuickJumpDest(item.name);
              navigate('/itinerary', { state: { destination_name: item.name, num_days: numDays } });
            }}
            placeholder="Already have a destination in mind? Search to plan directly…"
            showCategoryChips={false}
          />
        </div>
      </div>

      {/* Stepper */}
      {step < 4 && (
        <div className="max-w-lg mx-auto flex items-center justify-between relative px-4">
          <div className="absolute left-6 right-6 top-1/2 -translate-y-1/2 h-0.5 bg-[#CBB89E]/45 dark:bg-[#CBB89E]/20 z-0" />
          <div
            className="absolute left-6 top-1/2 -translate-y-1/2 h-0.5 bg-[#C7754E] z-0 transition-all duration-300"
            style={{ width: `${((step - 1) / 2) * 85}%` }}
          />
          {[
            { num: 1, label: 'Basics' },
            { num: 2, label: 'Climate' },
            { num: 3, label: 'Interests' },
          ].map((item) => (
            <div key={item.num} className="relative z-10 flex flex-col items-center gap-1.5">
              <div
                className={`w-9 h-9 rounded-full font-semibold text-xs flex items-center justify-center transition-all border ${
                  step >= item.num
                    ? 'bg-[#142D27] text-[#F6F3EB] border-[#142D27] dark:bg-[#C7754E] dark:border-[#C7754E]'
                    : 'bg-[#FCFBF8] dark:bg-[#1D2421] text-[#6C746F] border-[#CBB89E]/60'
                }`}
              >
                {item.num}
              </div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E]">
                {item.label}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Questionnaire Panel */}
      {step < 4 && (
        <div className="max-w-3xl mx-auto editorial-panel rounded-3xl p-6 sm:p-10">
          <AnimatePresence mode="wait">
            {step === 1 && (
              <motion.div
                key="step1"
                initial={shouldReduceMotion ? false : { opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={shouldReduceMotion ? undefined : { opacity: 0, x: -16 }}
                className="space-y-6"
              >
                <h2 className="font-editorial text-2xl font-semibold flex items-center gap-2">
                  <DollarSign className="w-5 h-5 text-[#C7754E]" /> Step 1: Trip Scope & Budget
                </h2>

                <div className="space-y-2">
                  <label htmlFor="destination-scope" className="block text-xs font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E]">Where to explore</label>
                  <select id="destination-scope" value={scope} onChange={e => setScope(e.target.value)} className="w-full p-3 rounded-xl editorial-input text-sm">
                    <option value="india_first">India first, then worldwide</option>
                    <option value="india_only">India only</option>
                    <option value="worldwide">Worldwide — best matches</option>
                    <option value="international">International — outside India</option>
                  </select>
                </div>
                <div className="space-y-2.5">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E]">
                    Budget Tier
                  </label>
                  <div className="grid grid-cols-3 gap-3">
                    {['Budget', 'Mid-Range', 'Luxury'].map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => setBudget(b)}
                        className={`p-3.5 rounded-2xl text-xs font-semibold border transition-all ${
                          budget === b
                            ? 'bg-[#142D27] text-[#F6F3EB] border-[#142D27] dark:bg-[#C7754E] dark:border-[#C7754E]'
                            : 'bg-[#F6F3EB] dark:bg-[#171A18] text-[#171A18] dark:text-[#F6F3EB] border-[#CBB89E]/60 dark:border-[#CBB89E]/20 hover:border-[#C7754E]'
                        }`}
                      >
                        {b}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-2">
                      Travel Month
                    </label>
                    <select
                      value={travelMonth}
                      onChange={(e) => setTravelMonth(e.target.value)}
                      className="w-full p-3 rounded-xl editorial-input text-sm"
                    >
                      {months.map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-2">
                      Trip Length: {numDays} Days
                    </label>
                    <input
                      type="range"
                      min="1"
                      max="21"
                      value={numDays}
                      onChange={(e) => setNumDays(parseInt(e.target.value, 10))}
                      className="w-full accent-[#C7754E] mt-3"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="px-6 py-3 rounded-full bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] font-semibold text-xs flex items-center gap-2 transition-colors"
                  >
                    Continue <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>
            )}

            {step === 2 && (
              <motion.div
                key="step2"
                initial={shouldReduceMotion ? false : { opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={shouldReduceMotion ? undefined : { opacity: 0, x: -16 }}
                className="space-y-6"
              >
                <h2 className="font-editorial text-2xl font-semibold flex items-center gap-2">
                  <Users className="w-5 h-5 text-[#C7754E]" /> Step 2: Who Is Traveling & Climate
                </h2>

                <div className="space-y-2.5">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E]">
                    Travel Group
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {['Solo', 'Couple', 'Family', 'Friends'].map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setCompanion(c)}
                        className={`p-3 rounded-2xl text-xs font-semibold border transition-all ${
                          companion === c
                            ? 'bg-[#142D27] text-[#F6F3EB] border-[#142D27] dark:bg-[#C7754E] dark:border-[#C7754E]'
                            : 'bg-[#F6F3EB] dark:bg-[#171A18] border-[#CBB89E]/60 dark:border-[#CBB89E]/20'
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E]">
                    Preferred Climate
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {['Tropical', 'Cold', 'Temperate', 'Mediterranean', 'Desert'].map((cl) => (
                      <button
                        key={cl}
                        type="button"
                        onClick={() => setClimate(cl)}
                        className={`p-3 rounded-2xl text-xs font-semibold border transition-all ${
                          climate === cl
                            ? 'bg-[#142D27] text-[#F6F3EB] border-[#142D27] dark:bg-[#C7754E] dark:border-[#C7754E]'
                            : 'bg-[#F6F3EB] dark:bg-[#171A18] border-[#CBB89E]/60 dark:border-[#CBB89E]/20'
                        }`}
                      >
                        {cl}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="px-5 py-2.5 rounded-full bg-[#EFEAE0] dark:bg-[#142D27] text-xs font-semibold"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="px-6 py-3 rounded-full bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] font-semibold text-xs flex items-center gap-2 transition-colors"
                  >
                    Continue <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>
            )}

            {step === 3 && (
              <motion.div
                key="step3"
                initial={shouldReduceMotion ? false : { opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={shouldReduceMotion ? undefined : { opacity: 0, x: -16 }}
                className="space-y-6"
              >
                <h2 className="font-editorial text-2xl font-semibold flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-[#C7754E]" /> Step 3: Experiences & Interests
                </h2>
                <p className="text-xs text-[#48504B] dark:text-[#CBB89E]">
                  Choose the travel experiences you enjoy most:
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {interestOptions.map((item) => {
                    const isSelected = selectedInterests.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => toggleInterest(item)}
                        aria-pressed={isSelected} className={`relative overflow-hidden h-36 rounded-2xl border-2 text-white ${isSelected?'border-[#C7754E] ring-2 ring-[#C7754E]/50':'border-transparent'}`}
                      >
                        <div className="absolute inset-0"><DestinationImage name={interestPhoto[item]} priority /></div><div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent"/><span className="absolute bottom-3 left-3 font-semibold">{item}</span>{isSelected&&<CheckCircle2 className="absolute right-3 top-3 w-6 h-6 bg-[#142D27] rounded-full"/>}
                      </button>
                    );
                  })}
                </div>

                <div className="flex justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="px-5 py-2.5 rounded-full bg-[#EFEAE0] dark:bg-[#142D27] text-xs font-semibold"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={handleGenerate}
                    disabled={loading}
                    className="px-7 py-3 rounded-full bg-[#C7754E] hover:bg-[#B2623D] text-[#F6F3EB] font-semibold text-xs flex items-center gap-2 transition-colors disabled:opacity-50"
                  >
                    {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                    Find My Destinations
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Results View */}
      {step === 4 && (
        <div className="space-y-8">
          <div className="editorial-panel rounded-3xl p-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h2 className="font-editorial text-2xl sm:text-3xl font-semibold">
                  {scope === "india_first" ? "Your matches · India first" : "Your recommended destinations"}
                </h2>
                <DataStateBadge state="estimated" label={`${recommendations.length} Matches`} />
              </div>
              <p className="text-xs text-[#48504B] dark:text-[#CBB89E]">
                {companion} • {travelMonth} • {numDays} days • {budget} • {climate}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setStep(1)}
              className="px-5 py-2.5 rounded-full bg-[#EFEAE0] dark:bg-[#142D27] text-xs font-semibold flex items-center gap-1.5 border border-[#CBB89E]/50"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Adjust Preferences
            </button>
          </div>

          <div className="editorial-panel rounded-2xl p-5"><h3 className="font-editorial text-2xl">Your Travel DNA</h3><p className="text-xs opacity-80 mt-2">Selected experiences, not a psychological assessment or model accuracy.</p><div className="flex flex-wrap gap-2 mt-3">{selectedInterests.map(x=><span className="rounded-full bg-[#CBB89E]/25 px-3 py-2 text-sm" key={x}>{x}</span>)}</div></div>
          {!errorState && recommendations.length === 0 ? (
            <DataStatePanel state="cached" title="No destinations found" message="Try another region or adjust your preferences." />
          ) : errorState ? (
            <DataStatePanel
              state="unavailable"
              title="Recommendations unavailable"
              message="Could not reach the trip planning service. Please try again."
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {recommendations.map((dest, idx) => (
                <DestinationCard
                  key={dest.id || idx}
                  destination={dest}
                  onSelect={(d) => setSelectedDest(d)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {step===4&&international.length>0&&<section className="space-y-4"><h2 className="font-editorial text-3xl">Beyond India · international alternatives</h2><div className="grid sm:grid-cols-3 gap-4">{international.map(d=><DestinationCard key={d.id} destination={d} onSelect={setSelectedDest}/>)}</div></section>}
      {/* Destination Modal */}
      {selectedDest && (
        <Modal
          isOpen={!!selectedDest}
          onClose={() => setSelectedDest(null)}
          title={selectedDest.name}
          subtitle={`Preference Match: ${selectedDest.match_score}%`}
          maxWidth="max-w-4xl"
        >
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="h-64 rounded-2xl overflow-hidden">
                <DestinationImage
                  name={selectedDest.name}
                  country={selectedDest.country}
                  climate={selectedDest.climate}
                  src={selectedDest.image_url}
                />
              </div>
              <div className="space-y-3">
                <span className="inline-block px-3 py-1 rounded-full bg-[#C7754E] text-[#F6F3EB] text-xs font-semibold">
                  {selectedDest.match_score}% Style Match
                </span>
                <p className="text-xs p-3 rounded-xl bg-[#EFEAE0] dark:bg-[#142D27] border border-[#CBB89E]/50 dark:border-[#CBB89E]/20 leading-relaxed">
                  {selectedDest.reason}
                </p>
                <p className="text-xs sm:text-sm text-[#48504B] dark:text-[#D9D2C5] leading-relaxed">
                  {selectedDest.description}
                </p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-[#EFEAE0] dark:bg-[#142D27]">
                    Best Season: <strong>{selectedDest.best_season}</strong>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#EFEAE0] dark:bg-[#142D27]">
                    Est. Cost: <strong className="text-[#C7754E]">
                      {formatMoney(selectedDest.avg_cost, selectedDest.base_currency || 'USD')}/day
                    </strong>
                  </div>
                </div>
              </div>
            </div>

            <MapComponent
              center={[selectedDest.latitude || 0, selectedDest.longitude || 0]}
              zoom={10}
              height="220px"
              markers={[
                {
                  lat: selectedDest.latitude || 0,
                  lng: selectedDest.longitude || 0,
                  title: selectedDest.name,
                  subtitle: selectedDest.country,
                  image: selectedDest.image_url,
                },
              ]}
            />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-2xl bg-[#EFEAE0]/70 dark:bg-[#142D27]/50 border border-[#CBB89E]/40 dark:border-[#CBB89E]/15 space-y-2">
                <h5 className="font-semibold flex items-center gap-1.5 text-[#142D27] dark:text-[#CBB89E]">
                  <Hotel className="w-4 h-4 text-[#C7754E]" /> Suggested Stays
                </h5>
                {(selectedDest.hotels || []).length > 0 ? (
                  selectedDest.hotels.slice(0, 2).map((h, i) => (
                    <div key={i} className="flex justify-between items-center p-2 rounded-lg bg-[#FCFBF8] dark:bg-[#171A18]">
                      <span>{h.name}</span>
                      <span className="font-semibold text-[#C7754E]">
                        {formatMoney(h.price ?? h.price_per_night, h.currency || 'USD')}/night
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="text-[11px] text-[#6C746F]">No stays listed for this entry.</p>
                )}
              </div>

              <div className="p-4 rounded-2xl bg-[#EFEAE0]/70 dark:bg-[#142D27]/50 border border-[#CBB89E]/40 dark:border-[#CBB89E]/15 space-y-2">
                <h5 className="font-semibold flex items-center gap-1.5 text-[#142D27] dark:text-[#CBB89E]">
                  <Utensils className="w-4 h-4 text-[#C7754E]" /> Local Dining
                </h5>
                {(selectedDest.restaurants || []).length > 0 ? (
                  selectedDest.restaurants.slice(0, 2).map((r, i) => (
                    <div key={i} className="flex justify-between items-center p-2 rounded-lg bg-[#FCFBF8] dark:bg-[#171A18]">
                      <span>{r.name} ({r.cuisine})</span>
                      <span className="font-semibold text-[#C7754E]">{r.price || r.price_range}</span>
                    </div>
                  ))
                ) : (
                  <p className="text-[11px] text-[#6C746F]">No dining venues listed for this entry.</p>
                )}
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-[#CBB89E]/40 dark:border-[#CBB89E]/15">
              <button
                type="button"
                onClick={() => {
                  const name = selectedDest.name;
                  setSelectedDest(null);
                  navigate('/itinerary', { state: { destination_name: name, num_days: numDays } });
                }}
                className="px-6 py-2.5 rounded-full bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] font-semibold text-xs flex items-center gap-1.5 transition-colors"
              >
                <Calendar className="w-3.5 h-3.5" /> Build {numDays}-Day Itinerary
              </button>
            </div>
          </div>
        </Modal>
      )}
    </PageTransition>
  );
};

export default RecommendationPage;
