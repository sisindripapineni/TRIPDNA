import React, { useEffect, useRef, Suspense, lazy } from 'react';
import { BrowserRouter, HashRouter, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { NotificationProvider, useNotification } from './context/NotificationContext';
import { LocalizationProvider } from './context/LocalizationContext';
import { initFirebase, trackPageView, listenForegroundMessages } from './services/firebase';
import { AnalyticsConsentBanner } from './components/PrivacyAndNotificationBar';

import Navbar from './components/Navbar';
import Footer from './components/Footer';
import ToastNotification from './components/ToastNotification';
import HomePage from './pages/HomePage';
import ProtectedRoute from './components/ProtectedRoute';

const ChatbotWidget = lazy(() => import('./components/ChatbotWidget'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const SignupPage = lazy(() => import('./pages/SignupPage'));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const RecommendationPage = lazy(() => import('./pages/RecommendationPage'));
const ItineraryPage = lazy(() => import('./pages/ItineraryPage'));
const ExplorerPage = lazy(() => import('./pages/ExplorerPage'));
const BudgetPlannerPage = lazy(() => import('./pages/BudgetPlannerPage'));
const MapPage = lazy(() => import('./pages/MapPage'));
const WishlistPage = lazy(() => import('./pages/WishlistPage'));
const ChecklistPage = lazy(() => import('./pages/ChecklistPage'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'));
const AdminPage = lazy(() => import('./pages/AdminPage'));
const TravelStudioPage = lazy(() => import('./pages/TravelStudioPage'));
const FlightsPage = lazy(() => import('./pages/FlightsPage'));
const TrainsPage = lazy(() => import('./pages/TrainsPage'));

const useHashRouter = import.meta.env.VITE_ROUTER_MODE === 'hash';
const Router = useHashRouter ? HashRouter : BrowserRouter;
const rawBaseUrl = String(import.meta.env.BASE_URL || '/');
const routerBase =
  rawBaseUrl.startsWith('/') ? rawBaseUrl.replace(/\/+$/, '') || '/' : '/';

function RouteFallback() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-4">
      <div className="h-8 w-56 rounded-xl bg-[#EFEAE0] dark:bg-[#1D2421] animate-pulse" />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {[1, 2, 3].map((k) => (
          <div key={k} className="h-64 rounded-2xl bg-[#EFEAE0] dark:bg-[#1D2421] animate-pulse" />
        ))}
      </div>
    </div>
  );
}

function FirebaseTracker() {
  const location = useLocation();
  const navigate = useNavigate();
  const pathnameRef = useRef(location.pathname);
  pathnameRef.current = location.pathname;
  const { addToast, refreshNotifications } = useNotification();

  useEffect(() => {
    let cleanupBack = () => {};
    let active = true;
    import('./services/nativeAndroid')
      .then(async ({ hideNativeSplashScreen, registerAndroidBackButton }) => {
        if (!active) return;
        await hideNativeSplashScreen();
        cleanupBack = await registerAndroidBackButton({
          onBack: () => {
            const closeBtn = document.querySelector('[role="dialog"] button[aria-label*="Close" i], [role="dialog"] button[aria-label*="Dismiss" i]');
            if (closeBtn) {
              closeBtn.click();
              return true;
            }
            if (pathnameRef.current !== '/') {
              navigate(-1);
              return true;
            }
            return false;
          },
        });
      })
      .catch(() => {});
    return () => {
      active = false;
      cleanupBack?.();
    };
  }, [navigate]);

  useEffect(() => {
    let active = true;
    let unsub = () => {};
    const boot = () => {
      if (!active) return;
      initFirebase();
      listenForegroundMessages((payload) => {
        const title = payload?.notification?.title || payload?.data?.title;
        const body = payload?.notification?.body || payload?.data?.body;
        if (title || body) {
          addToast(body ? `${title}: ${body}` : title, 'info');
          refreshNotifications?.();
        }
      }).then((fn) => {
        if (active && typeof fn === 'function') unsub = fn;
      });
    };

    let timerId;
    let idleId;
    if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
      idleId = window.requestIdleCallback(boot, { timeout: 1500 });
    } else {
      timerId = setTimeout(boot, 600);
    }

    return () => {
      active = false;
      if (idleId && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleId);
      }
      if (timerId) clearTimeout(timerId);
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
                  <Suspense fallback={<RouteFallback />}>
                    <Routes>
                      <Route path="/" element={<HomePage />} />
                      <Route path="/login" element={<LoginPage />} />
                      <Route path="/signup" element={<SignupPage />} />
                      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                      <Route path="/recover" element={<ForgotPasswordPage />} />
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
                  </Suspense>
                </main>
                <FirebaseTracker />
                <Footer />
                <Suspense fallback={null}>
                  <ChatbotWidget />
                </Suspense>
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
