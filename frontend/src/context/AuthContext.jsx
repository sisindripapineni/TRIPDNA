import React, { createContext, useState, useEffect, useContext } from 'react';
import API from '../services/api';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('tripdna_token') || null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (token) {
      fetchProfile();
    } else {
      setLoading(false);
    }
  }, [token]);

  const fetchProfile = async () => {
    try {
      const res = await API.get('/profile');
      if (res.data.user) {
        setUser(res.data.user);
      }
    } catch (err) {
      console.error('Failed to fetch profile:', err);
      // If token invalid, clear
      logout();
    } finally {
      setLoading(false);
    }
  };

  const login = async (email, password) => {
    try {
      const res = await API.post('/login', { email, password });
      const { token, user } = res.data;
      localStorage.setItem('tripdna_token', token);
      setToken(token);
      setUser(user);
      return { success: true, user };
    } catch (err) {
      return { 
        success: false, 
        error: err.response?.data?.error || 'Login failed. Check credentials.' 
      };
    }
  };

  const register = async (userData) => {
    try {
      const res = await API.post('/register', userData);
      const { token, user } = res.data;
      localStorage.setItem('tripdna_token', token);
      setToken(token);
      setUser(user);
      return { success: true, user };
    } catch (err) {
      return { 
        success: false, 
        error: err.response?.data?.error || 'Registration failed.' 
      };
    }
  };

  const logout = async () => {
    try {
      await API.post('/logout');
    } catch (e) {
      // ignore error
    }
    localStorage.removeItem('tripdna_token');
    setToken(null);
    setUser(null);
  };

  const updateProfile = async (updatedData) => {
    try {
      const res = await API.put('/profile', updatedData);
      setUser(res.data.user);
      return { success: true, user: res.data.user };
    } catch (err) {
      return { success: false, error: err.response?.data?.error || 'Failed to update profile.' };
    }
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, logout, updateProfile, fetchProfile }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
