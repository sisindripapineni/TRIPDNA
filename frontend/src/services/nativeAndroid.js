import { Capacitor, registerPlugin } from '@capacitor/core';

const NATIVE_TOKEN_KEY = 'tripdna_native_token';
const NATIVE_REMEMBER_KEY = 'tripdna_native_remember';
const SecureSession = registerPlugin('SecureSession');

let googleInitDone = false;
let googleInitClientId = '';

export function isNativePlatform() {
  try {
    return typeof Capacitor?.isNativePlatform === 'function' && Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function getNativePlatform() {
  try {
    return typeof Capacitor?.getPlatform === 'function' ? Capacitor.getPlatform() : 'web';
  } catch {
    return 'web';
  }
}

export function isNativeAndroid() {
  return isNativePlatform() && getNativePlatform() === 'android';
}

export async function hideNativeSplashScreen(deps = {}) {
  if (!isNativePlatform() && !deps.forceNative) return false;
  try {
    const mod = deps.splashModule || (await import('@capacitor/splash-screen'));
    await mod.SplashScreen.hide({ fadeOutDuration: 250 });
    return true;
  } catch {
    return false;
  }
}

export async function registerAndroidBackButton({ onBack, onExitConfirm } = {}, deps = {}) {
  if (!isNativeAndroid() && !deps.forceNative) return () => {};
  try {
    const mod = deps.appModule || (await import('@capacitor/app'));
    const listener = await mod.App.addListener('backButton', async ({ canGoBack }) => {
      if (typeof onBack === 'function') {
        const handled = onBack(canGoBack);
        if (handled) return;
      }
      if (canGoBack && typeof window !== 'undefined' && window.history.length > 1) {
        window.history.back();
        return;
      }
      if (typeof onExitConfirm === 'function') {
        const shouldExit = await onExitConfirm();
        if (!shouldExit) return;
      }
      await mod.App.exitApp();
    });
    return () => {
      try {
        listener?.remove?.();
      } catch {
        // ignore cleanup errors
      }
    };
  } catch {
    return () => {};
  }
}

export async function persistNativeAuthSession(token, rememberMe = true, deps = {}) {
  if (!isNativePlatform() && !deps.forceNative) return false;
  const securePlugin = deps.secureSessionPlugin || SecureSession;
  try {
    // Scrub any legacy unencrypted Preferences token before persisting into Android Keystore
    const prefMod = deps.preferencesModule || (await import('@capacitor/preferences').catch(() => null));
    await prefMod?.Preferences?.remove?.({ key: NATIVE_TOKEN_KEY }).catch(() => {});
    await prefMod?.Preferences?.remove?.({ key: NATIVE_REMEMBER_KEY }).catch(() => {});
  } catch {
    // ignore cleanup failures
  }
  try {
    await securePlugin.setSession({
      token: token ? String(token) : '',
      rememberMe: Boolean(rememberMe),
    });
    return true;
  } catch {
    return false;
  }
}

export async function restoreNativeAuthSession(deps = {}) {
  if (!isNativePlatform() && !deps.forceNative) return null;
  const securePlugin = deps.secureSessionPlugin || SecureSession;
  try {
    const res = await securePlugin.getSession();
    if (res?.token) {
      return {
        token: res.token,
        rememberMe: res.rememberMe !== false,
        keystoreBacked: Boolean(res.keystoreBacked),
      };
    }
  } catch {
    // fallback check for legacy migration below
  }
  try {
    const prefMod = deps.preferencesModule || (await import('@capacitor/preferences'));
    const [{ value: legacyToken }, { value: legacyRemember }] = await Promise.all([
      prefMod.Preferences.get({ key: NATIVE_TOKEN_KEY }),
      prefMod.Preferences.get({ key: NATIVE_REMEMBER_KEY }),
    ]);
    if (!legacyToken) return null;
    const rem = legacyRemember !== '0';
    // Migrate legacy plaintext preference into Android Keystore-backed encrypted storage
    await persistNativeAuthSession(legacyToken, rem, deps);
    return { token: legacyToken, rememberMe: rem, keystoreBacked: true };
  } catch {
    return null;
  }
}

export async function clearNativeAuthSession(deps = {}) {
  if (!isNativePlatform() && !deps.forceNative) return false;
  const securePlugin = deps.secureSessionPlugin || SecureSession;
  try {
    await securePlugin.clearSession();
  } catch {
    // continue clearing legacy storage
  }
  try {
    const prefMod = deps.preferencesModule || (await import('@capacitor/preferences'));
    await Promise.all([
      prefMod.Preferences.remove({ key: NATIVE_TOKEN_KEY }),
      prefMod.Preferences.remove({ key: NATIVE_REMEMBER_KEY }),
    ]);
    return true;
  } catch {
    return false;
  }
}

export async function getNativeCurrentPosition(options = { timeout: 8000, maximumAge: 60000 }, deps = {}) {
  if (isNativePlatform() || deps.forceNative) {
    try {
      const mod = deps.geolocationModule || (await import('@capacitor/geolocation'));
      const current = await mod.Geolocation.checkPermissions();
      if (current?.location !== 'granted' && current?.coarseLocation !== 'granted') {
        const requested = await mod.Geolocation.requestPermissions({ permissions: ['location', 'coarseLocation'] });
        if (requested?.location !== 'granted' && requested?.coarseLocation !== 'granted') {
          return { ok: false, error: 'Location permission denied.' };
        }
      }
      const pos = await mod.Geolocation.getCurrentPosition({
        enableHighAccuracy: false,
        timeout: options.timeout || 8000,
        maximumAge: options.maximumAge || 60000,
      });
      return {
        ok: true,
        lat: pos.coords.latitude,
        lon: pos.coords.longitude,
      };
    } catch (err) {
      return {
        ok: false,
        error: err?.message || 'Unable to acquire device location.',
      };
    }
  }

  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve({ ok: false, error: 'Geolocation unavailable.' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ ok: true, lat: pos.coords.latitude, lon: pos.coords.longitude }),
      (err) => resolve({ ok: false, error: err?.message || 'Location access denied.' }),
      options
    );
  });
}

export async function nativeGoogleSignIn(deps = {}) {
  const webClientId = String(
    deps.webClientId ??
      ((typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID) || '')
  ).trim();

  if (!webClientId) {
    return {
      ok: false,
      status: 'not_configured',
      error:
        'Native Android Google Sign-In requires VITE_GOOGLE_WEB_CLIENT_ID (Firebase Web OAuth Client ID) configured at build time.',
    };
  }

  try {
    const mod = deps.socialLoginModule || (await import('@capgo/capacitor-social-login'));
    const SocialLogin = mod.SocialLogin;
    if (!googleInitDone || googleInitClientId !== webClientId || deps.forceReinit) {
      await SocialLogin.initialize({
        google: {
          webClientId,
          mode: 'online',
          skipAuthOnlyAuthorizationAfterSignIn: true,
        },
      });
      googleInitDone = true;
      googleInitClientId = webClientId;
    }

    const res = await SocialLogin.login({
      provider: 'google',
      options: { style: 'standard' },
    });

    const result = res?.result || {};
    const idToken = result?.idToken || '';
    if (!idToken) {
      return {
        ok: false,
        status: 'error',
        error: 'Google Sign-In did not return a verifiable ID token.',
      };
    }

    return {
      ok: true,
      googleIdToken: idToken,
      profile: {
        name: result?.profile?.name || '',
        email: result?.profile?.email || '',
        photoURL: result?.profile?.imageUrl || '',
      },
    };
  } catch (err) {
    const msg = String(err?.message || err || '');
    if (/cancel|dismiss|16|USER_CANCELED/i.test(msg)) {
      return { ok: false, status: 'cancelled', error: 'Google sign-in was cancelled.' };
    }
    return {
      ok: false,
      status: 'error',
      error: msg || 'Native Google Sign-In failed cleanly.',
    };
  }
}

export async function nativeGoogleSignOut(deps = {}) {
  if (!isNativePlatform() && !deps.forceNative) return;
  try {
    const mod = deps.socialLoginModule || (await import('@capgo/capacitor-social-login'));
    await mod.SocialLogin.logout({ provider: 'google' });
  } catch {
    // ignore cleanup failures
  }
}

export async function getNativeAndroidPushPermission(deps = {}) {
  if (!isNativeAndroid() && !deps.forceNative) return 'unsupported';
  try {
    const mod = deps.pushModule || (await import('@capacitor/push-notifications'));
    const perm = await mod.PushNotifications.checkPermissions();
    const state = perm?.receive;
    if (state === 'granted' || state === 'denied') return state;
    return 'default';
  } catch {
    return 'default';
  }
}

export async function unregisterNativeAndroidPush(deps = {}) {
  if (!isNativeAndroid() && !deps.forceNative) return false;
  try {
    const mod = deps.pushModule || (await import('@capacitor/push-notifications'));
    await mod.PushNotifications.unregister?.();
    return true;
  } catch {
    return false;
  }
}

export async function requestNativeAndroidPushToken(deps = {}) {
  if (!isNativeAndroid() && !deps.forceNative) {
    return { status: 'unsupported', permission: 'default', token: null };
  }
  try {
    const mod = deps.pushModule || (await import('@capacitor/push-notifications'));
    const PushNotifications = mod.PushNotifications;

    let perm = await PushNotifications.checkPermissions();
    if (perm?.receive !== 'granted') {
      perm = await PushNotifications.requestPermissions();
    }
    if (perm?.receive !== 'granted') {
      return {
        status: 'denied',
        permission: perm?.receive || 'denied',
        platform: 'android',
        token: null,
        message: 'Android notification permission was denied.',
      };
    }

    try {
      await PushNotifications.createChannel?.({
        id: 'tripdna_alerts',
        name: 'TripDNA Travel Alerts',
        description: 'Itinerary reminders and live trip updates',
        importance: 4,
        visibility: 1,
      });
    } catch {
      // channel creation is optional on older API levels
    }

    const timeoutMs = deps.timeoutMs || 10000;
    return await new Promise((resolve) => {
      let settled = false;
      const cleanupHandles = [];
      const finish = async (payload) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        for (const h of cleanupHandles) {
          try {
            await h?.remove?.();
          } catch {
            // ignore
          }
        }
        resolve(payload);
      };

      const timer = setTimeout(() => {
        finish({
          status: 'unconfigured',
          permission: 'granted',
          platform: 'android',
          token: null,
          message:
            'Timed out waiting for Firebase Cloud Messaging token. Verify android/app/google-services.json is configured for com.tripdna.app.',
        });
      }, timeoutMs);

      Promise.all([
        PushNotifications.addListener('registration', (tokenObj) => {
          const token = tokenObj?.value || '';
          finish({
            status: token ? 'ready' : 'error',
            permission: 'granted',
            platform: 'android',
            token: token || null,
            message: token
              ? 'Native Android push notifications enabled via Firebase Cloud Messaging.'
              : 'FCM registration returned an empty token.',
          });
        }),
        PushNotifications.addListener('registrationError', (err) => {
          finish({
            status: 'unconfigured',
            permission: 'granted',
            platform: 'android',
            token: null,
            message:
              err?.error ||
              'Android FCM registration failed (ensure google-services.json matches com.tripdna.app).',
          });
        }),
      ])
        .then((handles) => {
          cleanupHandles.push(...handles);
          return PushNotifications.register();
        })
        .catch((err) => {
          finish({
            status: 'error',
            permission: 'granted',
            platform: 'android',
            token: null,
            message: err?.message || 'Push registration failed cleanly.',
          });
        });
    });
  } catch (err) {
    return {
      status: 'error',
      permission: 'default',
      platform: 'android',
      token: null,
      message: err?.message || 'Native push plugin failed to initialize.',
    };
  }
}

export async function listenNativeForegroundPush(callback, deps = {}) {
  if (!isNativeAndroid() && !deps.forceNative) return () => {};
  try {
    const mod = deps.pushModule || (await import('@capacitor/push-notifications'));
    const handle = await mod.PushNotifications.addListener('pushNotificationReceived', (notification) => {
      callback?.({
        notification: {
          title: notification?.title || 'TripDNA Alert',
          body: notification?.body || '',
        },
        data: notification?.data || {},
      });
    });
    return () => {
      try {
        handle?.remove?.();
      } catch {
        // ignore
      }
    };
  } catch {
    return () => {};
  }
}

export async function saveAndShareNativePdf({ filename, base64Data, title }, deps = {}) {
  if (!isNativePlatform() && !deps.forceNative) return { ok: false, reason: 'web' };
  try {
    const fsMod = deps.filesystemModule || (await import('@capacitor/filesystem'));
    const shareMod = deps.shareModule || (await import('@capacitor/share'));
    const cleanBase64 = String(base64Data || '').replace(/^data:application\/pdf.*?base64,/i, '');
    const safeName = (filename || 'TripDNA_Itinerary.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');

    const written = await fsMod.Filesystem.writeFile({
      path: safeName,
      data: cleanBase64,
      directory: fsMod.Directory.Cache,
    });

    await shareMod.Share.share({
      title: title || safeName,
      text: 'Your TripDNA travel itinerary PDF is ready.',
      url: written.uri,
      dialogTitle: 'Save or Share TripDNA Itinerary PDF',
    });
    return { ok: true, uri: written.uri, filename: safeName };
  } catch (err) {
    return { ok: false, error: err?.message || 'Unable to export PDF on device.' };
  }
}

export async function openExternalBookingUrl(url, deps = {}) {
  const safeUrl = String(url || '').trim();
  if (!/^https?:\/\//i.test(safeUrl)) return false;
  if (isNativePlatform() || deps.forceNative) {
    try {
      const mod = deps.browserModule || (await import('@capacitor/browser'));
      await mod.Browser.open({ url: safeUrl });
      return true;
    } catch {
      // fall through cleanly
    }
  }
  if (typeof window !== 'undefined') {
    window.open(safeUrl, '_blank', 'noopener,noreferrer');
    return true;
  }
  return false;
}

export function resetNativeAndroidTestState() {
  googleInitDone = false;
  googleInitClientId = '';
}
