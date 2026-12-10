import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';
import API from '../services/api';
import Modal from '../components/Modal';
import DestinationImage from '../components/DestinationImage';
import DataStateBadge, { DataStatePanel } from '../components/DataStateBadge';
import PageTransition from '../components/PageTransition';
import {
  Chart as ChartJS, CategoryScale, LinearScale, PointElement,
  LineElement, BarElement, Title, Tooltip, Legend, ArcElement
} from 'chart.js';
import { Line, Bar } from 'react-chartjs-2';
import {
  Users, MapPin, Calendar, MessageSquare, Shield, Plus, Trash2
} from 'lucide-react';

ChartJS.register(
  CategoryScale, LinearScale, PointElement, LineElement,
  BarElement, Title, Tooltip, Legend, ArcElement
);

const AdminPage = () => {
  const { user } = useAuth();
  const { addToast } = useNotification();

  const [analytics, setAnalytics] = useState(null);
  const [providers,setProviders]=useState([]);
  useEffect(()=>{API.get('/live/status').then(r=>setProviders(r.data.providers||[])).catch(()=>{})},[]);
  const [usersList, setUsersList] = useState([]);
  const [destinationsList, setDestinationsList] = useState([]);
  const [activeTab, setActiveTab] = useState('analytics');
  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState(false);

  const [showAddDestModal, setShowAddDestModal] = useState(false);
  const [newDestName, setNewDestName] = useState('');
  const [newDestCountry, setNewDestCountry] = useState('');
  const [newDestBudget, setNewDestBudget] = useState('Mid-Range');
  const [newDestClimate, setNewDestClimate] = useState('Tropical');
  const [newDestCost, setNewDestCost] = useState(120);

  useEffect(() => {
    if (user?.role === 'admin') {
      fetchAdminData();
    } else {
      setLoading(false);
    }
  }, [user]);

  const fetchAdminData = async () => {
    setLoading(true);
    setErrorState(false);
    try {
      const [analyticsRes, usersRes, destRes] = await Promise.all([
        API.get('/admin/analytics'),
        API.get('/admin/users'),
        API.get('/destinations?limit=50'),
      ]);

      setAnalytics(analyticsRes.data);
      setUsersList(usersRes.data.users || []);
      setDestinationsList(destRes.data.destinations || []);
    } catch (e) {
      console.error(e);
      setErrorState(true);
    } finally {
      setLoading(false);
    }
  };

  const handleRoleToggle = async (userId, currentRole) => {
    const newRole = currentRole === 'admin' ? 'user' : 'admin';
    try {
      await API.put(`/admin/users/${userId}/role`, { role: newRole });
      addToast(`Updated user role to ${newRole}.`, 'success');
      fetchAdminData();
    } catch {
      addToast('Failed to update role.', 'error');
    }
  };

  const handleDeleteDestination = async (destId) => {
    if (!window.confirm('Are you sure you want to delete this destination?')) return;
    try {
      await API.delete(`/destinations/${destId}`);
      addToast('Destination deleted.', 'info');
      fetchAdminData();
    } catch {
      addToast('Failed to delete destination.', 'error');
    }
  };

  const handleAddDestination = async (e) => {
    e.preventDefault();
    try {
      await API.post('/destinations', {
        name: newDestName,
        country: newDestCountry,
        budget_category: newDestBudget,
        climate: newDestClimate,
        avg_cost: parseInt(newDestCost, 10),
        travel_type: ['Cultural', 'Adventure'],
        activities: ['City Walk', 'Local Cuisine'],
      });
      addToast(`Destination ${newDestName} created.`, 'success');
      setShowAddDestModal(false);
      setNewDestName('');
      setNewDestCountry('');
      fetchAdminData();
    } catch {
      addToast('Failed to create destination.', 'error');
    }
  };

  if (!user || user.role !== 'admin') {
    return (
      <div className="max-w-md mx-auto my-16 px-4">
        <DataStatePanel
          state="unavailable"
          title="Administrator Access Required"
          message="You must sign in with an admin role to inspect platform records and analytics."
        />
      </div>
    );
  }

  const revenueLineData = analytics?.revenue_graph
    ? {
        labels: analytics.revenue_graph.map((r) => r.month),
        datasets: [
          {
            label: 'Platform Revenue ($)',
            data: analytics.revenue_graph.map((r) => r.revenue),
            borderColor: '#142D27',
            backgroundColor: 'rgba(20, 45, 39, 0.14)',
            tension: 0.35,
            fill: true,
          },
        ],
      }
    : null;

  const userBarData = analytics?.monthly_users
    ? {
        labels: analytics.monthly_users.map((u) => u.month),
        datasets: [
          {
            label: 'Monthly Users',
            data: analytics.monthly_users.map((u) => u.users),
            backgroundColor: '#C7754E',
            borderRadius: 8,
          },
        ],
      }
    : null;

  const overview = analytics?.overview;

  return (
    <PageTransition className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-5 border-b border-[#CBB89E]/45 dark:border-[#CBB89E]/15 pb-6">
        <div className="space-y-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C7754E]">
            Operations Console
          </span>
          <h1 className="font-editorial text-4xl sm:text-5xl font-semibold text-[#171A18] dark:text-[#F6F3EB] flex items-center gap-3">
            <Shield className="w-7 h-7 text-[#C7754E]" /> Admin Command Portal
          </h1>
          <p className="text-xs sm:text-sm text-[#48504B] dark:text-[#CBB89E]">
            Manage catalog records, user permissions, and inspect live database counts.
          </p>
        </div>

        <div className="flex gap-1.5 p-1.5 editorial-panel rounded-full">
          {['analytics', 'users', 'destinations'].map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2 rounded-full text-xs font-semibold capitalize transition-colors ${
                activeTab === tab
                  ? 'bg-[#142D27] text-[#F6F3EB] dark:bg-[#C7754E]'
                  : 'text-[#48504B] dark:text-[#D9D2C5]'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {errorState ? (
        <DataStatePanel
          state="unavailable"
          title="Admin telemetry unavailable"
          message="Could not retrieve analytics or catalog records from the backend."
        />
      ) : loading ? (
        <div className="h-64 rounded-3xl bg-[#EFEAE0] dark:bg-[#1D2421] animate-pulse" />
      ) : (
        <>
          {activeTab === 'analytics' && (
            <div className="space-y-8">
              {/* Real Database Overview Counts */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {[
                  { label: 'Registered Users', value: overview?.total_users, icon: Users },
                  { label: 'Catalog Destinations', value: overview?.total_destinations, icon: MapPin },
                  { label: 'Saved Trips', value: overview?.total_trips, icon: Calendar },
                  { label: 'Published Reviews', value: overview?.total_reviews, icon: MessageSquare },
                ].map((stat) => {
                  const Icon = stat.icon;
                  return (
                    <div key={stat.label} className="editorial-card p-5 rounded-2xl flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3.5">
                        <div className="p-3 rounded-2xl bg-[#EFEAE0] dark:bg-[#142D27] text-[#C7754E]">
                          <Icon className="w-5 h-5" />
                        </div>
                        <div>
                          <span className="text-[10px] uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] font-semibold block">
                            {stat.label}
                          </span>
                          <span className="font-editorial text-3xl font-semibold">
                            {stat.value ?? '—'}
                          </span>
                        </div>
                      </div>
                      <DataStateBadge state={stat.value != null ? 'live' : 'unavailable'} />
                    </div>
                  );
                })}
              </div>

              <div className="editorial-panel rounded-3xl p-6 space-y-3"><h2 className="font-editorial text-2xl">Backend control center</h2><p className="text-xs opacity-70">Measured since current backend worker started. Refresh to update.</p><div className="grid grid-cols-2 md:grid-cols-4 gap-3">{[['Requests',analytics?.metrics?.requests],['Errors',analytics?.metrics?.errors],['Mean latency (ms)',analytics?.metrics?.mean_ms],['Uptime (s)',analytics?.metrics?.uptime_seconds]].map(([n,v])=><div key={n} className="border rounded-xl p-3"><span className="text-xs">{n}</span><p className="text-2xl font-editorial">{v??'—'}</p></div>)}</div><button className="underline" onClick={()=>API.get('/admin/analytics').then(r=>setAnalytics(r.data)).catch(()=>{})}>Refresh measurements</button></div><div className="editorial-panel rounded-2xl p-5"><h3 className="font-editorial text-2xl">Provider configuration</h3><p className="text-xs opacity-70">Configured does not mean connected. Test services from their respective pages.</p>{providers.map(p=><div key={p.provider} className="flex flex-wrap justify-between gap-2 py-3 border-b border-[#CBB89E]/30"><span>{p.provider}</span><span className="text-xs">{p.configured?'Key configured':'Key missing'} · {p.note}</span></div>)}</div>{/* Charts */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="editorial-panel p-6 rounded-3xl space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-editorial text-2xl font-semibold">Revenue · unavailable without bookings</h2>
                    <DataStateBadge state={revenueLineData ? 'estimated' : 'unavailable'} label="Database records" />
                  </div>
                  {revenueLineData ? (
                    <div className="h-64">
                      <Line data={revenueLineData} options={{ responsive: true, maintainAspectRatio: false }} />
                    </div>
                  ) : (
                    <DataStatePanel state="unavailable" title="Series unavailable" />
                  )}
                </div>

                <div className="editorial-panel p-6 rounded-3xl space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-editorial text-2xl font-semibold">User Growth Series</h2>
                    <DataStateBadge state={userBarData ? 'live' : 'unavailable'} label="Database records" />
                  </div>
                  {userBarData ? (
                    <div className="h-64">
                      <Bar data={userBarData} options={{ responsive: true, maintainAspectRatio: false }} />
                    </div>
                  ) : (
                    <DataStatePanel state="unavailable" title="Series unavailable" />
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'users' && (
            <div className="editorial-panel p-6 rounded-3xl space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-editorial text-2xl font-semibold">User Directory</h2>
                <DataStateBadge state="live" label={`${usersList.length} Accounts`} />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#EFEAE0] dark:bg-[#142D27] text-[#48504B] dark:text-[#CBB89E] uppercase">
                    <tr>
                      <th className="p-3.5 rounded-l-xl">User</th>
                      <th className="p-3.5">Email</th>
                      <th className="p-3.5">Role</th>
                      <th className="p-3.5">Country</th>
                      <th className="p-3.5 text-right rounded-r-xl">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#CBB89E]/30 dark:divide-[#CBB89E]/10">
                    {usersList.map((u) => (
                      <tr key={u.id} className="hover:bg-[#EFEAE0]/50 dark:hover:bg-[#142D27]/40">
                        <td className="p-3.5 font-semibold flex items-center gap-2.5">
                          <img src={u.profile_pic} alt="" className="w-7 h-7 rounded-full object-cover" />
                          {u.username}
                        </td>
                        <td className="p-3.5">{u.email}</td>
                        <td className="p-3.5">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                              u.role === 'admin'
                                ? 'bg-[#C7754E] text-[#F6F3EB]'
                                : 'bg-[#EFEAE0] dark:bg-[#142D27] text-[#142D27] dark:text-[#CBB89E]'
                            }`}
                          >
                            {u.role}
                          </span>
                        </td>
                        <td className="p-3.5">{u.country}</td>
                        <td className="p-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleRoleToggle(u.id, u.role)}
                            className="px-3 py-1.5 rounded-full bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] text-[10px] font-semibold transition-colors"
                          >
                            Toggle Role
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'destinations' && (
            <div className="editorial-panel p-6 rounded-3xl space-y-4">
              <div className="flex flex-wrap justify-between items-center gap-3">
                <div className="flex items-center gap-2">
                  <h2 className="font-editorial text-2xl font-semibold">Destination Catalog</h2>
                  <DataStateBadge state="live" label={`Showing ${destinationsList.length}`} />
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddDestModal(true)}
                  className="px-4 py-2 rounded-full bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] font-semibold text-xs flex items-center gap-1.5 transition-colors"
                >
                  <Plus className="w-4 h-4" /> Add Destination
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#EFEAE0] dark:bg-[#142D27] text-[#48504B] dark:text-[#CBB89E] uppercase">
                    <tr>
                      <th className="p-3.5 rounded-l-xl">Destination</th>
                      <th className="p-3.5">Country</th>
                      <th className="p-3.5">Budget</th>
                      <th className="p-3.5">Rating</th>
                      <th className="p-3.5 text-right rounded-r-xl">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#CBB89E]/30 dark:divide-[#CBB89E]/10">
                    {destinationsList.map((d) => (
                      <tr key={d.id} className="hover:bg-[#EFEAE0]/50 dark:hover:bg-[#142D27]/40">
                        <td className="p-3.5 font-semibold flex items-center gap-2.5">
                          <div className="w-9 h-9 rounded-lg overflow-hidden shrink-0">
                            <DestinationImage name={d.name} country={d.country} climate={d.climate} src={d.image_url} />
                          </div>
                          {d.name}
                        </td>
                        <td className="p-3.5">{d.country}</td>
                        <td className="p-3.5">{d.budget_category}</td>
                        <td className="p-3.5 font-semibold text-[#C7754E]">
                          {d.avg_rating != null ? `${d.avg_rating} ★` : 'No reviews'}
                        </td>
                        <td className="p-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteDestination(d.id)}
                            aria-label={`Delete ${d.name}`}
                            className="p-2 rounded-full text-[#6C746F] hover:text-[#C7754E]"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* Add Destination Modal */}
      <Modal
        isOpen={showAddDestModal}
        onClose={() => setShowAddDestModal(false)}
        title="Add Catalog Destination"
      >
        <form onSubmit={handleAddDestination} className="space-y-4 text-xs">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] mb-1">
              Destination Name
            </label>
            <input
              type="text"
              required
              value={newDestName}
              onChange={(e) => setNewDestName(e.target.value)}
              placeholder="e.g. Lake Como"
              className="w-full px-3.5 py-2.5 rounded-xl editorial-input"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] mb-1">
                Country
              </label>
              <input
                type="text"
                required
                value={newDestCountry}
                onChange={(e) => setNewDestCountry(e.target.value)}
                placeholder="Italy"
                className="w-full px-3.5 py-2.5 rounded-xl editorial-input"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] mb-1">
                Cost / Day ($)
              </label>
              <input
                type="number"
                value={newDestCost}
                onChange={(e) => setNewDestCost(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl editorial-input"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] mb-1">
                Budget Category
              </label>
              <select
                value={newDestBudget}
                onChange={(e) => setNewDestBudget(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl editorial-input"
              >
                <option value="Budget">Budget</option>
                <option value="Mid-Range">Mid-Range</option>
                <option value="Luxury">Luxury</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] mb-1">
                Climate
              </label>
              <select
                value={newDestClimate}
                onChange={(e) => setNewDestClimate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl editorial-input"
              >
                <option value="Tropical">Tropical</option>
                <option value="Cold">Cold</option>
                <option value="Temperate">Temperate</option>
                <option value="Mediterranean">Mediterranean</option>
                <option value="Desert">Desert</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end pt-3">
            <button
              type="submit"
              className="px-6 py-2.5 rounded-full bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] font-semibold transition-colors"
            >
              Create Destination
            </button>
          </div>
        </form>
      </Modal>
    </PageTransition>
  );
};

export default AdminPage;
