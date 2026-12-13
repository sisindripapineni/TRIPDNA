import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  hideNativeSplashScreen,
  registerAndroidBackButton,
  persistNativeAuthSession,
  restoreNativeAuthSession,
  clearNativeAuthSession,
  getNativeCurrentPosition,
  nativeGoogleSignIn,
  requestNativeAndroidPushToken,
  listenNativeForegroundPush,
  saveAndShareNativePdf,
  openExternalBookingUrl,
  resetNativeAndroidTestState,
} from '../services/nativeAndroid';
import { signInWithGoogle, requestPushPermissionAndPrepareToken } from '../services/firebase';

describe('Capacitor Android Native Integrations', () => {
  beforeEach(() => {
    resetNativeAndroidTestState();
    localStorage.clear();
  });

  it('AND-01: hides native splash screen when running in Capacitor runtime', async () => {
    const hide = vi.fn().mockResolvedValue(undefined);
    const ok = await hideNativeSplashScreen({ forceNative: true, splashModule: { SplashScreen: { hide } } });
    expect(ok).toBe(true);
    expect(hide).toHaveBeenCalledWith({ fadeOutDuration: 250 });
  });

  it('AND-02: wires hardware backButton listener with custom navigation and exit fallback', async () => {
    let capturedCb = null;
    const exitApp = vi.fn().mockResolvedValue(undefined);
    const remove = vi.fn();
    const unsub = await registerAndroidBackButton(
      { onBack: () => false },
      {
        forceNative: true,
        appModule: {
          App: {
            addListener: vi.fn().mockImplementation(async (_evt, cb) => {
              capturedCb = cb;
              return { remove };
            }),
            exitApp,
          },
        },
      }
    );

    await capturedCb({ canGoBack: false });
    expect(exitApp).toHaveBeenCalledTimes(1);
    unsub();
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('AND-03: persists, restores, and clears JWT sessions via Android Keystore SecureSession', async () => {
    let keystoreBlob = null;
    const secureSessionPlugin = {
      setSession: vi.fn(async ({ token, rememberMe }) => {
        keystoreBlob = token && rememberMe ? { token: `enc(${token})`, rememberMe: true, keystoreBacked: true } : null;
        return { stored: Boolean(keystoreBlob), keystoreBacked: true };
      }),
      getSession: vi.fn(async () => ({
        token: keystoreBlob ? keystoreBlob.token.replace(/^enc\((.*)\)$/, '$1') : null,
        rememberMe: keystoreBlob ? keystoreBlob.rememberMe : true,
        keystoreBacked: true,
      })),
      clearSession: vi.fn(async () => {
        keystoreBlob = null;
        return { cleared: true, keystoreBacked: true };
      }),
    };
    const preferencesModule = {
      Preferences: {
        get: vi.fn(async () => ({ value: null })),
        remove: vi.fn(async () => {}),
      },
    };

    await persistNativeAuthSession('jwt-android-123', true, {
      forceNative: true,
      secureSessionPlugin,
      preferencesModule,
    });
    const restored = await restoreNativeAuthSession({
      forceNative: true,
      secureSessionPlugin,
      preferencesModule,
    });
    expect(restored).toEqual({ token: 'jwt-android-123', rememberMe: true, keystoreBacked: true });

    await clearNativeAuthSession({ forceNative: true, secureSessionPlugin, preferencesModule });
    const cleared = await restoreNativeAuthSession({
      forceNative: true,
      secureSessionPlugin,
      preferencesModule,
    });
    expect(cleared).toBeNull();
  });

  it('AND-04: requests Capacitor Geolocation permission and returns device coordinates', async () => {
    const geolocationModule = {
      Geolocation: {
        checkPermissions: vi.fn().mockResolvedValue({ location: 'prompt' }),
        requestPermissions: vi.fn().mockResolvedValue({ location: 'granted' }),
        getCurrentPosition: vi.fn().mockResolvedValue({
          coords: { latitude: 10.0889, longitude: 77.0595 },
        }),
      },
    };

    const pos = await getNativeCurrentPosition({ timeout: 5000 }, { forceNative: true, geolocationModule });
    expect(pos).toEqual({ ok: true, lat: 10.0889, lon: 77.0595 });
    expect(geolocationModule.Geolocation.requestPermissions).toHaveBeenCalledTimes(1);
  });

  it('AND-05: initializes SocialLogin Google provider cleanly and handles missing webClientId', async () => {
    const unconfigured = await nativeGoogleSignIn({ webClientId: '' });
    expect(unconfigured.ok).toBe(false);
    expect(unconfigured.status).toBe('not_configured');

    const initialize = vi.fn().mockResolvedValue(undefined);
    const login = vi.fn().mockResolvedValue({
      result: {
        idToken: 'google-oidc-token-xyz',
        profile: { name: 'Asha Traveler', email: 'asha@example.com', imageUrl: 'https://example.com/p.jpg' },
      },
    });

    const okRes = await nativeGoogleSignIn({
      webClientId: '525347903513-testclient.apps.googleusercontent.com',
      socialLoginModule: { SocialLogin: { initialize, login } },
    });

    expect(initialize).toHaveBeenCalledWith({
      google: {
        webClientId: '525347903513-testclient.apps.googleusercontent.com',
        mode: 'online',
        skipAuthOnlyAuthorizationAfterSignIn: true,
      },
    });
    expect(okRes.ok).toBe(true);
    expect(okRes.googleIdToken).toBe('google-oidc-token-xyz');
  });

  it('AND-06: bridges native Android Google OIDC token through Firebase signInWithCredential for backend verification', async () => {
    const initialize = vi.fn().mockResolvedValue(undefined);
    const login = vi.fn().mockResolvedValue({
      result: { idToken: 'native-google-id-token', profile: { name: 'Dev', email: 'dev@tripdna.in' } },
    });
    class MockProvider {
      static credential(tok) {
        return { providerId: 'google.com', idToken: tok };
      }
    }
    const signInWithCredential = vi.fn().mockResolvedValue({
      user: {
        displayName: 'Dev',
        email: 'dev@tripdna.in',
        photoURL: '',
        getIdToken: vi.fn().mockResolvedValue('firebase-verified-id-token-for-flask'),
      },
    });

    const res = await signInWithGoogle({
      forceNativeAndroid: true,
      forceBrowser: true,
      config: { apiKey: 'k', authDomain: 'a', projectId: 'p', messagingSenderId: '525347903513', appId: 'app' },
      initializeApp: vi.fn(() => ({ name: 'mock' })),
      getApps: () => [],
      getAuth: () => ({ currentUser: null }),
      GoogleAuthProvider: MockProvider,
      signInWithCredential,
      webClientId: '525347903513-testclient.apps.googleusercontent.com',
      socialLoginModule: { SocialLogin: { initialize, login } },
    });

    expect(res.ok).toBe(true);
    expect(res.idToken).toBe('firebase-verified-id-token-for-flask');
    expect(signInWithCredential).toHaveBeenCalledTimes(1);
  });

  it('AND-07: registers native Android FCM push token via Capacitor PushNotifications and handles foreground events', async () => {
    const listeners = {};
    const pushModule = {
      PushNotifications: {
        checkPermissions: vi.fn().mockResolvedValue({ receive: 'prompt' }),
        requestPermissions: vi.fn().mockResolvedValue({ receive: 'granted' }),
        createChannel: vi.fn().mockResolvedValue(undefined),
        addListener: vi.fn(async (evt, cb) => {
          listeners[evt] = cb;
          return { remove: vi.fn() };
        }),
        register: vi.fn(async () => {
          listeners.registration?.({ value: 'android-fcm-token-abc' });
        }),
      },
    };

    const res = await requestPushPermissionAndPrepareToken({
      forceNativeAndroid: true,
      forceNative: true,
      pushModule,
    });

    expect(res.status).toBe('ready');
    expect(res.platform).toBe('android');
    expect(res.token).toBe('android-fcm-token-abc');
    expect(localStorage.getItem('tripdna_fcm_token')).toBe('android-fcm-token-abc');

    const fgCallback = vi.fn();
    await listenNativeForegroundPush(fgCallback, { forceNative: true, pushModule });
    listeners.pushNotificationReceived?.({ title: 'Flight Update', body: 'Gate B12 ready' });
    expect(fgCallback).toHaveBeenCalledWith({
      notification: { title: 'Flight Update', body: 'Gate B12 ready' },
      data: {},
    });
  });

  it('AND-08: writes itinerary PDF to Cache filesystem and triggers Android share sheet + external browser', async () => {
    const writeFile = vi.fn().mockResolvedValue({ uri: 'file:///cache/TripDNA_Munnar_Itinerary.pdf' });
    const share = vi.fn().mockResolvedValue({});
    const open = vi.fn().mockResolvedValue(undefined);

    const pdfRes = await saveAndShareNativePdf(
      {
        filename: 'TripDNA Munnar.pdf',
        base64Data: 'data:application/pdf;filename=generated.pdf;base64,JVBERi0xLjQ=',
        title: '3-Day Munnar Itinerary',
      },
      {
        forceNative: true,
        filesystemModule: { Filesystem: { writeFile }, Directory: { Cache: 'CACHE' } },
        shareModule: { Share: { share } },
      }
    );

    expect(pdfRes.ok).toBe(true);
    expect(writeFile).toHaveBeenCalledWith({
      path: 'TripDNA_Munnar.pdf',
      data: 'JVBERi0xLjQ=',
      directory: 'CACHE',
    });
    expect(share).toHaveBeenCalledWith(
      expect.objectContaining({ url: 'file:///cache/TripDNA_Munnar_Itinerary.pdf' })
    );

    const opened = await openExternalBookingUrl('https://www.irctc.co.in/nget/train-search', {
      forceNative: true,
      browserModule: { Browser: { open } },
    });
    expect(opened).toBe(true);
    expect(open).toHaveBeenCalledWith({ url: 'https://www.irctc.co.in/nget/train-search' });
  });
});
