import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';
import PageTransition from '../components/PageTransition';
import { CURATED_DESTINATION_MEDIA } from '../services/mediaService';
import { Compass, Mail, Lock, Eye, EyeOff, LogIn, UserCheck, Shield } from 'lucide-react';

const LoginPage = () => {
  const navigate = useNavigate();
  const { login } = useAuth();
  const { addToast } = useNotification();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    const res = await login(email, password);
    setLoading(false);

    if (res.success) {
      addToast(`Welcome back, ${res.user.username}.`, 'success');
      if (res.user.role === 'admin') {
        navigate('/admin');
      } else {
        navigate('/dashboard');
      }
    } else {
      addToast(res.error, 'error');
    }
  };

  return (
    <PageTransition className="min-h-[82vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-4xl editorial-panel rounded-3xl overflow-hidden grid grid-cols-1 md:grid-cols-12">
        {/* Editorial Left Photography Column */}
        <div className="hidden md:flex md:col-span-5 relative bg-[#142D27] text-[#F6F3EB] p-8 flex-col justify-between overflow-hidden">
          <img
            src={CURATED_DESTINATION_MEDIA.amalfi.url}
            alt={CURATED_DESTINATION_MEDIA.amalfi.label}
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#142D27] via-[#142D27]/50 to-[#142D27]/40" />
          <div className="relative z-10 flex items-center gap-2">
            <Compass className="w-5 h-5 text-[#C7754E]" />
            <span className="font-editorial text-2xl font-semibold">TripDNA</span>
          </div>
          <div className="relative z-10 space-y-2">
            <p className="font-editorial text-3xl leading-snug">
              Return to your curated itineraries and saved destinations.
            </p>
            <p className="text-[11px] text-[#CBB89E]">{CURATED_DESTINATION_MEDIA.amalfi.label}</p>
          </div>
        </div>

        {/* Form Column */}
        <div className="md:col-span-7 p-8 sm:p-10 space-y-6">
          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C7754E]">
              Member Access
            </span>
            <h1 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#171A18] dark:text-[#F6F3EB]">
              Sign In
            </h1>
            <p className="text-xs text-[#6C746F] dark:text-[#CBB89E]">
              Access your Travel DNA passport, wishlist, and saved itineraries.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1.5">
                Email or Username
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#C7754E]" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="user@tripdna.com"
                  className="w-full pl-10 pr-4 py-3 rounded-xl editorial-input text-sm"
                />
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
                  placeholder="••••••••"
                  className="w-full pl-10 pr-10 py-3 rounded-xl editorial-input text-sm"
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

            <div className="flex items-center justify-between text-xs">
              <label className="flex items-center gap-2 text-[#48504B] dark:text-[#CBB89E] cursor-pointer">
                <input type="checkbox" defaultChecked className="accent-[#C7754E] rounded" />
                Keep me signed in
              </label>
              <button
                type="button"
                onClick={() => addToast('Password recovery requires email service configuration.', 'info')}
                className="text-[#C7754E] font-semibold hover:underline"
              >
                Forgot password?
              </button>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-full bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] font-semibold text-xs tracking-wide transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <LogIn className="w-4 h-4" /> {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <p className="text-center text-xs text-[#6C746F] dark:text-[#CBB89E]">
            New to TripDNA?{' '}
            <Link to="/signup" className="text-[#C7754E] font-semibold hover:underline">
              Create your passport
            </Link>
          </p>
        </div>
      </div>
    </PageTransition>
  );
};

export default LoginPage;
