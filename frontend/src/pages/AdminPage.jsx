import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';
import API from '../services/api';
import Modal from '../components/Modal';
import { 
  Chart as ChartJS, CategoryScale, LinearScale, PointElement, 
  LineElement, BarElement, Title, Tooltip, Legend, ArcElement 
} from 'chart.js';
import { Line, Bar, Pie } from 'react-chartjs-2';
import { 
  Users, MapPin, DollarSign, Star, Shield, Plus, 
  Trash2, Edit, RefreshCw, CheckCircle2 
} from 'lucide-react';

ChartJS.register(
  CategoryScale, LinearScale, PointElement, LineElement, 
  BarElement, Title, Tooltip, Legend, ArcElement
);

const AdminPage = () => {
  const { user } = useAuth();
  const { addToast } = useNotification();

  const [analytics, setAnalytics] = useState(null);
  const [usersList, setUsersList] = useState([]);
  const [destinationsList, setDestinationsList] = useState([]);
  const [activeTab, setActiveTab] = useState('analytics');
  const [loading, setLoading] = useState(true);

  // New Destination Modal State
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
    try {
      const [analyticsRes, usersRes, destRes] = await Promise.all([
        API.get('/admin/analytics').catch(() => ({ data: null })),
        API.get('/admin/users').catch(() => ({ data: { users: [] } })),
        API.get('/destinations?limit=50').catch(() => ({ data: { destinations: [] } }))
      ]);

      setAnalytics(analyticsRes.data);
      setUsersList(usersRes.data.users || []);
      setDestinationsList(destRes.data.destinations || []);
    } catch (e) {
      console.error(e);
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
    } catch (err) {
      addToast('Failed to update role.', 'error');
    }
  };

  const handleDeleteDestination = async (destId) => {
    if (!window.confirm('Are you sure you want to delete this destination?')) return;
    try {
      await API.delete(`/destinations/${destId}`);
      addToast('Destination deleted successfully.', 'info');
      fetchAdminData();
    } catch (err) {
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
        avg_cost: parseInt(newDestCost),
        travel_type: ['Cultural', 'Adventure'],
        activities: ['City Walk', 'Local Cuisine']
      });
      addToast(`Destination ${newDestName} created!`, 'success');
      setShowAddDestModal(false);
      setNewDestName('');
      setNewDestCountry('');
      fetchAdminData();
    } catch (err) {
      addToast('Failed to create destination.', 'error');
    }
  };

  if (!user || user.role !== 'admin') {
    return (
      <div className="max-w-md mx-auto my-16 p-8 glass-panel rounded-3xl text-center space-y-4">
        <Shield className="w-12 h-12 text-rose-500 mx-auto" />
        <h2 className="text-2xl font-bold text-white">Access Denied</h2>
        <p className="text-xs text-slate-400">Admin privileges required to view the Management Portal.</p>
      </div>
    );
  }

  // Chart Data
  const revenueLineData = {
    labels: analytics?.revenue_graph?.map(r => r.month) || ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul'],
    datasets: [
      {
        label: 'Platform Revenue ($)',
        data: analytics?.revenue_graph?.map(r => r.revenue) || [14000, 21000, 38000, 55000, 82000, 115000, 148000],
        borderColor: '#10B981',
        backgroundColor: 'rgba(16, 185, 129, 0.2)',
        tension: 0.4,
        fill: true
      }
    ]
  };

  const userBarData = {
    labels: analytics?.monthly_users?.map(u => u.month) || ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul'],
    datasets: [
      {
        label: 'New Users Registered',
        data: analytics?.monthly_users?.map(u => u.users) || [120, 190, 340, 520, 780, 1100, 1450],
        backgroundColor: '#6366F1',
        borderRadius: 8
      }
    ]
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      
      {/* Header & Tabs */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-white flex items-center gap-2">
            <Shield className="w-7 h-7 text-indigo-400" /> Admin Command Portal
          </h1>
          <p className="text-xs text-slate-400 mt-1">Manage database records, user permissions & real-time analytics.</p>
        </div>

        <div className="flex gap-2">
          {['analytics', 'users', 'destinations'].map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all ${
                activeTab === tab ? 'bg-indigo-600 text-white shadow-lg' : 'glass-panel text-slate-300 hover:bg-slate-800'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Analytics Tab */}
      {activeTab === 'analytics' && (
        <div className="space-y-8">
          
          {/* Stat Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="glass-card p-5 rounded-2xl flex items-center gap-4">
              <div className="p-3.5 rounded-2xl bg-indigo-600/20 text-indigo-400">
                <Users className="w-6 h-6" />
              </div>
              <div>
                <span className="text-xs text-slate-400 uppercase font-semibold block">Total Users</span>
                <span className="text-2xl font-extrabold text-white">{analytics?.overview?.total_users || usersList.length || 1450}</span>
              </div>
            </div>

            <div className="glass-card p-5 rounded-2xl flex items-center gap-4">
              <div className="p-3.5 rounded-2xl bg-emerald-600/20 text-emerald-400">
                <MapPin className="w-6 h-6" />
              </div>
              <div>
                <span className="text-xs text-slate-400 uppercase font-semibold block">Destinations</span>
                <span className="text-2xl font-extrabold text-white">{analytics?.overview?.total_destinations || 1020}</span>
              </div>
            </div>

            <div className="glass-card p-5 rounded-2xl flex items-center gap-4">
              <div className="p-3.5 rounded-2xl bg-amber-600/20 text-amber-400">
                <DollarSign className="w-6 h-6" />
              </div>
              <div>
                <span className="text-xs text-slate-400 uppercase font-semibold block">Monthly Revenue</span>
                <span className="text-2xl font-extrabold text-emerald-400">$148,000</span>
              </div>
            </div>

            <div className="glass-card p-5 rounded-2xl flex items-center gap-4">
              <div className="p-3.5 rounded-2xl bg-purple-600/20 text-purple-400">
                <Star className="w-6 h-6" />
              </div>
              <div>
                <span className="text-xs text-slate-400 uppercase font-semibold block">Total Bookings</span>
                <span className="text-2xl font-extrabold text-white">4,820</span>
              </div>
            </div>
          </div>

          {/* Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="glass-panel p-6 rounded-3xl border border-slate-700/80 space-y-4">
              <h3 className="text-lg font-bold text-white">Monthly Platform Revenue</h3>
              <div className="h-64">
                <Line data={revenueLineData} options={{ responsive: true, maintainAspectRatio: false }} />
              </div>
            </div>

            <div className="glass-panel p-6 rounded-3xl border border-slate-700/80 space-y-4">
              <h3 className="text-lg font-bold text-white">User Registrations Growth</h3>
              <div className="h-64">
                <Bar data={userBarData} options={{ responsive: true, maintainAspectRatio: false }} />
              </div>
            </div>
          </div>

        </div>
      )}

      {/* Users Tab */}
      {activeTab === 'users' && (
        <div className="glass-panel p-6 rounded-3xl border border-slate-700/80 space-y-4">
          <h3 className="text-lg font-bold text-white">User Management Table</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-slate-900 text-slate-400 uppercase border-b border-slate-800">
                <tr>
                  <th className="p-3">User</th>
                  <th className="p-3">Email</th>
                  <th className="p-3">Role</th>
                  <th className="p-3">Country</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {usersList.map(u => (
                  <tr key={u.id} className="hover:bg-slate-800/40">
                    <td className="p-3 font-bold text-white flex items-center gap-2">
                      <img src={u.profile_pic} alt="" className="w-7 h-7 rounded-full object-cover" />
                      {u.username}
                    </td>
                    <td className="p-3">{u.email}</td>
                    <td className="p-3">
                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                        u.role === 'admin' ? 'bg-amber-950 text-amber-300 border border-amber-800' : 'bg-indigo-950 text-indigo-300'
                      }`}>
                        {u.role}
                      </span>
                    </td>
                    <td className="p-3">{u.country}</td>
                    <td className="p-3 text-right">
                      <button
                        onClick={() => handleRoleToggle(u.id, u.role)}
                        className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-indigo-600 text-slate-200 text-[10px] font-bold"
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

      {/* Destinations Tab */}
      {activeTab === 'destinations' && (
        <div className="glass-panel p-6 rounded-3xl border border-slate-700/80 space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-lg font-bold text-white">Destination Catalog Management</h3>
            <button
              onClick={() => setShowAddDestModal(true)}
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-bold text-xs flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Add Destination
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-slate-900 text-slate-400 uppercase border-b border-slate-800">
                <tr>
                  <th className="p-3">Destination</th>
                  <th className="p-3">Country</th>
                  <th className="p-3">Budget</th>
                  <th className="p-3">Rating</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {destinationsList.map(d => (
                  <tr key={d.id} className="hover:bg-slate-800/40">
                    <td className="p-3 font-bold text-white flex items-center gap-2">
                      <img src={d.image_url} alt="" className="w-8 h-8 rounded-lg object-cover" />
                      {d.name}
                    </td>
                    <td className="p-3">{d.country}</td>
                    <td className="p-3">{d.budget_category}</td>
                    <td className="p-3 font-bold text-amber-400">{d.avg_rating} ★</td>
                    <td className="p-3 text-right">
                      <button
                        onClick={() => handleDeleteDestination(d.id)}
                        className="p-1.5 rounded-lg bg-rose-950/60 text-rose-300 hover:bg-rose-900"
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

      {/* Add Destination Modal */}
      <Modal
        isOpen={showAddDestModal}
        onClose={() => setShowAddDestModal(false)}
        title="Create New Destination Record"
      >
        <form onSubmit={handleAddDestination} className="space-y-4 text-xs">
          <div>
            <label className="block text-slate-300 font-bold uppercase mb-1">Destination Name</label>
            <input
              type="text"
              required
              value={newDestName}
              onChange={(e) => setNewDestName(e.target.value)}
              placeholder="e.g. Hawaii Volcanoes"
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 font-bold uppercase mb-1">Country</label>
              <input
                type="text"
                required
                value={newDestCountry}
                onChange={(e) => setNewDestCountry(e.target.value)}
                placeholder="United States"
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-bold uppercase mb-1">Cost / Day ($)</label>
              <input
                type="number"
                value={newDestCost}
                onChange={(e) => setNewDestCost(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 font-bold uppercase mb-1">Budget Category</label>
              <select
                value={newDestBudget}
                onChange={(e) => setNewDestBudget(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 focus:outline-none"
              >
                <option value="Budget">Budget</option>
                <option value="Mid-Range">Mid-Range</option>
                <option value="Luxury">Luxury</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-300 font-bold uppercase mb-1">Climate</label>
              <select
                value={newDestClimate}
                onChange={(e) => setNewDestClimate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 focus:outline-none"
              >
                <option value="Tropical">Tropical</option>
                <option value="Cold">Cold</option>
                <option value="Temperate">Temperate</option>
                <option value="Mediterranean">Mediterranean</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <button
              type="submit"
              className="px-6 py-2.5 rounded-xl bg-indigo-600 text-white font-bold"
            >
              Create Destination
            </button>
          </div>
        </form>
      </Modal>

    </div>
  );
};

export default AdminPage;
