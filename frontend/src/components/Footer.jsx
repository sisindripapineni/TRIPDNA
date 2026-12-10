import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Compass, Send, Globe } from 'lucide-react';
import { useNotification } from '../context/NotificationContext';
import { useLocalization } from '../context/LocalizationContext';

const Footer = () => {
  const [email, setEmail] = useState('');
  const { addToast } = useNotification();
  const { prefs, ratesData } = useLocalization();

  const handleDispatchSubscribe = (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    addToast('Travel dispatch preferences saved for this session.', 'info');
    setEmail('');
  };

  return (
    <footer className="mt-16 bg-[#142D27] text-[#E3D7C5] border-t border-[#CBB89E]/25 print:hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10">
          {/* Editorial Brand */}
          <div className="lg:col-span-4 space-y-4">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-[#F6F3EB]/10 border border-[#CBB89E]/40 flex items-center justify-center">
                <Compass className="w-4 h-4 text-[#C7754E]" />
              </div>
              <span className="font-editorial text-2xl font-semibold text-[#F6F3EB]">
                Trip<span className="italic text-[#C7754E]">DNA</span>
              </span>
            </Link>
            <p className="text-xs sm:text-sm text-[#CBB89E] leading-relaxed max-w-sm">
              Thoughtful travel planning pairing tailored destination discovery, chronological day-by-day itineraries, and transparent regional budgeting.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
              <span className="inline-flex items-center gap-1.5 text-[#F6F3EB] bg-[#1D3E36] px-3 py-1 rounded-full border border-[#CBB89E]/25">
                <Globe className="w-3 h-3 text-[#C7754E]" />
                {prefs.country} • {prefs.currency}
              </span>
              {ratesData.effective_date && (
                <span className="text-[#CBB89E]/80">
                  FX: {ratesData.source} ({ratesData.effective_date})
                </span>
              )}
            </div>
          </div>

          {/* Discovery */}
          <div className="lg:col-span-2">
            <h4 className="text-[11px] font-semibold text-[#CBB89E] tracking-[0.18em] uppercase mb-4">
              Discover
            </h4>
            <ul className="space-y-2.5 text-xs sm:text-sm">
              <li><Link to="/explorer" className="hover:text-[#F6F3EB] transition-colors">Destinations</Link></li>
              <li><Link to="/recommend" className="hover:text-[#F6F3EB] transition-colors">Travel DNA Match</Link></li>
              <li><Link to="/stays" className="hover:text-[#F6F3EB] transition-colors">Stays & Dining</Link></li>
              <li><Link to="/map" className="hover:text-[#F6F3EB] transition-colors">Interactive Atlas</Link></li>
            </ul>
          </div>

          {/* Planning Suite */}
          <div className="lg:col-span-3">
            <h4 className="text-[11px] font-semibold text-[#CBB89E] tracking-[0.18em] uppercase mb-4">
              Plan Your Trip
            </h4>
            <ul className="space-y-2.5 text-xs sm:text-sm">
              <li><Link to="/itinerary" className="hover:text-[#F6F3EB] transition-colors">Day-by-Day Itinerary</Link></li>
              <li><Link to="/budget" className="hover:text-[#F6F3EB] transition-colors">Budget Planner</Link></li>
              <li><Link to="/checklist" className="hover:text-[#F6F3EB] transition-colors">Packing Checklist</Link></li>
              <li><Link to="/wishlist" className="hover:text-[#F6F3EB] transition-colors">Saved Places</Link></li>
              <li><Link to="/dashboard" className="hover:text-[#F6F3EB] transition-colors">My Trips</Link></li>
            </ul>
          </div>

          {/* Seasonal Dispatch */}
          <div className="lg:col-span-3 space-y-3">
            <h4 className="text-[11px] font-semibold text-[#CBB89E] tracking-[0.18em] uppercase">
              Seasonal Travel Notes
            </h4>
            <p className="text-xs text-[#CBB89E]/90 leading-relaxed">
              Receive seasonal destination guides and route inspiration.
            </p>
            <form onSubmit={handleDispatchSubscribe} className="flex gap-2">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@domain.com"
                aria-label="Email address for seasonal travel notes"
                className="w-full px-3.5 py-2 text-xs rounded-full bg-[#0E201C] border border-[#CBB89E]/30 text-[#F6F3EB] placeholder:text-[#CBB89E]/50 focus:outline-none focus:border-[#C7754E]"
              />
              <button
                type="submit"
                aria-label="Subscribe"
                className="p-2.5 rounded-full bg-[#C7754E] text-[#F6F3EB] hover:bg-[#B2623D] transition-colors shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-[#CBB89E]/20 flex flex-col sm:flex-row justify-between items-center text-[11px] text-[#CBB89E]/75 gap-3">
          <p>© {new Date().getFullYear()} TripDNA. Curated global travel planning.</p>
          <div className="flex items-center gap-4">
            <Link to="/profile" className="hover:text-[#F6F3EB]">Profile</Link>
            <Link to="/notifications" className="hover:text-[#F6F3EB]">Briefings</Link>
            <Link to="/admin" className="hover:text-[#F6F3EB]">Admin</Link>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
