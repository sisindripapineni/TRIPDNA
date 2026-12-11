import axios from 'axios';

const PRODUCTION_API_URL = 'https://tripdna-backend-vift.onrender.com/api';
export const TOKEN_STORAGE_KEY = 'tripdna_token';
export const REMEMBER_PREF_KEY = 'tripdna_remember_me';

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

export function getStoredToken() {
  try {
    return (
      localStorage.getItem(TOKEN_STORAGE_KEY) ||
      sessionStorage.getItem(TOKEN_STORAGE_KEY) ||
      null
    );
  } catch {
    return null;
  }
}

export function setStoredToken(token, rememberMe = true) {
  try {
    if (!token) {
      clearStoredToken();
      return;
    }
    if (rememberMe) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
      localStorage.setItem(REMEMBER_PREF_KEY, '1');
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    } else {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.setItem(REMEMBER_PREF_KEY, '0');
    }
  } catch {
    // ignore storage access errors in restricted modes
  }
}

export function clearStoredToken() {
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore
  }
}

const API = axios.create({
  baseURL: resolveApiBaseUrl(),
  headers: {
    'Content-Type': 'application/json',
  },
});

// Interceptor to attach JWT token from persistent or session storage
API.interceptors.request.use(
  (config) => {
    const token = getStoredToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

export default API;
