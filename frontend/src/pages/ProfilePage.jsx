import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';
import { useLocalization } from '../context/LocalizationContext';
import PageTransition from '../components/PageTransition';
import DataStateBadge from '../components/DataStateBadge';
import { GoogleSignInButton } from '../components/AuthUiComponents';
import { signInWithGoogle } from '../services/firebase';
import { CheckCircle2, LogOut, Save, ShieldCheck, Unlink } from 'lucide-react';

const ProfilePage = () => {
  const {
    user,
    updateProfile,
    linkGoogleToCurrentUser,
    unlinkGoogleFromCurrentUser,
    logoutAllDevices,
  } = useAuth();
  const { addToast } = useNotification();
  const { formatMoney } = useLocalization();

  const [username, setUsername] = useState(user?.username || '');
  const [fullName, setFullName] = useState(user?.full_name || user?.username || '');
  const [email] = useState(user?.email || '');
  const [age, setAge] = useState(user?.age || 28);
  const [gender, setGender] = useState(user?.gender || 'Female');
  const [country, setCountry] = useState(user?.country || 'India');
  const [budgetPref, setBudgetPref] = useState(user?.budget_pref || 'Moderate');
  const [travelStyle, setTravelStyle] = useState(user?.travel_style || 'Solo Traveler');
  const [climatePref, setClimatePref] = useState(user?.climate_pref || 'Tropical');
  const [profilePic, setProfilePic] = useState(
    user?.profile_pic ||
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80'
  );
  const [loading, setLoading] = useState(false);
  const [securityBusy, setSecurityBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    const res = await updateProfile({
      username,
      full_name: fullName,
      age: parseInt(age, 10),
      gender,
      country,
      budget_pref: budgetPref,
      travel_style: travelStyle,
      climate_pref: climatePref,
      profile_pic: profilePic,
    });
    setLoading(false);

    if (res.success) {
      addToast('Travel profile preferences saved.', 'success');
    } else {
      addToast(res.error, 'error');
    }
  };

  const handleLinkGoogle = async () => {
    setSecurityBusy(true);
    const gRes = await signInWithGoogle();
    if (!gRes.ok) {
      setSecurityBusy(false);
      if (gRes.status !== 'cancelled' && gRes.status !== 'redirecting') addToast(gRes.error, 'error');
      return;
    }
    const res = await linkGoogleToCurrentUser(gRes.idToken);
    setSecurityBusy(false);
    if (res.success) {
      if (res.user?.profile_pic) setProfilePic(res.user.profile_pic);
      if (res.user?.full_name) setFullName(res.user.full_name);
      addToast(res.message || 'Google Sign-In linked cleanly.', 'success');
    } else {
      addToast(res.error, 'error');
    }
  };

  const handleUnlinkGoogle = async () => {
    setSecurityBusy(true);
    const res = await unlinkGoogleFromCurrentUser();
    setSecurityBusy(false);
    addToast(res.success ? res.message : res.error, res.success ? 'success' : 'error');
  };

  const handleLogoutAll = async () => {
    setSecurityBusy(true);
    await logoutAllDevices();
    setSecurityBusy(false);
    addToast('Signed out from all devices cleanly.', 'info');
  };

  return (
    <PageTransition className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#CBB89E]/45 dark:border-[#CBB89E]/15 pb-5">
        <div className="space-y-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C7754E]">
            Account Settings
          </span>
          <h1 className="font-editorial text-4xl sm:text-5xl font-semibold leading-tight text-[#171A18] dark:text-[#F6F3EB]">
            Traveler Profile
          </h1>
          <p className="text-xs sm:text-sm text-[#48504B] dark:text-[#CBB89E]">
            Save your home country, travel style, climate, and budget preferences.
          </p>
        </div>
        <DataStateBadge state="live" label="Profile Saved" />
      </div>

      <div className="editorial-panel rounded-3xl p-6 sm:p-8">
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="flex flex-col sm:flex-row items-center gap-6 pb-6 border-b border-[#CBB89E]/40 dark:border-[#CBB89E]/15">
            <img
              src={profilePic}
              alt={username}
              className="w-24 h-24 rounded-full object-cover border-2 border-[#C7754E] shadow-md"
            />
            <div className="flex-1 space-y-1.5 w-full">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E]">
                Profile Photo URL
              </label>
              <input
                type="text"
                value={profilePic}
                onChange={(e) => setProfilePic(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl editorial-input text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1.5">
                Full Name
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl editorial-input text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1.5">
                Username
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl editorial-input text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1.5">
                Email Address {user?.email_verified ? '· Verified' : ''}
              </label>
              <input
                type="email"
                value={email}
                readOnly
                className="w-full px-4 py-2.5 rounded-xl editorial-input text-sm opacity-80 cursor-not-allowed"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1.5">
                Age
              </label>
              <input
                type="number"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl editorial-input text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1.5">
                Gender
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl editorial-input text-sm"
              >
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Non-Binary">Non-Binary</option>
                <option value="Prefer not to say">Prefer not to say</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1.5">
                Home Country
              </label>
              <input
                type="text"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl editorial-input text-sm"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[#CBB89E]/40 dark:border-[#CBB89E]/15 space-y-4">
            <h2 className="font-editorial text-2xl font-semibold">Default Travel Preferences</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1.5">
                  Budget Tier
                </label>
                <select
                  value={budgetPref}
                  onChange={(e) => setBudgetPref(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl editorial-input text-sm"
                >
                  <option value="Budget">Budget ({formatMoney(30, 'USD')} - {formatMoney(70, 'USD')}/day)</option>
                  <option value="Moderate">Moderate ({formatMoney(70, 'USD')} - {formatMoney(150, 'USD')}/day)</option>
                  <option value="Luxury">Luxury ({formatMoney(150, 'USD')}+/day)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1.5">
                  Travel Style
                </label>
                <select
                  value={travelStyle}
                  onChange={(e) => setTravelStyle(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl editorial-input text-sm"
                >
                  <option value="Solo Traveler">Solo Traveler</option>
                  <option value="Couple">Couple / Romantic</option>
                  <option value="Family">Family with Kids</option>
                  <option value="Friends">Group of Friends</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1.5">
                  Preferred Climate
                </label>
                <select
                  value={climatePref}
                  onChange={(e) => setClimatePref(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl editorial-input text-sm"
                >
                  <option value="Tropical">Tropical & Warm</option>
                  <option value="Cold">Alpine & Snow</option>
                  <option value="Temperate">Temperate & Mild</option>
                  <option value="Mediterranean">Mediterranean</option>
                  <option value="Desert">Desert</option>
                </select>
              </div>
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={loading}
              className="px-7 py-3 rounded-full bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] font-semibold text-xs flex items-center gap-2 transition-colors disabled:opacity-50"
            >
              <Save className="w-4 h-4" /> {loading ? 'Saving...' : 'Save Preferences'}
            </button>
          </div>
        </form>
      </div>

      {/* Account Security & Google Identity Management */}
      <div className="editorial-panel rounded-3xl p-6 sm:p-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-editorial text-2xl font-semibold flex items-center gap-2 text-[#171A18] dark:text-[#F6F3EB]">
              <ShieldCheck className="w-5 h-5 text-[#C7754E]" /> Sign-In Methods &amp; Session Security
            </h2>
            <p className="text-xs text-[#6C746F] dark:text-[#CBB89E]">
              Manage your connected Google identity and active device sessions cleanly.
            </p>
          </div>
          {user?.email_verified && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-xs font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" /> Email Verified
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center p-4 rounded-2xl bg-[#EFEAE0]/60 dark:bg-[#142D27]/40 border border-[#CBB89E]/45 dark:border-[#CBB89E]/15">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[#171A18] dark:text-[#F6F3EB]">Google Authentication</p>
            <p className="text-xs text-[#6C746F] dark:text-[#CBB89E]">
              {user?.google_linked
                ? 'Connected to your Google account (matching email ownership verified).'
                : 'Not linked yet. Link your matching Google email for faster sign-in.'}
            </p>
          </div>
          <div className="flex justify-end">
            {user?.google_linked ? (
              <button
                type="button"
                onClick={handleUnlinkGoogle}
                disabled={securityBusy || !user?.has_password}
                title={!user?.has_password ? 'Set a password via Forgot Password before unlinking Google' : 'Unlink Google Sign-In'}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border border-[#CBB89E] text-xs font-semibold hover:border-[#C7754E] disabled:opacity-50"
              >
                <Unlink className="w-3.5 h-3.5" />
                {user?.has_password ? 'Unlink Google Account' : 'Set Password First to Unlink'}
              </button>
            ) : (
              <div className="w-full sm:w-56">
                <GoogleSignInButton onClick={handleLinkGoogle} loading={securityBusy} label="Link Google Account" />
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-[#6C746F] dark:text-[#CBB89E]">
            Revoke all existing authentication tokens across phones, laptops, and browsers immediately.
          </p>
          <button
            type="button"
            onClick={handleLogoutAll}
            disabled={securityBusy}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-[#C7754E]/60 text-[#C7754E] hover:bg-[#C7754E] hover:text-white text-xs font-semibold transition-colors disabled:opacity-50"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out All Devices
          </button>
        </div>
      </div>
    </PageTransition>
  );
};

export default ProfilePage;
