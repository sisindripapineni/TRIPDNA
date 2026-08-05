import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { NotificationProvider } from './context/NotificationContext';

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
import AdminPage from './pages/AdminPage';
import HotelRestaurantPage from './pages/HotelRestaurantPage';

import ProtectedRoute from './components/ProtectedRoute';

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <NotificationProvider>
          <Router>
            <div className="min-h-screen flex flex-col justify-between bg-slate-900 text-slate-100 transition-colors duration-300">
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
                  <Route path="/stays" element={<HotelRestaurantPage />} />
                  <Route path="/budget" element={<BudgetPlannerPage />} />
                  <Route path="/map" element={<MapPage />} />
                  <Route path="/wishlist" element={<ProtectedRoute><WishlistPage /></ProtectedRoute>} />
                  <Route path="/checklist" element={<ProtectedRoute><ChecklistPage /></ProtectedRoute>} />
                  <Route path="/admin" element={<ProtectedRoute adminOnly={true}><AdminPage /></ProtectedRoute>} />
                </Routes>
              </main>
              <Footer />
              <ChatbotWidget />
              <ToastNotification />
            </div>
          </Router>
        </NotificationProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
