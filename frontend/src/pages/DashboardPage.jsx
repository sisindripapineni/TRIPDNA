import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import { 
  Chart as ChartJS, CategoryScale, LinearScale, PointElement, 
  LineElement, Title, Tooltip, Legend, ArcElement, BarElement 
} from 'chart.js';
import { Line, Doughnut } from 'react-chartjs-2';
import { 
  User, Compass, Calendar, Heart, DollarSign, Sparkles, 
  CheckSquare, ArrowUpRight, MapPin, Edit3 
} from 'lucide-react';

ChartJS.register(
  CategoryScale, LinearScale, PointElement, LineElement, 
  Title, Tooltip, Legend, ArcElement, BarElement
);

const DashboardPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [trips, setTrips] = useState([]);
  const [wishlistCount, setWishlistCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      const [tripsRes, wishRes] = await Promise.all([
        API.get('/trips').catch(() => ({ data: { trips: [] } })),
        API.get('/wishlist').catch(() => ({ data: { wishlist: [] } }))
      ]);

      setTrips(tripsRes.data.trips || []);
      setWishlistCount((wishRes.data.wishlist || []).length);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  // Chart Data: Category Breakdown
  const doughnutData = {
    labels: ['Beach & Island', 'Alpine & Snow', 'Culture & Heritage', 'Luxury & Resort'],
    datasets: [
      {
        data: [40, 25, 20, 15],
        backgroundColor: ['#3B82F6', '#6366F1', '#10B981', '#F59E0B'],
        borderColor: '#0F172A',
        borderWidth: 2,
      },
    ],
  };

  // Chart Data: Travel Spending Trend
  const lineData = {
    labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul'],
    datasets: [
      {
        label: 'Travel Expenses ($)',
        data: [600, 1200, 850, 1500, 2100, 1800, 2400],
        borderColor: '#6366F1',
        backgroundColor: 'rgba(99, 102, 241, 0.2)',
        tension: 0.4,
        fill: true,
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    plugins: {
      legend: { labels: { color: '#94A3B8' } },
    },
    scales: {
      x: { ticks: { color: '#94A3B8' }, grid: { color: 'rgba(255,255,255,0.05)' } },
      y: { ticks: { color: '#94A3B8' }, grid: { color: 'rgba(255,255,255,0.05)' } }
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      
      {/* Welcome Banner */}
      <div className="glass-panel rounded-3xl p-6 sm:p-8 relative overflow-hidden border border-indigo-500/30">
        <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-600/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 relative z-10">
          <div className="flex items-center gap-4">
            <img
              src={user?.profile_pic || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80'}
              alt="Avatar"
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover ring-4 ring-indigo-500/40 shadow-xl"
            />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl sm:text-3xl font-extrabold text-white">Welcome, {user?.username || 'Explorer'}!</h1>
                <span className="px-3 py-1 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xs font-bold shadow-md">
                  ✨ Travel DNA: {user?.travel_style || 'Solo Adventurer'}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-400 mt-1">
                Country: <span className="text-slate-200">{user?.country}</span> | Budget Pref: <span className="text-emerald-400">{user?.budget_pref}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              to="/profile"
              className="px-4 py-2.5 rounded-xl glass-panel text-xs font-bold text-slate-200 hover:text-white border border-slate-700 hover:border-indigo-500 flex items-center gap-1.5"
            >
              <Edit3 className="w-4 h-4 text-indigo-400" /> Edit Profile
            </Link>
            <Link
              to="/recommend"
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-bold text-xs shadow-lg shadow-indigo-500/30 hover:scale-105 transition-all flex items-center gap-1.5"
            >
              <Sparkles className="w-4 h-4" /> Run AI Match
            </Link>
          </div>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="glass-card p-5 rounded-2xl flex items-center gap-4">
          <div className="p-3.5 rounded-2xl bg-indigo-600/20 text-indigo-400 border border-indigo-500/30">
            <Calendar className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs text-slate-400 font-semibold block uppercase">Upcoming Trips</span>
            <span className="text-2xl font-extrabold text-white">{trips.length}</span>
          </div>
        </div>

        <div className="glass-card p-5 rounded-2xl flex items-center gap-4">
          <div className="p-3.5 rounded-2xl bg-rose-600/20 text-rose-400 border border-rose-500/30">
            <Heart className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs text-slate-400 font-semibold block uppercase">Wishlist Destinations</span>
            <span className="text-2xl font-extrabold text-white">{wishlistCount}</span>
          </div>
        </div>

        <div className="glass-card p-5 rounded-2xl flex items-center gap-4">
          <div className="p-3.5 rounded-2xl bg-emerald-600/20 text-emerald-400 border border-emerald-500/30">
            <DollarSign className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs text-slate-400 font-semibold block uppercase">Budget Saved</span>
            <span className="text-2xl font-extrabold text-emerald-400">$850</span>
          </div>
        </div>

        <div className="glass-card p-5 rounded-2xl flex items-center gap-4">
          <div className="p-3.5 rounded-2xl bg-amber-600/20 text-amber-400 border border-amber-500/30">
            <Sparkles className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs text-slate-400 font-semibold block uppercase">AI Matches Generated</span>
            <span className="text-2xl font-extrabold text-white">12</span>
          </div>
        </div>
      </div>

      {/* Analytics Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Line Chart */}
        <div className="lg:col-span-2 glass-panel p-6 rounded-3xl border border-slate-700/60 space-y-4">
          <div className="flex justify-between items-center">
            <div>
              <h3 className="text-lg font-bold text-white">Travel Spending Analytics</h3>
              <p className="text-xs text-slate-400">Track your historical travel expenditures over time.</p>
            </div>
            <span className="text-xs font-bold text-emerald-400 bg-emerald-950/60 px-3 py-1 rounded-full border border-emerald-800/50">+14% vs Last Year</span>
          </div>
          <div className="h-64">
            <Line data={lineData} options={chartOptions} />
          </div>
        </div>

        {/* Doughnut Chart */}
        <div className="glass-panel p-6 rounded-3xl border border-slate-700/60 space-y-4 flex flex-col justify-between">
          <div>
            <h3 className="text-lg font-bold text-white">Travel DNA Breakdown</h3>
            <p className="text-xs text-slate-400">Category breakdown based on your saved & visited destinations.</p>
          </div>
          <div className="w-48 h-48 mx-auto my-2">
            <Doughnut data={doughnutData} options={{ plugins: { legend: { display: false } } }} />
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <span className="flex items-center gap-1.5 text-slate-300"><span className="w-2.5 h-2.5 rounded-full bg-blue-500" /> Beach (40%)</span>
            <span className="flex items-center gap-1.5 text-slate-300"><span className="w-2.5 h-2.5 rounded-full bg-indigo-500" /> Alpine (25%)</span>
            <span className="flex items-center gap-1.5 text-slate-300"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Culture (20%)</span>
            <span className="flex items-center gap-1.5 text-slate-300"><span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Luxury (15%)</span>
          </div>
        </div>

      </div>

      {/* Upcoming Trips Timeline */}
      <div className="glass-panel p-6 rounded-3xl border border-slate-700/60 space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h3 className="text-xl font-bold text-white">Upcoming Saved Trips</h3>
            <p className="text-xs text-slate-400">Manage and view your generated itineraries.</p>
          </div>
          <Link to="/itinerary" className="text-xs font-bold text-indigo-400 hover:underline flex items-center gap-1">
            Create New Itinerary <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {trips.length === 0 ? (
          <div className="text-center py-8 text-slate-400 space-y-3">
            <Compass className="w-10 h-10 mx-auto text-slate-600" />
            <p className="text-sm">No saved trips yet. Run the AI Match wizard or generate a custom itinerary!</p>
            <Link to="/itinerary" className="inline-block px-5 py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-xs">
              Generate Itinerary
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {trips.map(trip => (
              <div key={trip.id} className="glass-card p-5 rounded-2xl border border-slate-700/60 hover:border-indigo-500/50 flex justify-between items-center">
                <div>
                  <span className="text-xs font-bold text-indigo-400 uppercase tracking-wider block">{trip.destination_name}</span>
                  <h4 className="text-lg font-extrabold text-white mt-0.5">{trip.title}</h4>
                  <p className="text-xs text-slate-400 mt-1">
                    Dates: <span className="text-slate-200">{trip.start_date} to {trip.end_date}</span> | Budget: <span className="text-emerald-400">${trip.budget}</span>
                  </p>
                </div>
                <button
                  onClick={() => navigate('/itinerary', { state: { trip_id: trip.id } })}
                  className="p-2.5 rounded-xl bg-indigo-600/30 text-indigo-300 hover:bg-indigo-600 hover:text-white border border-indigo-500/40 text-xs font-bold"
                >
                  View Itinerary
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

    </div>
  );
};

export default DashboardPage;
