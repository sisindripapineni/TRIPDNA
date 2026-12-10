import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';
import { useLocalization } from '../context/LocalizationContext';
import API from '../services/api';
import DestinationCard from '../components/DestinationCard';
import DestinationImage from '../components/DestinationImage';
import DataStateBadge, { DataStatePanel } from '../components/DataStateBadge';
import LiveWeatherCard from '../components/LiveWeatherCard';
import PageTransition from '../components/PageTransition';
import {
  Chart as ChartJS, CategoryScale, LinearScale, BarElement,
  Title, Tooltip, Legend
} from 'chart.js';
import { Bar } from 'react-chartjs-2';
import {
  Compass, Calendar, Heart, DollarSign, Sparkles, CheckSquare,
  ArrowUpRight, Edit3, Thermometer, Wind, Droplets, Trash2,
  Bell, Map as MapIcon, User as UserIcon, Shield, Send
} from 'lucide-react';

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

const DashboardPage = () => {
  const { user } = useAuth();
  const { addToast, refreshNotifications } = useNotification();
  const { formatMoney, convertAmount, prefs } = useLocalization();
  const navigate = useNavigate();

  const [trips, setTrips] = useState([]);
  const [wishlist, setWishlist] = useState([]);
  const [recommendations, setRecommendations] = useState([]);
  const [weather, setWeather] = useState(null);
  const [weatherCity, setWeatherCity] = useState('');
  const [weatherTarget, setWeatherTarget] = useState(null);
  const [loading, setLoading] = useState(true);
  const [aiQuery, setAiQuery] = useState('');
  const [aiReply, setAiReply] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);

  useEffect(() => {
    fetchDashboardData();
  }, [user]);

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      const budgetTier =
        user?.budget_pref === 'Moderate' ? 'Mid-Range' : user?.budget_pref || 'Mid-Range';

      const [tripsRes, wishRes, recRes] = await Promise.all([
        API.get('/trips').catch(() => ({ data: { trips: [] } })),
        API.get('/wishlist').catch(() => ({ data: { wishlist: [] } })),
        API.post('/recommend', {
          budget: budgetTier,
          climate: user?.climate_pref || 'Tropical',
          companion: user?.travel_style || 'Solo',
          interests: ['Cultural', 'Beach', 'Adventure'],
        }).catch(() => ({ data: { recommendations: [] } })),
      ]);

      const fetchedTrips = tripsRes.data?.trips || [];
      const fetchedWishlist = wishRes.data?.wishlist || [];
      const fetchedRecs = (recRes.data?.recommendations || []).slice(0, 3);

      setTrips(fetchedTrips);
      setWishlist(fetchedWishlist);
      setRecommendations(fetchedRecs);

      const targetCity =
        fetchedTrips[0]?.destination_name ||
        fetchedWishlist[0]?.name ||
        fetchedRecs[0]?.name ||
        '';
      if (targetCity) {
        setWeatherCity(targetCity);
        const targetObj = [...fetchedWishlist, ...fetchedRecs].find(
          (d) => d?.name?.toLowerCase() === targetCity.toLowerCase()
        );
        const hasCoords =
          targetObj?.latitude != null &&
          targetObj?.longitude != null &&
          Number.isFinite(Number(targetObj.latitude)) &&
          Number.isFinite(Number(targetObj.longitude));
        const params = hasCoords
          ? { city: targetCity, lat: targetObj.latitude, lon: targetObj.longitude }
          : { city: targetCity };
        setWeatherTarget(params);
        const wRes = await API.get('/weather', { params }).catch((e) => ({
          data: e?.response?.data || { status: 'unavailable', error_type: 'network_error', error: 'Weather lookup failed.' },
        }));
        if (wRes?.data) setWeather(wRes.data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteTrip = async (tripId) => {
    try {
      await API.delete(`/trips/${tripId}`);
      setTrips((prev) => prev.filter((t) => t.id !== tripId));
      refreshNotifications?.();
      addToast('Saved trip removed.', 'info');
    } catch {
      addToast('Failed to delete trip.', 'error');
    }
  };

  const handleQuickAssistant = async (e) => {
    e.preventDefault();
    if (!aiQuery.trim() || aiLoading) return;
    setAiLoading(true);
    try {
      const res = await API.post('/chatbot/ask', { message: aiQuery.trim() });
      setAiReply({
        text: res.data.reply,
        state: res.data.source === 'gemini_ai' ? 'live' : 'estimated',
      });
      setAiQuery('');
    } catch {
      setAiReply({
        text: 'Travel assistant is currently unavailable.',
        state: 'unavailable',
      });
    } finally {
      setAiLoading(false);
    }
  };

  const tripValues=trips.map(t=>convertAmount(Number(t.budget)||0,t.budget_currency||'USD'));
  const totalCommittedBudget=tripValues.some(x=>x.unavailable)?null:tripValues.reduce((acc,x)=>acc+(x.value||0),0);

  const tripBudgetChart =
    trips.length > 0
      ? {
          labels: trips.map((t) => t.destination_name),
          datasets: [
            {
              label: `Trip Budget (${prefs.currency})`,
              data: tripValues.map(x=>x.unavailable?null:Math.round(x.value??0)),
              backgroundColor: '#C7754E',
              borderRadius: 8,
            },
          ],
        }
      : null;

  const sidebarLinks = [
    { name: 'Travel DNA Quiz', to: '/recommend', icon: Sparkles },
    { name: 'AI Journey Studio', to: '/studio', icon: Sparkles },
    { name: 'Live Companion', to: '/live', icon: Calendar },
    { name: 'Day-by-Day Itinerary', to: '/itinerary', icon: Calendar },
    { name: 'Saved Places', to: '/wishlist', icon: Heart },
    { name: 'Packing Checklist', to: '/checklist', icon: CheckSquare },
    { name: 'Budget Planner', to: '/budget', icon: DollarSign },
    { name: 'Atlas Map', to: '/map', icon: MapIcon },
    { name: 'Briefings', to: '/notifications', icon: Bell },
    { name: 'Travel Profile', to: '/profile', icon: UserIcon },
  ];

  if (user?.role === 'admin') {
    sidebarLinks.push({ name: 'Admin Console', to: '/admin', icon: Shield });
  }

  return (
    <PageTransition className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <aside className="lg:col-span-3 editorial-panel rounded-3xl p-5 space-y-6 lg:sticky lg:top-24">
          <div className="flex items-center gap-3 pb-5 border-b border-[#CBB89E]/40 dark:border-[#CBB89E]/15">
            <img
              src={user?.profile_pic}
              alt={user?.username}
              className="w-12 h-12 rounded-full object-cover border-2 border-[#C7754E]"
            />
            <div className="min-w-0">
              <h2 className="font-editorial text-xl font-semibold truncate text-[#171A18] dark:text-[#F6F3EB]">
                {user?.username || 'Traveler'}
              </h2>
              <p className="text-[11px] text-[#6C746F] dark:text-[#CBB89E] truncate">
                {user?.travel_style} • {user?.budget_pref}
              </p>
            </div>
          </div>

          <nav aria-label="My Trips Navigation" className="space-y-1">
            {sidebarLinks.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold text-[#48504B] dark:text-[#D9D2C5] hover:bg-[#EFEAE0] dark:hover:bg-[#142D27] hover:text-[#142D27] dark:hover:text-[#F6F3EB] transition-colors"
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 text-[#C7754E]" />
                    {item.name}
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5 opacity-50" />
                </Link>
              );
            })}
          </nav>

          <div className="p-4 rounded-2xl bg-[#142D27] text-[#F6F3EB] space-y-2.5">
            <span className="text-[10px] uppercase tracking-wider text-[#CBB89E] font-semibold block">
              Destination Weather
            </span>
            <LiveWeatherCard
              dark
              compact
              weather={weather}
              cityLabel={weatherCity}
              onRetry={
                weatherTarget
                  ? async () => {
                      const wRes = await API.get('/weather', { params: weatherTarget }).catch((e) => ({
                        data: e?.response?.data || { status: 'unavailable', error_type: 'network_error', error: 'Weather lookup failed.' },
                      }));
                      if (wRes?.data) setWeather(wRes.data);
                    }
                  : null
              }
            />
          </div>
        </aside>

        <div className="lg:col-span-9 space-y-8">
          <div className="editorial-panel rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-5">
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C7754E]">
                My Trips Workspace
              </span>
              <h1 className="font-editorial text-3xl sm:text-5xl font-semibold leading-tight text-[#171A18] dark:text-[#F6F3EB]">
                Welcome back, {user?.username}
              </h1>
              <p className="text-xs sm:text-sm text-[#48504B] dark:text-[#CBB89E]">
                Home: {user?.country} • Climate: {user?.climate_pref} • Budget Tier: {user?.budget_pref}
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Link
                to="/profile"
                className="px-4 py-2.5 rounded-full bg-[#EFEAE0] dark:bg-[#142D27] text-xs font-semibold flex items-center gap-1.5 border border-[#CBB89E]/50"
              >
                <Edit3 className="w-3.5 h-3.5 text-[#C7754E]" /> Edit Preferences
              </Link>
              <Link
                to="/recommend"
                className="px-5 py-2.5 rounded-full bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" /> Plan a New Trip
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div className="editorial-card p-5 rounded-2xl flex items-center gap-4">
              <div className="p-3 rounded-2xl bg-[#EFEAE0] dark:bg-[#142D27] text-[#C7754E]">
                <Calendar className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] font-semibold block">
                  Saved Trips
                </span>
                <span className="font-editorial text-3xl font-semibold">{trips.length}</span>
              </div>
            </div>

            <div className="editorial-card p-5 rounded-2xl flex items-center gap-4">
              <div className="p-3 rounded-2xl bg-[#EFEAE0] dark:bg-[#142D27] text-[#C7754E]">
                <Heart className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] font-semibold block">
                  Saved Places
                </span>
                <span className="font-editorial text-3xl font-semibold">{wishlist.length}</span>
              </div>
            </div>

            <div className="editorial-card p-5 rounded-2xl flex items-center gap-4">
              <div className="p-3 rounded-2xl bg-[#EFEAE0] dark:bg-[#142D27] text-[#C7754E]">
                <DollarSign className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] font-semibold block">
                  Planned Budgets
                </span>
                <span className="font-editorial text-3xl font-semibold">
                  {totalCommittedBudget===null?'Conversion unavailable':formatMoney(totalCommittedBudget,prefs.currency)}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 editorial-panel p-6 rounded-3xl space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-editorial text-2xl font-semibold">Saved Trip Budgets</h3>
                  <p className="text-xs text-[#6C746F] dark:text-[#CBB89E]">
                    Based on your saved itinerary budgets ({prefs.currency}).
                  </p>
                </div>
                <DataStateBadge state={trips.length > 0 ? 'live' : 'unavailable'} label={trips.length > 0 ? 'Saved Trips' : 'No Trips'} />
              </div>

              {tripBudgetChart ? (
                <div className="h-56">
                  <Bar
                    data={tripBudgetChart}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: { legend: { display: false } },
                    }}
                  />
                </div>
              ) : (
                <DataStatePanel
                  state="unavailable"
                  title="No saved trip budgets yet"
                  message="Save an itinerary from the Itinerary Builder to track your trip budgets here."
                  action={
                    <Link
                      to="/itinerary"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#142D27] text-[#F6F3EB] text-xs font-semibold"
                    >
                      Create Itinerary
                    </Link>
                  }
                />
              )}
            </div>

            <div className="lg:col-span-5 editorial-panel p-6 rounded-3xl flex flex-col justify-between space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-editorial text-2xl font-semibold">AI Travel Assistant</h3>
                  <DataStateBadge state={aiReply ? aiReply.state : 'cached'} />
                </div>
                <p className="text-xs text-[#6C746F] dark:text-[#CBB89E]">
                  Ask for destination ideas, packing advice, or budget pointers.
                </p>
              </div>

              <div className="flex-1 p-4 rounded-2xl bg-[#F6F3EB] dark:bg-[#171A18] border border-[#CBB89E]/40 dark:border-[#CBB89E]/15 text-xs leading-relaxed min-h-[120px] overflow-y-auto">
                {aiReply ? (
                  <p className="whitespace-pre-line">{aiReply.text}</p>
                ) : (
                  <p className="text-[#6C746F] dark:text-[#CBB89E]">
                    Ask about packing essentials, alpine escapes, coastal trips, or daily travel costs.
                  </p>
                )}
              </div>

              <form onSubmit={handleQuickAssistant} className="flex gap-2">
                <input
                  type="text"
                  value={aiQuery}
                  onChange={(e) => setAiQuery(e.target.value)}
                  placeholder="Ask your travel assistant..."
                  aria-label="Ask AI travel assistant"
                  className="flex-1 px-3.5 py-2.5 rounded-full editorial-input text-xs"
                />
                <button
                  type="submit"
                  disabled={aiLoading || !aiQuery.trim()}
                  aria-label="Send query"
                  className="p-2.5 rounded-full bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] disabled:opacity-40 transition-colors"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </div>

          <div className="editorial-panel p-6 rounded-3xl space-y-5">
            <div className="flex justify-between items-center">
              <div>
                <h3 className="font-editorial text-2xl font-semibold">Upcoming & Saved Trips</h3>
                <p className="text-xs text-[#6C746F] dark:text-[#CBB89E]">
                  Your saved travel plans and itineraries.
                </p>
              </div>
              <Link
                to="/itinerary"
                className="text-xs font-semibold text-[#C7754E] hover:underline flex items-center gap-1"
              >
                New Itinerary <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {loading ? (
              <div className="h-28 rounded-2xl bg-[#EFEAE0] dark:bg-[#1D2421] animate-pulse" />
            ) : trips.length === 0 ? (
              <div className="text-center py-8 space-y-3">
                <Compass className="w-8 h-8 mx-auto text-[#C7754E]" />
                <p className="text-xs text-[#6C746F] dark:text-[#CBB89E]">
                  No saved trips yet. Build an itinerary to see it here.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {trips.map((trip) => (
                  <div
                    key={trip.id}
                    className="editorial-card p-4 rounded-2xl flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-16 h-16 rounded-xl overflow-hidden shrink-0">
                        <DestinationImage name={trip.destination_name} />
                      </div>
                      <div className="min-w-0">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#C7754E] block">
                          {trip.destination_name}
                        </span>
                        <h4 className="font-editorial text-xl font-semibold truncate">{trip.title}</h4>
                        <p className="text-[11px] text-[#6C746F] dark:text-[#CBB89E]">
                          {trip.start_date} → {trip.end_date} • {formatMoney(trip.budget, trip.budget_currency||'USD')}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => navigate('/itinerary', { state: { destination_name: trip.destination_name, savedItinerary:trip.day_itinerary, num_days:trip.day_itinerary?.length||3 } })}
                        className="px-3.5 py-2 rounded-full bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] text-xs font-semibold transition-colors"
                      >
                        Open
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTrip(trip.id)}
                        aria-label={`Delete ${trip.title}`}
                        className="p-2 rounded-full text-[#6C746F] hover:text-[#C7754E]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h3 className="font-editorial text-2xl sm:text-3xl font-semibold">
                  Suggested Destinations for You
                </h3>
                <DataStateBadge state="estimated" label="Style Match" />
              </div>
              <Link to="/recommend" className="text-xs font-semibold text-[#C7754E] hover:underline">
                Adjust Preferences →
              </Link>
            </div>
            {recommendations.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {recommendations.map((dest) => (
                  <DestinationCard
                    key={dest.id}
                    destination={dest}
                    onSelect={(d) => navigate('/itinerary', { state: { destination_name: d.name } })}
                  />
                ))}
              </div>
            ) : (
              <DataStatePanel state="unavailable" title="Recommendations unavailable" />
            )}
          </div>
        </div>
      </div>
    </PageTransition>
  );
};

export default DashboardPage;
