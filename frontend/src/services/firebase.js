/**
 * Reusable Firebase Web SDK integration (Spark Free Plan):
 * - Analytics (strictly consent-gated, anonymous/non-PII events only)
 * - Performance Monitoring (fail-safe lazy browser trace wrapper)
 * - Cloud Messaging (permission controls, SW registration, optional VAPID key)
 * Never initializes Firestore or Firebase Auth. Never throws to interrupt UI flows.
 */
import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAnalytics,
  isSupported as isAnalyticsSupported,
  logEvent,
  setConsent,
} from 'firebase/analytics';
import { getPerformance, trace as perfTrace } from 'firebase/performance';
import {
  getMessaging,
  getToken,
  deleteToken,
  onMessage,
  isSupported as isMessagingSupported,
} from 'firebase/messaging';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  signInWithCredential,
  getRedirectResult,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  isNativeAndroid,
  nativeGoogleSignIn,
  nativeGoogleSignOut,
  getNativeAndroidPushPermission,
  unregisterNativeAndroidPush,
  requestNativeAndroidPushToken,
  listenNativeForegroundPush,
} from './nativeAndroid';

export const CONSENT_STORAGE_KEY = 'tripdna_analytics_consent';
export const FCM_TOKEN_STORAGE_KEY = 'tripdna_fcm_token';
const PII_KEYS = new Set([
  'email',
  'username',
  'password',
  'password_hash',
  'token',
  'jwt',
  'user_id',
  'name',
  'phone',
  'address',
  'api_key',
]);

let cachedApp = null;
let cachedAnalytics = null;
let cachedPerf = null;
let cachedMessaging = null;
let analyticsInitPromise = null;
const consentListeners = new Set();

export function getFirebaseConfig(envOverride = null) {
  const env = envOverride || (typeof import.meta !== 'undefined' && import.meta.env) || {};
  return {
    apiKey: env.VITE_FIREBASE_API_KEY || '',
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || '',
    projectId: env.VITE_FIREBASE_PROJECT_ID || '',
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || '',
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
    appId: env.VITE_FIREBASE_APP_ID || '',
    measurementId: env.VITE_FIREBASE_MEASUREMENT_ID || '',
  };
}

export function isFirebaseConfigured(configOverride = null) {
  const cfg = configOverride || getFirebaseConfig();
  return Boolean(cfg.apiKey && cfg.projectId && cfg.messagingSenderId && cfg.appId);
}

export function getAnalyticsConsent(storage = null) {
  try {
    const store = storage || (typeof window !== 'undefined' ? window.localStorage : null);
    const val = store?.getItem(CONSENT_STORAGE_KEY);
    if (val === 'granted' || val === 'denied') return val;
  } catch {
    // ignore storage errors in restricted browsing modes
  }
  return 'unset';
}

export function subscribeAnalyticsConsent(listener) {
  consentListeners.add(listener);
  return () => consentListeners.delete(listener);
}

function notifyConsentListeners(value) {
  consentListeners.forEach((fn) => {
    try {
      fn(value);
    } catch {
      // ignore subscriber failure
    }
  });
}

export function sanitizeEventParams(rawParams = {}) {
  const clean = {};
  if (!rawParams || typeof rawParams !== 'object') return clean;
  Object.entries(rawParams).forEach(([k, v]) => {
    const keyLower = String(k).toLowerCase();
    if (PII_KEYS.has(keyLower) || v === undefined || v === null) return;
    if (typeof v === 'string') {
      clean[k] = v.trim().slice(0, 100);
    } else if (typeof v === 'number' && Number.isFinite(v)) {
      clean[k] = v;
    } else if (typeof v === 'boolean') {
      clean[k] = v;
    }
  });
  return clean;
}

export function ensureFirebaseApp(deps = {}) {
  if (typeof window === 'undefined' && !deps.forceBrowser) return null;
  if (cachedApp && !deps.forceFresh) return cachedApp;
  const cfg = deps.config || getFirebaseConfig();
  if (!isFirebaseConfigured(cfg)) return null;
  try {
    const init = deps.initializeApp || initializeApp;
    const appsFn = deps.getApps || getApps;
    const getAppFn = deps.getApp || getApp;
    cachedApp = appsFn().length > 0 ? getAppFn() : init(cfg);
    return cachedApp;
  } catch {
    return null;
  }
}

export async function ensureAnalytics(deps = {}) {
  if (getAnalyticsConsent(deps.storage) !== 'granted') return null;
  if (cachedAnalytics && !deps.forceFresh) return cachedAnalytics;
  if (analyticsInitPromise && !deps.forceFresh) return analyticsInitPromise;

  analyticsInitPromise = (async () => {
    try {
      const app = ensureFirebaseApp(deps);
      if (!app) return null;
      const supportedFn = deps.isAnalyticsSupported || isAnalyticsSupported;
      const ok = await supportedFn();
      if (!ok) return null;
      const getAnalyticsFn = deps.getAnalytics || getAnalytics;
      const setConsentFn = deps.setConsent || setConsent;
      setConsentFn({
        analytics_storage: 'granted',
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied',
      });
      cachedAnalytics = getAnalyticsFn(app);
      return cachedAnalytics;
    } catch {
      return null;
    }
  })();

  return analyticsInitPromise;
}

export async function setAnalyticsConsent(choice, deps = {}) {
  const normalized = choice === 'granted' ? 'granted' : 'denied';
  try {
    const store = deps.storage || (typeof window !== 'undefined' ? window.localStorage : null);
    store?.setItem(CONSENT_STORAGE_KEY, normalized);
  } catch {
    // ignore storage failures
  }
  try {
    const setConsentFn = deps.setConsent || setConsent;
    setConsentFn({
      analytics_storage: normalized,
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    });
  } catch {
    // ignore if analytics module unsupported
  }
  if (normalized === 'granted') {
    await ensureAnalytics(deps);
  } else {
    cachedAnalytics = null;
    analyticsInitPromise = null;
  }
  notifyConsentListeners(normalized);
  return normalized;
}

export function initPerformanceMonitoring(deps = {}) {
  if (typeof window === 'undefined' && !deps.forceBrowser) return null;
  if (cachedPerf && !deps.forceFresh) return cachedPerf;
  try {
    const app = ensureFirebaseApp(deps);
    if (!app) return null;
    const getPerfFn = deps.getPerformance || getPerformance;
    cachedPerf = getPerfFn(app);
    return cachedPerf;
  } catch {
    return null;
  }
}

export function initFirebase(deps = {}) {
  const app = ensureFirebaseApp(deps);
  if (!app) return { app: null, performance: null };
  const performance = initPerformanceMonitoring(deps);
  if (getAnalyticsConsent(deps.storage) === 'granted') {
    void ensureAnalytics(deps);
  }
  return { app, performance };
}

export async function trackEvent(eventName, rawParams = {}, deps = {}) {
  if (getAnalyticsConsent(deps.storage) !== 'granted') return false;
  try {
    const analytics = await ensureAnalytics(deps);
    if (!analytics) return false;
    const logFn = deps.logEvent || logEvent;
    logFn(analytics, eventName, sanitizeEventParams(rawParams));
    return true;
  } catch {
    return false;
  }
}

export function trackPageView(pathname, deps = {}) {
  const cleanPath = String(pathname || '/').split('?')[0].split('#')[0] || '/';
  return trackEvent('page_view', { page_path: cleanPath }, deps);
}

export function trackDestinationSearch({ queryLength = 0, scope = 'india_first', resultCount = 0 } = {}, deps = {}) {
  return trackEvent('destination_search', { query_length: queryLength, scope, result_count: resultCount }, deps);
}

export function trackFlightSearch({ origin = '', destination = '', tripType = 'one_way', cabinClass = 'economy', provider = 'serpapi' } = {}, deps = {}) {
  return trackEvent(
    'flight_search',
    {
      origin_iata: String(origin).toUpperCase().slice(0, 3),
      destination_iata: String(destination).toUpperCase().slice(0, 3),
      trip_type: tripType,
      cabin_class: cabinClass,
      provider,
    },
    deps
  );
}

export function trackTrainSearch({ origin = '', destination = '', quota = 'GN', matchMode = 'city' } = {}, deps = {}) {
  return trackEvent(
    'train_search',
    {
      origin_code: String(origin).toUpperCase().slice(0, 6),
      destination_code: String(destination).toUpperCase().slice(0, 6),
      quota,
      match_mode: matchMode,
    },
    deps
  );
}

export function trackHotelSearch({ destination = '', nights = 1 } = {}, deps = {}) {
  return trackEvent('hotel_search', { destination_query: String(destination).slice(0, 60), nights: Number(nights) || 1 }, deps);
}

export function trackItineraryCreate({ destination = '', days = 1, mode = 'studio' } = {}, deps = {}) {
  return trackEvent('itinerary_create', { destination_name: String(destination).slice(0, 60), days: Number(days) || 1, mode }, deps);
}

export async function tracePerformance(traceName, asyncFn, deps = {}) {
  let activeTrace = null;
  try {
    const perf = initPerformanceMonitoring(deps);
    if (perf) {
      const traceFn = deps.perfTrace || perfTrace;
      activeTrace = traceFn(perf, traceName);
      activeTrace.start();
    }
  } catch {
    activeTrace = null;
  }
  try {
    return await asyncFn();
  } finally {
    try {
      activeTrace?.stop();
    } catch {
      // ignore trace stop failures
    }
  }
}

export function getServiceWorkerRegistrationConfig(baseUrlOverride = null, configOverride = null) {
  const baseRaw =
    baseUrlOverride ??
    ((typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL) || '/');
  let normalizedBase = String(baseRaw || '/');
  if (normalizedBase === './' || normalizedBase === '.') {
    normalizedBase = typeof window !== 'undefined' ? window.location.pathname.replace(/[^/]*$/, '') : '/';
  }
  if (!normalizedBase.endsWith('/')) normalizedBase += '/';

  const cfg = configOverride || getFirebaseConfig();
  const params = new URLSearchParams();
  if (isFirebaseConfigured(cfg)) {
    params.set('apiKey', cfg.apiKey);
    params.set('authDomain', cfg.authDomain);
    params.set('projectId', cfg.projectId);
    params.set('storageBucket', cfg.storageBucket);
    params.set('messagingSenderId', cfg.messagingSenderId);
    params.set('appId', cfg.appId);
    if (cfg.measurementId) params.set('measurementId', cfg.measurementId);
  }
  const qs = params.toString();
  const swPath = `${normalizedBase}firebase-messaging-sw.js${qs ? `?${qs}` : ''}`;
  return { swPath, scope: normalizedBase };
}

export function getPushPermissionState(winOverride = null) {
  if (!winOverride && isNativeAndroid()) {
    return 'default';
  }
  const w = winOverride || (typeof window !== 'undefined' ? window : null);
  const nav = w?.navigator || (typeof navigator !== 'undefined' ? navigator : null);
  const Notif = w?.Notification || (typeof Notification !== 'undefined' ? Notification : null);
  if (!w || !Notif || !nav || !('serviceWorker' in nav) || !('PushManager' in w)) {
    return 'unsupported';
  }
  return Notif.permission || 'default';
}

export async function resolvePushPermissionState(winOverride = null, deps = {}) {
  if (!winOverride && isNativeAndroid()) {
    return getNativeAndroidPushPermission(deps);
  }
  return getPushPermissionState(winOverride);
}

export async function requestPushPermissionAndPrepareToken(deps = {}) {
  if ((isNativeAndroid() || deps.forceNativeAndroid) && !deps.window && !deps.navigator) {
    const nativeRes = await requestNativeAndroidPushToken(deps);
    if (nativeRes?.token) {
      try {
        const store = deps.storage || (typeof window !== 'undefined' ? window.localStorage : null);
        store?.setItem(FCM_TOKEN_STORAGE_KEY, nativeRes.token);
      } catch {
        // ignore storage failures
      }
    }
    return nativeRes;
  }

  const win = deps.window || (typeof window !== 'undefined' ? window : null);
  const nav = deps.navigator || win?.navigator || (typeof navigator !== 'undefined' ? navigator : null);
  const Notif = deps.Notification || win?.Notification || (typeof Notification !== 'undefined' ? Notification : null);

  if (!win || !nav || !Notif || !('serviceWorker' in nav) || (!('PushManager' in win) && !deps.forcePushSupport)) {
    return {
      status: 'unsupported',
      permission: 'unsupported',
      token: null,
      message: 'Web push notifications are not supported in this browser.',
    };
  }

  let supported = true;
  try {
    const checkMsg = deps.isMessagingSupported || isMessagingSupported;
    supported = await checkMsg();
  } catch {
    supported = false;
  }
  if (!supported) {
    return {
      status: 'unsupported',
      permission: getPushPermissionState(win),
      token: null,
      message: 'Firebase Cloud Messaging is not supported in this browser environment.',
    };
  }

  let permission = Notif.permission || 'default';
  if (permission === 'default') {
    try {
      permission = await Notif.requestPermission();
    } catch {
      return {
        status: 'error',
        permission,
        token: null,
        message: 'Could not request browser notification permission.',
      };
    }
  }

  if (permission !== 'granted') {
    return {
      status: 'denied',
      permission,
      token: null,
      message: 'Notifications are blocked or dismissed in browser settings.',
    };
  }

  let registration = null;
  try {
    const { swPath, scope } = getServiceWorkerRegistrationConfig(deps.baseUrl, deps.config);
    registration = await nav.serviceWorker.register(swPath, { scope });
  } catch (err) {
    return {
      status: 'error',
      permission,
      swRegistered: false,
      token: null,
      message: err?.message || 'Service worker registration failed.',
    };
  }

  const vapidKey =
    deps.vapidKey ??
    ((typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_FIREBASE_VAPID_KEY) || '');

  if (!String(vapidKey).trim()) {
    return {
      status: 'vapid_pending',
      permission,
      swRegistered: true,
      token: null,
      message:
        'Browser permission granted and service worker registered. Add VITE_FIREBASE_VAPID_KEY when available to mint an FCM push token.',
    };
  }

  try {
    const app = ensureFirebaseApp(deps);
    if (!app) {
      return {
        status: 'unconfigured',
        permission,
        swRegistered: true,
        token: null,
        message: 'Firebase Web configuration is incomplete.',
      };
    }
    const getMsgFn = deps.getMessaging || getMessaging;
    const getTokFn = deps.getToken || getToken;
    cachedMessaging = cachedMessaging && !deps.forceFresh ? cachedMessaging : getMsgFn(app);
    const token = await getTokFn(cachedMessaging, {
      vapidKey: String(vapidKey).trim(),
      serviceWorkerRegistration: registration,
    });
    if (token) {
      try {
        const store = deps.storage || (typeof window !== 'undefined' ? window.localStorage : null);
        store?.setItem(FCM_TOKEN_STORAGE_KEY, token);
      } catch {
        // ignore storage failures
      }
    }
    return {
      status: token ? 'ready' : 'vapid_pending',
      permission,
      swRegistered: true,
      token: token || null,
      message: token
        ? 'Push notifications enabled via Firebase Cloud Messaging.'
        : 'Service worker registered; push token was not returned by browser.',
    };
  } catch {
    return {
      status: 'error',
      permission,
      swRegistered: true,
      token: null,
      message: 'Push token registration failed cleanly without interrupting app.',
    };
  }
}

export function getSavedPushToken(storage = null) {
  try {
    const store = storage || (typeof window !== 'undefined' ? window.localStorage : null);
    return store?.getItem(FCM_TOKEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export async function unsubscribePushNotifications(deps = {}) {
  const savedToken = getSavedPushToken(deps.storage);
  let deletedLocal = false;

  if (isNativeAndroid() && !deps.window) {
    deletedLocal = await unregisterNativeAndroidPush(deps);
  }

  try {
    const checkMsg = deps.isMessagingSupported || isMessagingSupported;
    if (await checkMsg()) {
      const app = ensureFirebaseApp(deps);
      if (app) {
        const getMsgFn = deps.getMessaging || getMessaging;
        const delTokFn = deps.deleteToken || deleteToken;
        cachedMessaging = cachedMessaging && !deps.forceFresh ? cachedMessaging : getMsgFn(app);
        deletedLocal = Boolean(await delTokFn(cachedMessaging));
      }
    }
  } catch {
    deletedLocal = false;
  }

  try {
    const store = deps.storage || (typeof window !== 'undefined' ? window.localStorage : null);
    store?.removeItem(FCM_TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage failures
  }

  if (typeof deps.onServerUnsubscribe === 'function') {
    try {
      await deps.onServerUnsubscribe(savedToken);
    } catch {
      // ignore backend unsubscribe failure cleanly so local opt-out still completes
    }
  }

  return {
    status: 'unsubscribed',
    previousToken: savedToken || null,
    deletedLocal,
    message: 'Unsubscribed from TripDNA web push notifications.',
  };
}

export async function listenForegroundMessages(callback, deps = {}) {
  if (isNativeAndroid() && !deps.isMessagingSupported) {
    return listenNativeForegroundPush(callback, deps);
  }
  try {
    const checkMsg = deps.isMessagingSupported || isMessagingSupported;
    if (!(await checkMsg())) return () => {};
    const app = ensureFirebaseApp(deps);
    if (!app) return () => {};
    const getMsgFn = deps.getMessaging || getMessaging;
    const onMsgFn = deps.onMessage || onMessage;
    cachedMessaging = cachedMessaging || getMsgFn(app);
    return onMsgFn(cachedMessaging, callback);
  } catch {
    return () => {};
  }
}

// ── Firebase Google Authentication (Spark Free Plan + Flask JWT Bridge) ───────

export async function signInWithGoogle(deps = {}) {
  const app = ensureFirebaseApp(deps);
  if (!app) {
    return {
      ok: false,
      status: 'not_configured',
      error: 'Google Sign-In is unavailable because Firebase configuration is incomplete.',
    };
  }
  try {
    const getAuthFn = deps.getAuth || getAuth;
    const ProviderCls = deps.GoogleAuthProvider || GoogleAuthProvider;
    const auth = getAuthFn(app);

    if ((isNativeAndroid() || deps.forceNativeAndroid) && !deps.signInWithPopup) {
      const nativeRes = await nativeGoogleSignIn(deps);
      if (!nativeRes?.ok) {
        return nativeRes;
      }
      const credFn = deps.signInWithCredential || signInWithCredential;
      const googleCred = ProviderCls.credential(nativeRes.googleIdToken);
      const userCred = await credFn(auth, googleCred);
      const idToken = await userCred.user.getIdToken();
      return {
        ok: true,
        idToken,
        profile: {
          name: userCred.user.displayName || nativeRes.profile?.name || '',
          email: userCred.user.email || nativeRes.profile?.email || '',
          photoURL: userCred.user.photoURL || nativeRes.profile?.photoURL || '',
        },
      };
    }

    const popupFn = deps.signInWithPopup || signInWithPopup;
    const redirectFn = deps.signInWithRedirect || signInWithRedirect;
    const provider = new ProviderCls();
    if (typeof provider.setCustomParameters === 'function') {
      provider.setCustomParameters({ prompt: 'select_account' });
    }
    try {
      const result = await popupFn(auth, provider);
      const idToken = await result.user.getIdToken();
      return {
        ok: true,
        idToken,
        profile: {
          name: result.user.displayName || '',
          email: result.user.email || '',
          photoURL: result.user.photoURL || '',
        },
      };
    } catch (popupErr) {
      const code = String(popupErr?.code || '');
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return { ok: false, status: 'cancelled', error: 'Google sign-in popup was closed.' };
      }
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        await redirectFn(auth, provider);
        return { ok: false, status: 'redirecting', error: 'Redirecting to Google sign-in...' };
      }
      return {
        ok: false,
        status: 'error',
        error: 'Unable to complete Google sign-in. Please verify authorized domains or try email sign-in.',
      };
    }
  } catch {
    return { ok: false, status: 'error', error: 'Google sign-in initialization failed cleanly.' };
  }
}

export async function checkGoogleRedirectResult(deps = {}) {
  const app = ensureFirebaseApp(deps);
  if (!app) return null;
  try {
    const getAuthFn = deps.getAuth || getAuth;
    const redirectResFn = deps.getRedirectResult || getRedirectResult;
    const auth = getAuthFn(app);
    const result = await redirectResFn(auth);
    if (!result?.user) return null;
    const idToken = await result.user.getIdToken();
    return {
      ok: true,
      idToken,
      profile: {
        name: result.user.displayName || '',
        email: result.user.email || '',
        photoURL: result.user.photoURL || '',
      },
    };
  } catch {
    return null;
  }
}

export async function signOutFirebaseAuth(deps = {}) {
  try {
    await nativeGoogleSignOut(deps);
    const app = ensureFirebaseApp(deps);
    if (!app) return;
    const getAuthFn = deps.getAuth || getAuth;
    const signOutFn = deps.firebaseSignOut || firebaseSignOut;
    await signOutFn(getAuthFn(app));
  } catch {
    // ignore cleanly so TripDNA logout always succeeds
  }
}
