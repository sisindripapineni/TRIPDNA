import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';
import PageTransition from '../components/PageTransition';
import { CURATED_DESTINATION_MEDIA } from '../services/mediaService';
import { Compass, User, Mail, Lock, UserPlus, Eye, EyeOff } from 'lucide-react';

const SignupPage = () => {
  const navigate = useNavigate();
  const { register } = useAuth();
  const { addToast } = useNotification();

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [country, setCountry] = useState((Intl.DateTimeFormat().resolvedOptions().timeZone==='Asia/Kolkata'||navigator.language.endsWith('-IN'))?'India':'United States');
  const [budgetPref, setBudgetPref] = useState('Moderate');
  const [travelStyle, setTravelStyle] = useState('Solo Traveler');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    const res = await register({
      username,
      email,
      password,
      country,
      budget_pref: budgetPref,
      travel_style: travelStyle,
    });
    setLoading(false);

    if (res.success) {
      addToast('Travel passport created. Welcome to TripDNA.', 'success');
      navigate('/dashboard');
    } else {
      addToast(res.error, 'error');
    }
  };

  return (
    <PageTransition className="min-h-[85vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-4xl editorial-panel rounded-3xl overflow-hidden grid grid-cols-1 md:grid-cols-12">
        <div className="hidden md:flex md:col-span-5 relative bg-[#142D27] text-[#F6F3EB] p-8 flex-col justify-between overflow-hidden">
          <img
            src={CURATED_DESTINATION_MEDIA.kyoto.url}
            alt={CURATED_DESTINATION_MEDIA.kyoto.label}
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#142D27] via-[#142D27]/50 to-[#142D27]/40" />
          <div className="relative z-10 flex items-center gap-2">
            <Compass className="w-5 h-5 text-[#C7754E]" />
            <span className="font-editorial text-2xl font-semibold">TripDNA</span>
          </div>
          <div className="relative z-10 space-y-2">
            <p className="font-editorial text-3xl leading-snug">
              Establish your travel signature for personalized curation.
            </p>
            <p className="text-[11px] text-[#CBB89E]">{CURATED_DESTINATION_MEDIA.kyoto.label}</p>
          </div>
        </div>

        <div className="md:col-span-7 p-8 sm:p-10 space-y-6">
          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C7754E]">
              Create Passport
            </span>
            <h1 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#171A18] dark:text-[#F6F3EB]">
              Join TripDNA
            </h1>
            <p className="text-xs text-[#6C746F] dark:text-[#CBB89E]">
              Set your initial budget tier and travel style to personalize recommendations.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1.5">
                  Username
                </label>
                <div className="relative">
                  <User className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#C7754E]" />
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="alex_explorer"
                    className="w-full pl-10 pr-3 py-2.5 rounded-xl editorial-input text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1.5">
                  Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#C7754E]" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="alex@example.com"
                    className="w-full pl-10 pr-3 py-2.5 rounded-xl editorial-input text-sm"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#C7754E]" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl editorial-input text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#6C746F]"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1">
                  Country
                </label>
                <input
                  type="text"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl editorial-input text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1">
                  Budget Tier
                </label>
                <select
                  value={budgetPref}
                  onChange={(e) => setBudgetPref(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl editorial-input text-xs"
                >
                  <option value="Budget">Budget</option>
                  <option value="Moderate">Moderate</option>
                  <option value="Luxury">Luxury</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1">
                  Travel Style
                </label>
                <select
                  value={travelStyle}
                  onChange={(e) => setTravelStyle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl editorial-input text-xs"
                >
                  <option value="Solo Traveler">Solo</option>
                  <option value="Couple">Couple</option>
                  <option value="Family">Family</option>
                  <option value="Friends">Friends</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-full bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] font-semibold text-xs tracking-wide transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <UserPlus className="w-4 h-4" /> {loading ? 'Creating Passport...' : 'Create Account'}
            </button>
          </form>

          <p className="text-center text-xs text-[#6C746F] dark:text-[#CBB89E]">
            Already registered?{' '}
            <Link to="/login" className="text-[#C7754E] font-semibold hover:underline">
              Sign In
            </Link>
          </p>
        </div>
      </div>
    </PageTransition>
  );
};

export default SignupPage;
