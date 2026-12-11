import axios from 'axios';

const PRODUCTION_API_URL = 'https://tripdna-backend-vift.onrender.com/api';

export function resolveApiBaseUrl(envOverride = null) {
  const env = envOverride || (typeof import.meta !== 'undefined' && import.meta.env) || {};
  const explicit = String(env.VITE_API_BASE_URL || '').trim();
  if (explicit) {
    const clean = explicit.replace(/\/+$/, '');
    if (clean.startsWith('http://') || clean.startsWith('https://')) {
      return clean.endsWith('/api') ? clean : `${clean}/api`;
    }
    return clean || '/api';
  }
  return env.PROD ? PRODUCTION_API_URL : '/api';
}

const API = axios.create({
  baseURL: resolveApiBaseUrl(),
  headers: {
    'Content-Type': 'application/json'
  }
});

// Interceptor to attach JWT token
API.interceptors.request.use((config) => {
  const token = localStorage.getItem('tripdna_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
}, (error) => Promise.reject(error));

export default API;
