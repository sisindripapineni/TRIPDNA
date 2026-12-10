import React, { createContext, useState, useContext, useEffect, useCallback } from 'react';
import API from '../services/api';
import { useAuth } from './AuthContext';

const NotificationContext = createContext();

export const NotificationProvider = ({ children }) => {
  const { user } = useAuth();
  const [toasts, setToasts] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [loadingNotifications, setLoadingNotifications] = useState(false);
  const [dataState, setDataState] = useState('cached'); // live | cached | estimated | unavailable

  const addToast = useCallback((message, type = 'info', duration = 4000) => {
    const id = Date.now() + Math.random();
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, duration);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const refreshNotifications = useCallback(async () => {
    if (!user) {
      setNotifications([
        {
          id: 'welcome-guest',
          title: 'Personalize Your Journey',
          message: 'Sign in or complete the AI Travel DNA questionnaire to sync saved trips and destination alerts.',
          type: 'system',
          timestamp: 'Session',
          isRead: false,
          sourceState: 'cached',
        },
      ]);
      setDataState('cached');
      return;
    }

    setLoadingNotifications(true);
    try {
      const res=await API.get('/notifications');
      setNotifications((res.data.notifications||[]).map(n=>({...n,isRead:n.is_read,sourceState:'live',link:'/dashboard'})));
      setDataState('live');
    } catch {
      setDataState('unavailable');
    } finally {
      setLoadingNotifications(false);
    }
  }, [user]);

  useEffect(() => {
    refreshNotifications();
  }, [refreshNotifications]);

  const markAllRead = async () => { if(!user)return; try{await API.put('/notifications/read',{});await refreshNotifications()}catch{addToast('Could not update notifications.','error')} };

  const markOneRead = async (id) => { if(!user)return;try{await API.put('/notifications/read',{id});await refreshNotifications()}catch{addToast('Could not update notification.','error')} };

  return (
    <NotificationContext.Provider
      value={{
        toasts,
        addToast,
        dismissToast,
        notifications,
        loadingNotifications,
        dataState,
        markAllRead,
        markOneRead,
        refreshNotifications,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotification = () => useContext(NotificationContext);
