import React, { createContext, useState, useContext } from 'react';

const NotificationContext = createContext();

export const NotificationProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);
  const [notifications, setNotifications] = useState([
    { id: 1, title: 'Trip Reminder', message: 'Your trip to Bali starts in 5 days! Check your packing checklist.', type: 'trip_reminder', timestamp: '10 mins ago', isRead: false },
    { id: 2, title: 'Weather Alert', message: 'Sunny skies expected in Santorini with 24°C ideal beach weather.', type: 'weather_alert', timestamp: '2 hours ago', isRead: false },
    { id: 3, title: 'Booking Confirmation', message: 'Hotel booking confirmed at Ubud Hanging Gardens.', type: 'booking', timestamp: '1 day ago', isRead: true },
    { id: 4, title: 'Festival Alert', message: 'Kyoto Cherry Blossom Festival starts next week!', type: 'festival', timestamp: '2 days ago', isRead: true }
  ]);

  const addToast = (message, type = 'info', duration = 4000) => {
    const id = Date.now();
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, duration);
  };

  const markAllRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
  };

  return (
    <NotificationContext.Provider value={{ toasts, addToast, notifications, markAllRead }}>
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotification = () => useContext(NotificationContext);
