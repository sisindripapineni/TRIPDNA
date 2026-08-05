import React from 'react';
import { Link } from 'react-router-dom';
import { Dna, Heart, Send, Shield, Globe, Award } from 'lucide-react';

const Footer = () => {
  return (
    <footer className="mt-20 border-t border-slate-800 bg-slate-950/80 backdrop-blur-xl text-slate-400">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-8">
          
          {/* Brand Col */}
          <div className="lg:col-span-2 space-y-4">
            <Link to="/" className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white">
                <Dna className="w-5 h-5" />
              </div>
              <span className="text-xl font-extrabold text-white">
                Trip<span className="gradient-text">DNA</span>
              </span>
            </Link>
            <p className="text-sm text-slate-400 leading-relaxed max-w-sm">
              TripDNA uses advanced machine learning content filtering to decode your unique travel personality and generate tailor-made dream itineraries worldwide.
            </p>
            <div className="flex items-center gap-3 pt-2">
              <span className="flex items-center gap-1 text-xs text-indigo-400 bg-indigo-950/60 px-3 py-1.5 rounded-full border border-indigo-800/50">
                <Shield className="w-3.5 h-3.5" /> 100% Encrypted JWT Auth
              </span>
              <span className="flex items-center gap-1 text-xs text-emerald-400 bg-emerald-950/60 px-3 py-1.5 rounded-full border border-emerald-800/50">
                <Globe className="w-3.5 h-3.5" /> 1,000+ Destinations
              </span>
            </div>
          </div>

          {/* Quick Links */}
          <div>
            <h4 className="text-sm font-bold text-slate-200 tracking-wider uppercase mb-4">Platform</h4>
            <ul className="space-y-2.5 text-sm">
              <li><Link to="/recommend" className="hover:text-indigo-400 transition-colors">AI Match Wizard</Link></li>
              <li><Link to="/explorer" className="hover:text-indigo-400 transition-colors">Destination Explorer</Link></li>
              <li><Link to="/itinerary" className="hover:text-indigo-400 transition-colors">Itinerary Generator</Link></li>
              <li><Link to="/budget" className="hover:text-indigo-400 transition-colors">Budget Planner</Link></li>
              <li><Link to="/map" className="hover:text-indigo-400 transition-colors">Interactive Map Hub</Link></li>
            </ul>
          </div>

          {/* Features */}
          <div>
            <h4 className="text-sm font-bold text-slate-200 tracking-wider uppercase mb-4">Tools</h4>
            <ul className="space-y-2.5 text-sm">
              <li><Link to="/checklist" className="hover:text-indigo-400 transition-colors">Travel Checklist</Link></li>
              <li><Link to="/wishlist" className="hover:text-indigo-400 transition-colors">Saved Wishlist</Link></li>
              <li><Link to="/dashboard" className="hover:text-indigo-400 transition-colors">User Dashboard</Link></li>
              <li><Link to="/profile" className="hover:text-indigo-400 transition-colors">Profile Preferences</Link></li>
              <li><Link to="/admin" className="hover:text-indigo-400 transition-colors">Admin Portal</Link></li>
            </ul>
          </div>

          {/* Newsletter */}
          <div>
            <h4 className="text-sm font-bold text-slate-200 tracking-wider uppercase mb-4">Stay Inspired</h4>
            <p className="text-xs text-slate-400 mb-3">Get weekly secret travel deals & AI destination insights.</p>
            <div className="flex gap-2">
              <input
                type="email"
                placeholder="Enter your email"
                className="w-full px-3 py-2 text-xs rounded-xl bg-slate-900 border border-slate-800 text-slate-200 focus:outline-none focus:border-indigo-500"
              />
              <button className="p-2 rounded-xl bg-indigo-600 text-white hover:bg-indigo-500 shrink-0">
                <Send className="w-4 h-4" />
              </button>
            </div>
          </div>

        </div>

        <div className="mt-12 pt-8 border-t border-slate-800/80 flex flex-col sm:flex-row justify-between items-center text-xs text-slate-500 gap-4">
          <p>© 2026 TripDNA Inc. All rights reserved. Crafted with React, Vite & Flask AI.</p>
          <p className="flex items-center gap-1">
            Made with <Heart className="w-3.5 h-3.5 text-rose-500 fill-rose-500" /> for global travelers.
          </p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
