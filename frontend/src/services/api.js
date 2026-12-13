import axios from 'axios';
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { isNativePlatform, persistNativeAuthSession, clearNativeAuthSession } from './nativeAndroid';

const PRODUCTION_API_URL = 'https://tripdna-backend-vift.onrender.com/api';
export const TOKEN_STORAGE_KEY = 'tripdna_token';
export const REMEMBER_PREF_KEY = 'tripdna_remember_me';
let nativeInMemoryToken = null;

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
  if (nativeInMemoryToken) return nativeInMemoryToken;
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

export function setStoredToken(token, rememberMe = true, { skipNativePersist = false } = {}) {
  try {
    if (!token) {
      clearStoredToken();
      return;
    }
    if (isNativePlatform()) {
      // Keep active JWT in runtime memory on Android; persisted copy lives solely in Android Keystore
      nativeInMemoryToken = token;
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.setItem(REMEMBER_PREF_KEY, rememberMe ? '1' : '0');
      if (!skipNativePersist) {
        persistNativeAuthSession(token, rememberMe);
      }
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
  nativeInMemoryToken = null;
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    clearNativeAuthSession();
  } catch {
    // ignore
  }
}

async function capacitorNativeAdapter(config) {
  const base = String(config.baseURL || '').replace(/\/+$/, '');
  const path = String(config.url || '');
  const fullUrl = /^https?:\/\//i.test(path) ? path : `${base}${path.startsWith('/') ? '' : '/'}${path}`;
  const params = config.params
    ? Object.fromEntries(
        Object.entries(config.params)
          .filter(([, v]) => v !== undefined && v !== null)
          .map(([k, v]) => [k, String(v)])
      )
    : undefined;

  let data = config.data;
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data);
    } catch {
      // keep raw string body
    }
  }

  const rawHeaders =
    typeof config.headers?.toJSON === 'function'
      ? config.headers.toJSON()
      : { ...(config.headers || {}) };
  const headers = Object.fromEntries(
    Object.entries(rawHeaders).filter(([, v]) => v !== undefined && v !== null && typeof v !== 'object')
  );

  const response = await CapacitorHttp.request({
    url: fullUrl,
    method: String(config.method || 'get').toUpperCase(),
    headers,
    params,
    data,
    connectTimeout: config.timeout || 30000,
    readTimeout: config.timeout || 30000,
  });

  const axiosRes = {
    data: response.data,
    status: response.status,
    statusText: String(response.status),
    headers: response.headers || {},
    config,
  };

  if (response.status >= 400) {
    const err = new Error(`Request failed with status code ${response.status}`);
    err.config = config;
    err.response = axiosRes;
    err.isAxiosError = true;
    throw err;
  }
  return axiosRes;
}

const useNativeHttp =
  typeof Capacitor?.isNativePlatform === 'function' && Capacitor.isNativePlatform();

const API = axios.create({
  baseURL: resolveApiBaseUrl(),
  ...(useNativeHttp ? { adapter: capacitorNativeAdapter } : {}),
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
