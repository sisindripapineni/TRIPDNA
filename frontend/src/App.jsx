import React, { useEffect } from 'react';
import { BrowserRouter, HashRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { NotificationProvider, useNotification } from './context/NotificationContext';
import { LocalizationProvider } from './context/LocalizationContext';
import { initFirebase, trackPageView, listenForegroundMessages } from './services/firebase';
import { AnalyticsConsentBanner } from './components/PrivacyAndNotificationBar';

import Navbar from './components/Navbar';
import Footer from './components/Footer';
import ChatbotWidget from './components/ChatbotWidget';
import ToastNotification from './components/ToastNotification';

import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import SignupPage from './pages/SignupPage';
import DashboardPage from './pages/DashboardPage';
import ProfilePage from './pages/ProfilePage';
import RecommendationPage from './pages/RecommendationPage';
import ItineraryPage from './pages/ItineraryPage';
import ExplorerPage from './pages/ExplorerPage';
import BudgetPlannerPage from './pages/BudgetPlannerPage';
import MapPage from './pages/MapPage';
import WishlistPage from './pages/WishlistPage';
import ChecklistPage from './pages/ChecklistPage';
import NotificationsPage from './pages/NotificationsPage';
import AdminPage from './pages/AdminPage';
import HotelRestaurantPage from './pages/HotelRestaurantPage';

import ProtectedRoute from './components/ProtectedRoute';
import TravelStudioPage from './pages/TravelStudioPage';
import FlightsPage from './pages/FlightsPage';
import TrainsPage from './pages/TrainsPage';

const useHashRouter = import.meta.env.VITE_ROUTER_MODE === 'hash';
const Router = useHashRouter ? HashRouter : BrowserRouter;
const rawBaseUrl = String(import.meta.env.BASE_URL || '/');
const routerBase =
  rawBaseUrl.startsWith('/') ? rawBaseUrl.replace(/\/+$/, '') || '/' : '/';

function FirebaseTracker() {
  const location = useLocation();
  const { addToast, refreshNotifications } = useNotification();

  useEffect(() => {
    initFirebase();
    let unsub = () => {};
    listenForegroundMessages((payload) => {
      const title = payload?.notification?.title || payload?.data?.title;
      const body = payload?.notification?.body || payload?.data?.body;
      if (title || body) {
        addToast(body ? `${title}: ${body}` : title, 'info');
        refreshNotifications?.();
      }
    }).then((fn) => {
      if (typeof fn === 'function') unsub = fn;
    });
    return () => {
      try {
        unsub();
      } catch {}
    };
  }, []);

  useEffect(() => {
    trackPageView(location.pathname);
  }, [location.pathname]);

  return <AnalyticsConsentBanner />;
}

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <LocalizationProvider>
          <NotificationProvider>
            <Router {...(useHashRouter ? {} : { basename: routerBase })}>
              <div className="min-h-screen flex flex-col justify-between bg-[#F6F3EB] text-[#171A18] dark:bg-[#171A18] dark:text-[#F6F3EB] transition-colors duration-300">
                <Navbar />
                <main className="flex-1">
                  <Routes>
                    <Route path="/" element={<HomePage />} />
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/signup" element={<SignupPage />} />
                    <Route path="/dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
                    <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
                    <Route path="/recommend" element={<RecommendationPage />} />
                    <Route path="/itinerary" element={<ItineraryPage />} />
                    <Route path="/explorer" element={<ExplorerPage />} />
                    <Route path="/stays" element={<TravelStudioPage mode="discover" initialCategory="hotel" key="stays" />} />
                    <Route path="/budget" element={<BudgetPlannerPage />} />
                    <Route path="/map" element={<MapPage />} />
                    <Route path="/wishlist" element={<ProtectedRoute><WishlistPage /></ProtectedRoute>} />
                    <Route path="/checklist" element={<ProtectedRoute><ChecklistPage /></ProtectedRoute>} />
                    <Route path="/notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
                    <Route path="/studio" element={<TravelStudioPage key="studio" />} />
                    <Route path="/discover" element={<TravelStudioPage mode="discover" key="discover" />} />
                    <Route path="/compare" element={<TravelStudioPage mode="compare" key="compare" />} />
                    <Route path="/flights" element={<FlightsPage />} />
                    <Route path="/trains" element={<TrainsPage />} />
                    <Route path="/live" element={<ProtectedRoute><TravelStudioPage mode="live" key="live" /></ProtectedRoute>} />
                    <Route path="/admin" element={<ProtectedRoute adminOnly={true}><AdminPage /></ProtectedRoute>} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </main>
                <Footer />
                <ChatbotWidget />
                <FirebaseTracker />
                <ToastNotification />
              </div>
            </Router>
          </NotificationProvider>
        </LocalizationProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
