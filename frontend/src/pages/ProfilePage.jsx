import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';
import { User, Mail, Globe, DollarSign, Compass, Sun, Save, ShieldCheck } from 'lucide-react';

const ProfilePage = () => {
  const { user, updateProfile } = useAuth();
  const { addToast } = useNotification();

  const [username, setUsername] = useState(user?.username || '');
  const [email, setEmail] = useState(user?.email || '');
  const [age, setAge] = useState(user?.age || 28);
  const [gender, setGender] = useState(user?.gender || 'Female');
  const [country, setCountry] = useState(user?.country || 'United States');
  const [budgetPref, setBudgetPref] = useState(user?.budget_pref || 'Moderate');
  const [travelStyle, setTravelStyle] = useState(user?.travel_style || 'Solo Traveler');
  const [climatePref, setClimatePref] = useState(user?.climate_pref || 'Tropical');
  const [profilePic, setProfilePic] = useState(user?.profile_pic || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    const res = await updateProfile({
      username,
      email,
      age: parseInt(age),
      gender,
      country,
      budget_pref: budgetPref,
      travel_style: travelStyle,
      climate_pref: climatePref,
      profile_pic: profilePic
    });

    setLoading(false);

    if (res.success) {
      addToast('Profile updated successfully! ✨', 'success');
    } else {
      addToast(res.error, 'error');
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">
      
      <div className="text-center space-y-2">
        <h1 className="text-3xl font-extrabold text-white">Travel DNA Passport & Profile</h1>
        <p className="text-xs text-slate-400">Configure your personality vector so AI recommendations match your exact preferences.</p>
      </div>

      <div className="glass-panel rounded-3xl p-6 sm:p-8 shadow-2xl border border-slate-700/80">
        
        <form onSubmit={handleSubmit} className="space-y-6">
          
          {/* Avatar Section */}
          <div className="flex flex-col sm:flex-row items-center gap-6 pb-6 border-b border-slate-800">
            <img
              src={profilePic}
              alt="Avatar"
              className="w-24 h-24 rounded-3xl object-cover ring-4 ring-indigo-500/40 shadow-xl"
            />
            <div className="flex-1 space-y-2 text-center sm:text-left w-full">
              <label className="block text-xs font-bold text-slate-300 uppercase">Profile Picture URL</label>
              <input
                type="text"
                value={profilePic}
                onChange={(e) => setProfilePic(e.target.value)}
                placeholder="https://images.unsplash.com/..."
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-200 text-xs focus:outline-none focus:border-indigo-500"
              />
              <span className="text-[10px] text-slate-500 block">Paste any high-resolution image URL or unsplash portrait link.</span>
            </div>
          </div>

          {/* Core Info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Username</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Email Address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Age</label>
              <input
                type="number"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Gender</label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:border-indigo-500"
              >
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Non-Binary">Non-Binary</option>
                <option value="Prefer not to say">Prefer not to say</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Home Country</label>
              <input
                type="text"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          {/* AI DNA Preferences */}
          <div className="pt-4 border-t border-slate-800 space-y-4">
            <h3 className="text-sm font-bold text-indigo-400 uppercase tracking-wider">AI Recommendation DNA Matrix</h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Budget Preference</label>
                <select
                  value={budgetPref}
                  onChange={(e) => setBudgetPref(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:border-indigo-500"
                >
                  <option value="Budget">Budget ($30 - $70/day)</option>
                  <option value="Moderate">Moderate ($70 - $150/day)</option>
                  <option value="Luxury">Luxury ($150+/day)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Travel Style</label>
                <select
                  value={travelStyle}
                  onChange={(e) => setTravelStyle(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:border-indigo-500"
                >
                  <option value="Solo Traveler">Solo Traveler</option>
                  <option value="Couple">Couple / Romantic</option>
                  <option value="Family">Family with Kids</option>
                  <option value="Friends">Group of Friends</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Preferred Climate</label>
                <select
                  value={climatePref}
                  onChange={(e) => setClimatePref(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:border-indigo-500"
                >
                  <option value="Tropical">Tropical & Warm</option>
                  <option value="Cold">Alpine & Snow Cold</option>
                  <option value="Temperate">Temperate & Mild</option>
                  <option value="Mediterranean">Mediterranean Sun</option>
                  <option value="Desert">Desert Oasis</option>
                </select>
              </div>
            </div>
          </div>

          <div className="pt-4 flex justify-end">
            <button
              type="submit"
              disabled={loading}
              className="px-8 py-3 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 text-white font-bold text-sm shadow-lg shadow-indigo-500/30 hover:scale-105 active:scale-95 transition-all flex items-center gap-2"
            >
              <Save className="w-4 h-4" /> Save Profile Preferences
            </button>
          </div>

        </form>

      </div>
    </div>
  );
};

export default ProfilePage;
