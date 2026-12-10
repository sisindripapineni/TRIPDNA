import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import DestinationCard from '../components/DestinationCard';
import DestinationImage from '../components/DestinationImage';
import DestinationAutocomplete from '../components/DestinationAutocomplete';
import SkeletonCard from '../components/SkeletonCard';
import Modal from '../components/Modal';
import DataStateBadge, { DataStatePanel } from '../components/DataStateBadge';
import LiveWeatherCard from '../components/LiveWeatherCard';
import API from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useLocalization } from '../context/LocalizationContext';
import { HERO_FEATURE_MEDIA } from '../services/mediaService';
import { MOTION_EASE } from '../theme/tokens';
import {
  Sparkles, Compass, Palmtree, Mountain, Users, Globe, Star,
  ArrowRight, Search, MapPin, Calendar, Landmark, SlidersHorizontal,
  ArrowUpRight
} from 'lucide-react';

const HomePage = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { formatMoney, prefs } = useLocalization();
  const indiaFirst = prefs.countryCode === 'IN';
  const shouldReduceMotion = useReducedMotion();

  const [popularDestinations, setPopularDestinations] = useState([]);
  const [personalizedMatches, setPersonalizedMatches] = useState([]);
  const [catalogTotal, setCatalogTotal] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingPersonal, setLoadingPersonal] = useState(false);
  const [activeCategory, setActiveCategory] = useState('All');
  const [selectedDest, setSelectedDest] = useState(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [prefBudget, setPrefBudget] = useState(
    user?.budget_pref === 'Moderate' ? 'Mid-Range' : user?.budget_pref || 'Mid-Range'
  );
  const [prefClimate, setPrefClimate] = useState(user?.climate_pref || 'Tropical');
  const [prefStyle, setPrefStyle] = useState(user?.travel_style || 'Couple');

  useEffect(() => {
    fetchCatalog();
  }, [indiaFirst]);

  useEffect(() => {
    fetchPersonalizedMatches(prefBudget, prefClimate, prefStyle);
  }, [prefBudget, prefClimate, prefStyle, indiaFirst]);

  const fetchCatalog = async () => {
    setLoading(true);
    try {
      const res = await API.get(`/destinations?limit=12&sort_by=${indiaFirst ? 'india_first' : 'popular'}`);
      const raw = res.data.destinations || [];
      setPopularDestinations(raw);
      if (typeof res.data.total === 'number') {
        setCatalogTotal(res.data.total);
      }
      Promise.all(
        raw.map(async (d) => {
          try {
            const hasCoords =
              d.latitude != null &&
              d.longitude != null &&
              Number.isFinite(Number(d.latitude)) &&
              Number.isFinite(Number(d.longitude));
            const params = hasCoords
              ? { city: d.name, lat: d.latitude, lon: d.longitude }
              : { city: d.name };
            const wRes = await API.get('/weather', { params });
            return { ...d, weather: wRes.data };
          } catch {
            return d;
          }
        })
      ).then((enriched) => setPopularDestinations(enriched));
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchPersonalizedMatches = async (budget, climate, companion) => {
    setLoadingPersonal(true);
    try {
      const res = await API.post('/recommend', {
        budget,
        climate,
        companion,
        interests: ['Cultural', 'Beach', 'Adventure'],
        scope: indiaFirst ? 'india_first' : 'worldwide',
      });
      setPersonalizedMatches((res.data.recommendations || []).slice(0, 3));
    } catch {
      setPersonalizedMatches([]);
    } finally {
      setLoadingPersonal(false);
    }
  };

  const handleHeroSearch = (e) => {
    e.preventDefault();
    navigate('/explorer', {
      state: {
        initialQuery: searchTerm.trim(),
        initialBudget: prefBudget,
        initialClimate: prefClimate,
      },
    });
  };

  const categories = [
    { name: 'All', icon: Globe },
    { name: 'Beach', icon: Palmtree },
    { name: 'Mountain', icon: Mountain },
    { name: 'Cultural', icon: Landmark },
    { name: 'Adventure', icon: Compass },
    { name: 'Family', icon: Users },
  ];

  const filteredDestinations =
    activeCategory === 'All'
      ? popularDestinations
      : popularDestinations.filter((d) =>
          (d.travel_type || []).some((t) => t.toLowerCase().includes(activeCategory.toLowerCase()))
        );

  const editorialSpotlight = popularDestinations.slice(0, 3);

  return (
    <div className="space-y-16 sm:space-y-20 pb-8">
      {/* 1. Immersive Travel Landscape Hero */}
      <section className="relative min-h-[84vh] flex items-end pb-12 sm:pb-16 pt-28 sm:pt-32 overflow-hidden bg-[#142D27]">
        <div className="absolute inset-0 z-0">
          <img
            src={HERO_FEATURE_MEDIA.url}
            alt={HERO_FEATURE_MEDIA.label}
            className="w-full h-full object-cover opacity-75"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#142D27] via-[#142D27]/55 to-[#142D27]/45" />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full space-y-8">
          <div className="max-w-3xl space-y-5">
            <motion.div
              initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: MOTION_EASE }}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#F6F3EB]/15 backdrop-blur-md border border-[#CBB89E]/40 text-[#E3D7C5] text-xs font-medium tracking-wider uppercase"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#C7754E]" />
              Curated Journeys • Intelligent Travel Planning
            </motion.div>

            <motion.h1
              initial={shouldReduceMotion ? false : { opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.75, delay: 0.1, ease: MOTION_EASE }}
              className="font-editorial text-4xl sm:text-6xl lg:text-7xl font-semibold text-[#F6F3EB] leading-[1.08]"
            >
              Journeys shaped around{' '}
              <span className="italic font-normal text-[#CBB89E]">your</span> travel signature.
            </motion.h1>

            <motion.p
              initial={shouldReduceMotion ? false : { opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.75, delay: 0.2, ease: MOTION_EASE }}
              className="text-sm sm:text-base text-[#E3D7C5]/90 max-w-xl leading-relaxed"
            >
              Discover {catalogTotal ? `${catalogTotal} real-world destinations` : 'curated destinations'} across India and worldwide, match destinations to your preferred climate and pace, and organize complete day-by-day itineraries.
            </motion.p>
          </div>

          <div className="flex flex-wrap gap-2 text-sm text-[#F6F3EB] font-semibold">{[['/flights','Flights'],['/trains','Trains'],['/stays','Hotels'],['/studio','AI Trips'],['/explorer','Explore 500+'],['/compare','Compare']].map(([path,title])=><Link key={path} to={path} className="rounded-full border border-white/40 bg-[#142D27]/50 px-4 py-2 hover:bg-[#C7754E]">{title}</Link>)}</div>
          {/* Search & Travel Preference Bar */}
          <motion.form
            onSubmit={handleHeroSearch}
            initial={shouldReduceMotion ? false : { opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, delay: 0.3, ease: MOTION_EASE }}
            className="bg-[#FCFBF8]/95 dark:bg-[#171A18]/95 backdrop-blur-xl rounded-3xl p-3 sm:p-4 border border-[#CBB89E]/60 dark:border-[#CBB89E]/25 shadow-editorial-dark"
          >
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
              <div className="md:col-span-4 relative">
                <DestinationAutocomplete
                  value={searchTerm}
                  onChange={(raw) => setSearchTerm(raw)}
                  onSelect={(item) => {
                    setSearchTerm(item.name);
                    navigate('/explorer', {
                      state: {
                        initialQuery: item.name,
                        initialBudget: prefBudget,
                        initialClimate: prefClimate,
                      },
                    });
                  }}
                  placeholder="Where to? (e.g. Munnar, Jaipur, Bombay, Bali)"
                  showCategoryChips={false}
                  inputClassName="w-full pl-10 pr-9 py-3 rounded-2xl bg-[#F6F3EB] dark:bg-[#1D2421] border border-[#CBB89E]/50 dark:border-[#CBB89E]/20 text-xs sm:text-sm text-[#171A18] dark:text-[#F6F3EB] placeholder:text-[#6C746F] focus:outline-none focus:border-[#C7754E]"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-[10px] uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] font-semibold px-2 mb-0.5">
                  Budget
                </label>
                <select
                  value={prefBudget}
                  onChange={(e) => setPrefBudget(e.target.value)}
                  aria-label="Select budget preference"
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F3EB] dark:bg-[#1D2421] border border-[#CBB89E]/40 dark:border-[#CBB89E]/20 text-xs font-semibold text-[#171A18] dark:text-[#F6F3EB] focus:outline-none"
                >
                  <option value="Budget">Budget</option>
                  <option value="Mid-Range">Mid-Range</option>
                  <option value="Luxury">Luxury</option>
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="block text-[10px] uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] font-semibold px-2 mb-0.5">
                  Climate
                </label>
                <select
                  value={prefClimate}
                  onChange={(e) => setPrefClimate(e.target.value)}
                  aria-label="Select climate preference"
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F3EB] dark:bg-[#1D2421] border border-[#CBB89E]/40 dark:border-[#CBB89E]/20 text-xs font-semibold text-[#171A18] dark:text-[#F6F3EB] focus:outline-none"
                >
                  <option value="Tropical">Tropical</option>
                  <option value="Mediterranean">Mediterranean</option>
                  <option value="Temperate">Temperate</option>
                  <option value="Cold">Cold / Alpine</option>
                  <option value="Desert">Desert</option>
                </select>
              </div>

              <div className="md:col-span-4 flex flex-col sm:flex-row gap-2">
                <button
                  type="submit"
                  className="flex-1 py-3 px-5 rounded-2xl bg-[#142D27] hover:bg-[#1D3E36] text-[#F6F3EB] text-xs font-semibold tracking-wide transition-colors flex items-center justify-center gap-2"
                >
                  Search Destinations <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <Link
                  to="/recommend"
                  className="py-3 px-5 rounded-2xl bg-[#C7754E] hover:bg-[#B2623D] text-[#F6F3EB] text-xs font-semibold tracking-wide transition-colors flex items-center justify-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" /> AI Planner
                </Link>
              </div>
            </div>
          </motion.form>
        </div>
      </section>

      {/* 2. Editorial Destination Discovery */}
      <section className="max-w-7xl mx-auto px-4 sm:px-8 py-8 space-y-6"><div className="flex flex-wrap justify-between items-end gap-4"><div><span className="text-[#C7754E] text-xs tracking-[.24em] uppercase">Curated journeys</span><h2 className="font-editorial text-4xl sm:text-5xl mt-2">Explore incredible India.</h2><p className="text-sm opacity-80 mt-2">Start close to home, or discover the world on your terms.</p></div><Link to="/studio" className="bg-[#142D27] text-white px-5 py-3 rounded-xl font-semibold">Build a journey →</Link></div><div className="grid grid-cols-2 md:grid-cols-3 gap-4">{[{name:'Munnar',title:'Hill country',sub:'Tea gardens · nature'},{name:'Goa',title:'Coastal escapes',sub:'Beaches · food'},{name:'Jaipur',title:'Royal heritage',sub:'Palaces · culture'},{name:'Ladakh',title:'Adventure',sub:'Mountains · road trips'},{name:'Kerala',title:'Slow travel',sub:'Backwaters · wellness'},{name:'Udaipur',title:'Romantic retreats',sub:'Lakes · architecture'}].map(d=><Link key={d.name} to="/itinerary" state={{destination_name:d.name}} className="group relative overflow-hidden rounded-2xl h-56 bg-[#142D27] text-white"><DestinationImage name={d.name}/><div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent"/><div className="absolute bottom-4 left-4"><p className="text-[10px] uppercase tracking-widest">{d.name}</p><h3 className="font-editorial text-2xl">{d.title}</h3><p className="text-xs">{d.sub}</p></div></Link>)}</div><div className="flex flex-wrap gap-3 text-sm"><Link className="underline" to="/discover">Live place explorer</Link><Link className="underline" to="/flights">Flight offers</Link><Link className="underline" to="/compare">Compare destinations</Link></div></section>
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#CBB89E]/45 dark:border-[#CBB89E]/15 pb-5">
          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C7754E]">
              Featured Destinations
            </span>
            <h2 className="font-editorial text-3xl sm:text-5xl font-semibold leading-tight text-[#171A18] dark:text-[#F6F3EB]">
              {indiaFirst ? 'Discover incredible India' : 'Destinations of enduring character'}
            </h2>
          </div>
          <div className="flex items-center gap-3">
            <DataStateBadge state="cached" label="Curated Catalog" />
            <Link
              to="/explorer"
              className="text-xs font-semibold text-[#142D27] dark:text-[#CBB89E] hover:text-[#C7754E] flex items-center gap-1"
            >
              Browse all places <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 h-96 rounded-3xl bg-[#EFEAE0] dark:bg-[#1D2421] animate-pulse" />
            <div className="lg:col-span-5 grid grid-rows-2 gap-6">
              <div className="h-44 rounded-3xl bg-[#EFEAE0] dark:bg-[#1D2421] animate-pulse" />
              <div className="h-44 rounded-3xl bg-[#EFEAE0] dark:bg-[#1D2421] animate-pulse" />
            </div>
          </div>
        ) : editorialSpotlight.length > 0 ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Lead Editorial Feature */}
            <article
              onClick={() => setSelectedDest(editorialSpotlight[0])}
              className="lg:col-span-7 relative rounded-3xl overflow-hidden min-h-[400px] group cursor-pointer border border-[#CBB89E]/40 dark:border-[#CBB89E]/15"
            >
              <DestinationImage
                name={editorialSpotlight[0].name}
                country={editorialSpotlight[0].country}
                climate={editorialSpotlight[0].climate}
                src={editorialSpotlight[0].image_url}
                priority={true}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#142D27] via-[#142D27]/35 to-transparent" />
              <div className="absolute bottom-6 left-6 right-6 text-[#F6F3EB] space-y-2">
                <div className="flex items-center gap-2 text-xs text-[#CBB89E] uppercase tracking-widest font-semibold">
                  <span>{editorialSpotlight[0].country}</span>
                  <span>•</span>
                  <span>{editorialSpotlight[0].best_season}</span>
                </div>
                <h3 className="font-editorial text-3xl sm:text-4xl font-semibold leading-snug">
                  {editorialSpotlight[0].name}
                </h3>
                <p className="text-xs sm:text-sm text-[#E3D7C5] max-w-xl line-clamp-2 leading-relaxed">
                  {editorialSpotlight[0].description}
                </p>
                <div className="pt-1 flex items-center gap-4 text-xs font-semibold">
                  <span>
                    Est. {formatMoney(editorialSpotlight[0].avg_cost, editorialSpotlight[0].base_currency || 'USD')}/day
                  </span>
                  {editorialSpotlight[0].avg_rating != null && (
                    <span className="flex items-center gap-1">
                      <Star className="w-3.5 h-3.5 text-[#C7754E] fill-[#C7754E]" />
                      {editorialSpotlight[0].avg_rating}
                    </span>
                  )}
                </div>
              </div>
            </article>

            {/* Secondary Stacked Features */}
            <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-6">
              {editorialSpotlight.slice(1, 3).map((dest) => (
                <article
                  key={dest.id}
                  onClick={() => setSelectedDest(dest)}
                  className="editorial-card rounded-3xl overflow-hidden grid grid-cols-5 cursor-pointer min-h-[188px]"
                >
                  <div className="col-span-2 relative overflow-hidden">
                    <DestinationImage
                      name={dest.name}
                      country={dest.country}
                      climate={dest.climate}
                      src={dest.image_url}
                      className="w-full h-full object-cover hover:scale-105 transition-transform duration-500"
                    />
                  </div>
                  <div className="col-span-3 p-5 flex flex-col justify-between">
                    <div className="space-y-1.5">
                      <span className="text-[10px] font-semibold uppercase tracking-widest text-[#C7754E]">
                        {dest.country} • {dest.climate}
                      </span>
                      <h3 className="font-editorial text-2xl font-semibold leading-snug text-[#171A18] dark:text-[#F6F3EB]">
                        {dest.name}
                      </h3>
                      <p className="text-xs text-[#48504B] dark:text-[#D9D2C5] line-clamp-2">
                        {dest.description}
                      </p>
                    </div>
                    <div className="flex items-center justify-between pt-3 border-t border-[#CBB89E]/35 dark:border-[#CBB89E]/15 text-xs">
                      <span className="font-bold text-[#142D27] dark:text-[#F6F3EB]">
                        {formatMoney(dest.avg_cost, dest.base_currency || 'USD')}/day
                      </span>
                      <span className="font-semibold text-[#C7754E] flex items-center gap-1">
                        Explore <ArrowUpRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        ) : (
          <DataStatePanel
            state="unavailable"
            title="Catalog Currently Unavailable"
            message="Connect the backend service to browse destination photography and travel guides."
          />
        )}
      </section>

      {/* 3. Personalized Recommendation Preview */}
      <section className="bg-[#142D27] text-[#F6F3EB] py-14 sm:py-16 border-y border-[#CBB89E]/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="flex items-center gap-2.5">
                <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#CBB89E]">
                  Personalized Discovery
                </span>
                <DataStateBadge state="estimated" label="Preference Match" />
              </div>
              <h2 className="font-editorial text-3xl sm:text-5xl font-semibold leading-tight">
                {user ? `Tailored for ${user.username}` : 'Recommended for your travel style'}
              </h2>
              <p className="text-xs sm:text-sm text-[#CBB89E]">
                Adjust your preferred budget, climate, and travel party below to preview tailored matches.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 bg-[#0E201C] p-2.5 rounded-2xl border border-[#CBB89E]/25">
              <SlidersHorizontal className="w-4 h-4 text-[#C7754E] ml-1.5" />
              <select
                value={prefBudget}
                onChange={(e) => setPrefBudget(e.target.value)}
                aria-label="Preference budget"
                className="px-3 py-1.5 rounded-xl bg-[#142D27] text-xs font-semibold text-[#F6F3EB] border border-[#CBB89E]/25 focus:outline-none"
              >
                <option value="Budget">Budget</option>
                <option value="Mid-Range">Mid-Range</option>
                <option value="Luxury">Luxury</option>
              </select>
              <select
                value={prefClimate}
                onChange={(e) => setPrefClimate(e.target.value)}
                aria-label="Preference climate"
                className="px-3 py-1.5 rounded-xl bg-[#142D27] text-xs font-semibold text-[#F6F3EB] border border-[#CBB89E]/25 focus:outline-none"
              >
                <option value="Tropical">Tropical</option>
                <option value="Mediterranean">Mediterranean</option>
                <option value="Temperate">Temperate</option>
                <option value="Cold">Cold</option>
                <option value="Desert">Desert</option>
              </select>
              <select
                value={prefStyle}
                onChange={(e) => setPrefStyle(e.target.value)}
                aria-label="Preference travel companion"
                className="px-3 py-1.5 rounded-xl bg-[#142D27] text-xs font-semibold text-[#F6F3EB] border border-[#CBB89E]/25 focus:outline-none"
              >
                <option value="Solo">Solo</option>
                <option value="Couple">Couple</option>
                <option value="Family">Family</option>
                <option value="Friends">Friends</option>
              </select>
            </div>
          </div>

          {loadingPersonal ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {Array(3).fill(0).map((_, i) => <SkeletonCard key={i} />)}
            </div>
          ) : personalizedMatches.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {personalizedMatches.map((dest) => (
                <DestinationCard
                  key={dest.id}
                  destination={dest}
                  onSelect={(d) => setSelectedDest(d)}
                />
              ))}
            </div>
          ) : (
            <DataStatePanel
              state="unavailable"
              title="Recommendations Unavailable"
              message="Could not reach the recommendation service right now."
            />
          )}

          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2 border-t border-[#CBB89E]/20">
            <p className="text-xs text-[#CBB89E]">
              Want deeper customization across travel month, duration, and preferred activities?
            </p>
            <Link
              to="/recommend"
              className="px-6 py-3 rounded-full bg-[#C7754E] hover:bg-[#B2623D] text-[#F6F3EB] text-xs font-semibold tracking-wide transition-colors inline-flex items-center gap-2"
            >
              Take Travel DNA Quiz <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* 4. Interactive Travel Categories */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-5">
          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C7754E]">
              Travel Experiences
            </span>
            <h2 className="font-editorial text-3xl sm:text-4xl font-semibold leading-tight text-[#171A18] dark:text-[#F6F3EB]">
              Explore by travel mood
            </h2>
          </div>

          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Travel Categories">
            {categories.map((cat) => {
              const Icon = cat.icon;
              const active = activeCategory === cat.name;
              return (
                <button
                  key={cat.name}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveCategory(cat.name)}
                  className={`px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all border ${
                    active
                      ? 'bg-[#142D27] text-[#F6F3EB] border-[#142D27] dark:bg-[#C7754E] dark:border-[#C7754E]'
                      : 'bg-[#FCFBF8] dark:bg-[#1D2421] text-[#48504B] dark:text-[#D9D2C5] border-[#CBB89E]/60 dark:border-[#CBB89E]/20 hover:border-[#C7754E]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" /> {cat.name}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {loading ? (
            Array(4).fill(0).map((_, i) => <SkeletonCard key={i} />)
          ) : filteredDestinations.length === 0 ? (
            <div className="col-span-full">
              <DataStatePanel
                state="cached"
                title="No matching destinations in preview"
                message={`No featured destinations matched "${activeCategory}". Open Destination Explorer to browse the full catalog.`}
                action={
                  <Link
                    to="/explorer"
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#142D27] text-[#F6F3EB] text-xs font-semibold"
                  >
                    Open Destination Explorer <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                }
              />
            </div>
          ) : (
            filteredDestinations.slice(0, 8).map((dest) => (
              <DestinationCard
                key={dest.id}
                destination={dest}
                onSelect={(d) => setSelectedDest(d)}
              />
            ))
          )}
        </div>
      </section>

      {/* 5. AI Trip Planner CTA */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="editorial-panel rounded-3xl p-8 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C7754E]">
              Complete Trip Planning
            </span>
            <h2 className="font-editorial text-3xl sm:text-5xl font-semibold text-[#171A18] dark:text-[#F6F3EB] leading-snug">
              From inspiration to a day-by-day travel plan.
            </h2>
            <p className="text-sm text-[#48504B] dark:text-[#D9D2C5] max-w-xl leading-relaxed">
              Match destinations to your travel preferences, arrange chronological daily schedules, estimate trip expenses in your local currency, and track your packing checklist.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                to="/itinerary"
                className="px-6 py-3 rounded-full bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] text-xs font-semibold transition-colors inline-flex items-center gap-2"
              >
                <Calendar className="w-4 h-4" /> Build Day-by-Day Itinerary
              </Link>
              <Link
                to="/budget"
                className="px-6 py-3 rounded-full bg-[#EFEAE0] dark:bg-[#142D27] text-[#171A18] dark:text-[#F6F3EB] border border-[#CBB89E]/70 dark:border-[#CBB89E]/25 hover:border-[#C7754E] text-xs font-semibold transition-colors"
              >
                Plan Trip Budget
              </Link>
            </div>
          </div>
          <div className="lg:col-span-5 grid grid-cols-2 gap-3 text-xs">
            {[
              { title: 'Travel DNA Quiz', desc: 'Match destinations to your budget, climate, and pace', to: '/recommend' },
              { title: 'Stays & Dining', desc: 'Browse accommodations and culinary venues by destination', to: '/stays' },
              { title: 'Atlas Map', desc: 'Explore destinations, hotels, and landmarks on the map', to: '/map' },
              { title: 'Budget Planner', desc: 'Estimate daily expenses in INR, USD, EUR, GBP, AED, or JPY', to: '/budget' },
            ].map((item) => (
              <Link
                key={item.title}
                to={item.to}
                className="editorial-card p-4 rounded-2xl space-y-1.5 group"
              >
                <div className="font-editorial text-lg font-semibold leading-snug text-[#142D27] dark:text-[#F6F3EB] group-hover:text-[#C7754E] transition-colors flex items-center justify-between">
                  {item.title}
                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                </div>
                <p className="text-[11px] text-[#48504B] dark:text-[#CBB89E] leading-relaxed">
                  {item.desc}
                </p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Destination Detail Modal */}
      {selectedDest && (
        <Modal
          isOpen={!!selectedDest}
          onClose={() => setSelectedDest(null)}
          title={selectedDest.name}
          subtitle={`${selectedDest.state ? `${selectedDest.state}, ` : ''}${selectedDest.country}`}
        >
          <div className="space-y-5">
            <div className="h-60 rounded-2xl overflow-hidden">
              <DestinationImage
                name={selectedDest.name}
                country={selectedDest.country}
                climate={selectedDest.climate}
                src={selectedDest.image_url}
              />
            </div>
            <p className="text-sm text-[#48504B] dark:text-[#D9D2C5] leading-relaxed">
              {selectedDest.description}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[#EFEAE0] dark:bg-[#142D27]">
                <span className="text-[10px] uppercase text-[#6C746F] dark:text-[#CBB89E] block">Country</span>
                <span className="font-semibold text-[#171A18] dark:text-[#F6F3EB]">{selectedDest.country}</span>
              </div>
              <div className="p-3 rounded-xl bg-[#EFEAE0] dark:bg-[#142D27]">
                <span className="text-[10px] uppercase text-[#6C746F] dark:text-[#CBB89E] block">Best Season</span>
                <span className="font-semibold text-[#171A18] dark:text-[#F6F3EB]">{selectedDest.best_season}</span>
              </div>
              <div className="p-3 rounded-xl bg-[#EFEAE0] dark:bg-[#142D27]">
                <span className="text-[10px] uppercase text-[#6C746F] dark:text-[#CBB89E] block">Est. Cost / Day</span>
                <span className="font-semibold text-[#C7754E]">
                  {formatMoney(selectedDest.avg_cost, selectedDest.base_currency || 'USD')}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#EFEAE0] dark:bg-[#142D27]">
                <span className="text-[10px] uppercase text-[#6C746F] dark:text-[#CBB89E] block">Climate</span>
                <span className="font-semibold text-[#171A18] dark:text-[#F6F3EB]">{selectedDest.climate}</span>
              </div>
            </div>
            <LiveWeatherCard
              weather={selectedDest.weather}
              cityLabel={selectedDest.name}
              onRetry={async () => {
                try {
                  const hasCoords =
                    selectedDest.latitude != null &&
                    selectedDest.longitude != null &&
                    Number.isFinite(Number(selectedDest.latitude)) &&
                    Number.isFinite(Number(selectedDest.longitude));
                  const params = hasCoords
                    ? { city: selectedDest.name, lat: selectedDest.latitude, lon: selectedDest.longitude }
                    : { city: selectedDest.name };
                  const wRes = await API.get('/weather', { params });
                  setSelectedDest((prev) => (prev ? { ...prev, weather: wRes.data } : prev));
                } catch (e) {
                  setSelectedDest((prev) =>
                    prev
                      ? {
                          ...prev,
                          weather: e?.response?.data || {
                            status: 'unavailable',
                            error_type: 'network_error',
                            error: 'Unable to fetch live weather.',
                          },
                        }
                      : prev
                  );
                }
              }}
            />
            <div className="flex flex-wrap justify-end gap-3 pt-3 border-t border-[#CBB89E]/40 dark:border-[#CBB89E]/15">
              <button
                type="button"
                onClick={() => {
                  const dest = selectedDest;
                  setSelectedDest(null);
                  navigate('/map', { state: { focusDestination: dest } });
                }}
                className="px-5 py-2.5 rounded-full bg-[#EFEAE0] dark:bg-[#142D27] text-[#171A18] dark:text-[#F6F3EB] text-xs font-semibold flex items-center gap-1.5"
              >
                <MapPin className="w-3.5 h-3.5 text-[#C7754E]" /> View on Map
              </button>
              <button
                type="button"
                onClick={() => {
                  const name = selectedDest.name;
                  setSelectedDest(null);
                  navigate('/itinerary', { state: { destination_name: name } });
                }}
                className="px-6 py-2.5 rounded-full bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] font-semibold text-xs transition-colors"
              >
                Plan Itinerary for {selectedDest.name}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};

export default HomePage;
