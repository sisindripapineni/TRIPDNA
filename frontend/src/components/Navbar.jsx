import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';
import DarkToggle from './DarkToggle';
import RegionCurrencySelector from './RegionCurrencySelector';
import {
  Compass, Bell, LogOut, Menu, X, ChevronRight, Sparkles, User
} from 'lucide-react';

const Navbar = () => {
  const { user, logout } = useAuth();
  const { notifications, markAllRead } = useNotification();
  const [showNotifications, setShowNotifications] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const notifRef = useRef(null);

  const isHome = location.pathname === '/';
  const transparentOverHero = isHome && !scrolled && !mobileMenuOpen;
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onClickOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setShowNotifications(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const isActive = (path) => location.pathname === path;

  const navLinks = [
    { name: 'Explore', path: '/explorer' },
    { name: 'Flights', path: '/flights' },
    { name: 'Trains', path: '/trains' },
    { name: 'Stays', path: '/stays' },
    { name: 'Travel DNA', path: '/recommend' },
    { name: 'AI Studio', path: '/studio' },
    { name: 'Compare', path: '/compare' },
    ...(user ? [{name:'My Trips',path:'/dashboard'},{name:'Live',path:'/live'}] : []),
  ];

  if (user?.role === 'admin') {
    navLinks.push({ name: 'Admin', path: '/admin' });
  }

  return (
    <header
      className={`${
        isHome ? 'fixed top-0 left-0 right-0' : 'sticky top-0'
      } z-40 transition-all duration-300 ${
        transparentOverHero
          ? 'bg-gradient-to-b from-[#142D27]/85 via-[#142D27]/45 to-transparent text-[#F6F3EB] border-b border-transparent'
          : 'bg-[#F6F3EB]/95 dark:bg-[#171A18]/95 backdrop-blur-xl text-[#171A18] dark:text-[#F6F3EB] border-b border-[#CBB89E]/45 dark:border-[#CBB89E]/15 shadow-sm'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-3 min-h-[4.5rem] py-2.5">
          {/* Brand Logo */}
          <Link to="/" className="flex items-center gap-2.5 group shrink-0">
            <div
              className={`w-9 h-9 rounded-full flex items-center justify-center transition-transform duration-300 group-hover:scale-105 ${
                transparentOverHero
                  ? 'bg-[#F6F3EB]/15 border border-[#CBB89E]/50 text-[#F6F3EB]'
                  : 'bg-[#142D27] text-[#F6F3EB] border border-[#CBB89E]/40'
              }`}
            >
              <Compass className="w-4 h-4 text-[#C7754E]" />
            </div>
            <div className="flex flex-col leading-none">
              <span className="font-editorial text-2xl font-semibold tracking-tight">
                Trip<span className="italic text-[#C7754E]">DNA</span>
              </span>
              <span
                className={`text-[9px] uppercase tracking-[0.22em] font-medium ${
                  transparentOverHero
                    ? 'text-[#E3D7C5]/85'
                    : 'text-[#6C746F] dark:text-[#CBB89E]/75'
                }`}
              >
                Travel Atelier
              </span>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav aria-label="Primary" className="hidden xl:flex items-center gap-0.5">
            {navLinks.map((link) => (
              <Link
                key={link.path}
                to={link.path}
                className={`px-2.5 py-1.5 rounded-full text-xs font-medium tracking-wide whitespace-nowrap transition-all ${
                  isActive(link.path)
                    ? transparentOverHero
                      ? 'bg-[#F6F3EB] text-[#142D27] font-semibold'
                      : 'bg-[#142D27] text-[#F6F3EB] dark:bg-[#C7754E] dark:text-[#F6F3EB] font-semibold'
                    : transparentOverHero
                    ? 'text-[#F6F3EB]/90 hover:text-[#F6F3EB] hover:bg-[#F6F3EB]/10'
                    : 'text-[#48504B] dark:text-[#D9D2C5] hover:text-[#142D27] dark:hover:text-[#F6F3EB] hover:bg-[#EFEAE0] dark:hover:bg-[#1D2421]'
                }`}
              >
                {link.name}
              </Link>
            ))}
          </nav>

          {/* Right Controls */}
          <div className="hidden lg:flex items-center gap-2 shrink-0">
            <RegionCurrencySelector transparentMode={transparentOverHero} />
            <DarkToggle transparentMode={transparentOverHero} />

            {/* Notifications Dropdown */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setShowNotifications((prev) => !prev)}
                aria-label="Toggle travel notifications"
                className={`relative p-2 rounded-full transition-colors border ${
                  transparentOverHero
                    ? 'bg-[#F6F3EB]/10 hover:bg-[#F6F3EB]/20 text-[#F6F3EB] border-[#F6F3EB]/25'
                    : 'bg-[#EFEAE0] dark:bg-[#1D2421] text-[#142D27] dark:text-[#CBB89E] border-[#CBB89E]/60 dark:border-[#CBB89E]/20 hover:border-[#C7754E]'
                }`}
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-[#C7754E] text-[#F6F3EB] text-[10px] font-bold rounded-full flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>

              {showNotifications && (
                <div className="absolute right-0 mt-3 w-80 editorial-panel rounded-2xl p-4 z-50 text-[#171A18] dark:text-[#F6F3EB]">
                  <div className="flex justify-between items-center pb-3 border-b border-[#CBB89E]/40 dark:border-[#CBB89E]/15">
                    <h4 className="font-editorial text-lg font-semibold">Travel Briefings</h4>
                    <button
                      type="button"
                      onClick={markAllRead}
                      className="text-[11px] font-semibold text-[#C7754E] hover:underline"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="mt-3 space-y-2 max-h-64 overflow-y-auto pr-1">
                    {notifications.map((n) => (
                      <div
                        key={n.id}
                        className={`p-3 rounded-xl border text-xs transition-colors ${
                          n.isRead
                            ? 'bg-[#F6F3EB]/60 dark:bg-[#171A18]/40 border-[#CBB89E]/30 dark:border-[#CBB89E]/10 opacity-75'
                            : 'bg-[#EFEAE0] dark:bg-[#142D27]/70 border-[#C7754E]/40'
                        }`}
                      >
                        <div className="font-semibold flex justify-between gap-2">
                          <span>{n.title}</span>
                          <span className="text-[10px] text-[#6C746F] dark:text-[#CBB89E] shrink-0">
                            {n.timestamp}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-[#48504B] dark:text-[#D9D2C5] leading-relaxed">
                          {n.message}
                        </p>
                      </div>
                    ))}
                  </div>
                  <div className="pt-3 mt-2 border-t border-[#CBB89E]/40 dark:border-[#CBB89E]/15">
                    <Link
                      to="/notifications"
                      onClick={() => setShowNotifications(false)}
                      className="flex items-center justify-center gap-1 text-xs font-semibold text-[#142D27] dark:text-[#CBB89E] hover:text-[#C7754E]"
                    >
                      View all notifications <ChevronRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {user ? (
              <div className="flex items-center gap-2">
                <Link
                  to="/dashboard"
                  className={`flex items-center gap-2 p-1 pr-3 rounded-full border transition-all ${
                    transparentOverHero
                      ? 'bg-[#F6F3EB]/15 border-[#F6F3EB]/30 text-[#F6F3EB] hover:bg-[#F6F3EB]/25'
                      : 'bg-[#EFEAE0] dark:bg-[#1D2421] border-[#CBB89E]/60 dark:border-[#CBB89E]/25 hover:border-[#C7754E]'
                  }`}
                >
                  <img
                    src={user.profile_pic}
                    alt={user.username}
                    className="w-7 h-7 rounded-full object-cover border border-[#CBB89E]"
                  />
                  <span className="text-xs font-semibold max-w-[90px] truncate">{user.username}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    navigate('/');
                  }}
                  aria-label="Sign out"
                  title="Sign Out"
                  className={`p-2 rounded-full border transition-colors ${
                    transparentOverHero
                      ? 'bg-[#F6F3EB]/10 border-[#F6F3EB]/25 text-[#F6F3EB] hover:bg-[#C7754E]'
                      : 'bg-[#EFEAE0] dark:bg-[#1D2421] border-[#CBB89E]/60 dark:border-[#CBB89E]/20 text-[#171A18] dark:text-[#F6F3EB] hover:bg-[#C7754E] hover:text-[#F6F3EB]'
                  }`}
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <Link
                  to="/login"
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                    transparentOverHero
                      ? 'text-[#F6F3EB] hover:bg-[#F6F3EB]/10'
                      : 'text-[#142D27] dark:text-[#F6F3EB] hover:bg-[#EFEAE0] dark:hover:bg-[#1D2421]'
                  }`}
                >
                  Sign In
                </Link>
                <Link
                  to="/signup"
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-1 ${
                    transparentOverHero
                      ? 'bg-[#F6F3EB] text-[#142D27] hover:bg-[#CBB89E]'
                      : 'bg-[#142D27] text-[#F6F3EB] hover:bg-[#C7754E]'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#C7754E]" /> Join
                </Link>
              </div>
            )}
          </div>

          {/* Mobile/Tablet Controls */}
          <div className="flex xl:hidden items-center gap-2 shrink-0">
            <div className="lg:hidden flex items-center gap-1.5">
              <RegionCurrencySelector transparentMode={transparentOverHero} />
              <DarkToggle transparentMode={transparentOverHero} />
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className={`p-2 rounded-full border ${
                transparentOverHero
                  ? 'border-[#F6F3EB]/30 text-[#F6F3EB] bg-[#F6F3EB]/10'
                  : 'border-[#CBB89E]/60 dark:border-[#CBB89E]/20 text-[#171A18] dark:text-[#F6F3EB]'
              }`}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile & Tablet Drawer */}
      {mobileMenuOpen && (
        <div className="xl:hidden bg-[#F6F3EB] dark:bg-[#171A18] text-[#171A18] dark:text-[#F6F3EB] border-t border-[#CBB89E]/40 dark:border-[#CBB89E]/15 px-4 pt-3 pb-6 space-y-3 shadow-editorial">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <Link
              to="/"
              onClick={() => setMobileMenuOpen(false)}
              className={`px-3.5 py-2.5 rounded-xl text-xs font-semibold ${
                isActive('/')
                  ? 'bg-[#142D27] text-[#F6F3EB]'
                  : 'bg-[#EFEAE0] dark:bg-[#1D2421]'
              }`}
            >
              Home
            </Link>
            {navLinks.map((link) => (
              <Link
                key={link.path}
                to={link.path}
                onClick={() => setMobileMenuOpen(false)}
                className={`px-3.5 py-2.5 rounded-xl text-xs font-semibold ${
                  isActive(link.path)
                    ? 'bg-[#142D27] text-[#F6F3EB] dark:bg-[#C7754E]'
                    : 'bg-[#EFEAE0] dark:bg-[#1D2421]'
                }`}
              >
                {link.name}
              </Link>
            ))}
            <Link
              to="/notifications"
              onClick={() => setMobileMenuOpen(false)}
              className={`px-3.5 py-2.5 rounded-xl text-xs font-semibold ${
                isActive('/notifications')
                  ? 'bg-[#142D27] text-[#F6F3EB]'
                  : 'bg-[#EFEAE0] dark:bg-[#1D2421]'
              }`}
            >
              Briefings ({unreadCount})
            </Link>
          </div>

          <div className="pt-3 border-t border-[#CBB89E]/40 dark:border-[#CBB89E]/15 flex flex-col sm:flex-row gap-2">
            {user ? (
              <>
                <Link
                  to="/dashboard"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-[#142D27] text-[#F6F3EB] text-center text-xs font-semibold flex items-center justify-center gap-2"
                >
                  <User className="w-3.5 h-3.5" /> Dashboard ({user.username})
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    setMobileMenuOpen(false);
                    navigate('/');
                  }}
                  className="py-2.5 px-4 rounded-xl bg-[#C7754E]/15 text-[#C7754E] text-center text-xs font-semibold"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex-1 py-2.5 text-center text-xs font-semibold rounded-xl bg-[#EFEAE0] dark:bg-[#1D2421]"
                >
                  Sign In
                </Link>
                <Link
                  to="/signup"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex-1 py-2.5 text-center text-xs font-semibold rounded-xl bg-[#142D27] text-[#F6F3EB]"
                >
                  Create Account
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
};

export default Navbar;
