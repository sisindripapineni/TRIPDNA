import React, { useState, useEffect } from 'react';
import { Bell, BellOff, ShieldCheck, CheckCircle2, AlertCircle, X, Send } from 'lucide-react';
import API from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  getAnalyticsConsent,
  setAnalyticsConsent,
  subscribeAnalyticsConsent,
  getPushPermissionState,
  resolvePushPermissionState,
  getSavedPushToken,
  requestPushPermissionAndPrepareToken,
  unsubscribePushNotifications,
} from '../services/firebase';

export function AnalyticsConsentBanner() {
  const [consent, setConsent] = useState(() => getAnalyticsConsent());
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => subscribeAnalyticsConsent(setConsent), []);

  if (dismissed || consent !== 'unset') return null;

  return (
    <aside
      role="dialog"
      aria-label="Analytics consent"
      className="w-full border-t border-[#CBB89E]/45 bg-[#142D27] text-[#F6F3EB] px-4 sm:px-6 pr-20 sm:pr-24 py-3 shadow-lg print:hidden"
    >
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-xs">
          <ShieldCheck className="w-4 h-4 text-[#C7754E] shrink-0 mt-0.5" />
          <p className="text-[#E3D7C5]/95 leading-relaxed">
            <strong className="uppercase tracking-wider text-[11px] mr-1.5 text-[#F6F3EB]">Privacy-First Analytics:</strong>
            Allow anonymous page-view telemetry (Firebase Analytics) to improve travel discovery. No account or personal details are collected.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setAnalyticsConsent('granted')}
            className="rounded-xl bg-[#C7754E] hover:bg-[#B2623D] text-white px-4 py-1.5 text-xs font-semibold transition-colors"
          >
            Accept Analytics
          </button>
          <button
            type="button"
            onClick={() => setAnalyticsConsent('denied')}
            className="rounded-xl border border-[#CBB89E]/45 hover:border-[#F6F3EB] text-[#F6F3EB] px-4 py-1.5 text-xs font-semibold transition-colors"
          >
            Decline
          </button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Dismiss consent prompt"
            className="p-1 text-[#CBB89E] hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}

export function AnalyticsPreferenceToggle() {
  const [consent, setConsent] = useState(() => getAnalyticsConsent());

  useEffect(() => subscribeAnalyticsConsent(setConsent), []);

  const enabled = consent === 'granted';

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#CBB89E]/50 dark:border-[#CBB89E]/20 bg-[#EFEAE0]/60 dark:bg-[#142D27]/50 p-4 text-xs">
      <div className="space-y-0.5">
        <p className="font-semibold text-[#171A18] dark:text-[#F6F3EB] flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-[#C7754E]" /> Anonymous Travel Analytics (Firebase)
        </p>
        <p className="text-[#6C746F] dark:text-[#CBB89E]">
          Status: {consent === 'granted' ? 'Enabled (non-PII events)' : consent === 'denied' ? 'Declined' : 'Not chosen yet'}
        </p>
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setAnalyticsConsent(enabled ? 'denied' : 'granted')}
          className={`rounded-xl px-4 py-2 font-semibold transition-colors ${
            enabled
              ? 'border border-[#CBB89E]/70 hover:border-[#C7754E]'
              : 'bg-[#142D27] text-white hover:bg-[#C7754E]'
          }`}
        >
          {enabled ? 'Disable Analytics' : 'Enable Analytics'}
        </button>
      </div>
    </div>
  );
}

export function NotificationPermissionControl() {
  const auth = useAuth();
  const user = auth?.user || null;
  const [permState, setPermState] = useState(() => getPushPermissionState());
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [serverStatus, setServerStatus] = useState(null);
  const [hasLocalToken, setHasLocalToken] = useState(() => Boolean(getSavedPushToken()));

  useEffect(() => {
    resolvePushPermissionState().then(setPermState).catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) {
      setServerStatus(null);
      return;
    }
    API.get('/notifications/push/status')
      .then((res) => setServerStatus(res.data))
      .catch(() => setServerStatus(null));
  }, [user]);

  const handleEnablePush = async () => {
    setBusy(true);
    try {
      const res = await requestPushPermissionAndPrepareToken();
      setPermState(res.permission || getPushPermissionState());

      if (res.token) {
        setHasLocalToken(true);
        if (user) {
          try {
            const syncRes = await API.post('/notifications/push/register', {
              token: res.token,
              platform: res.platform || 'web',
            });
            setServerStatus({
              registered: true,
              active_count: Math.max(1, serverStatus?.active_count || 1),
              fcm_protocol: syncRes.data?.fcm_protocol || 'http_v1',
            });
            setResult({
              ...res,
              message: 'Push notifications enabled and synced with your TripDNA account (FCM HTTP v1).',
            });
            return;
          } catch {
            setResult({
              ...res,
              message: 'Browser push token created; sign in again if Supabase sync timed out.',
            });
            return;
          }
        }
      }
      setResult(res);
    } finally {
      setBusy(false);
    }
  };

  const handleUnsubscribe = async () => {
    setBusy(true);
    try {
      const res = await unsubscribePushNotifications({
        onServerUnsubscribe: user
          ? async (tok) => {
              await API.post('/notifications/push/unsubscribe', tok ? { token: tok } : {});
            }
          : null,
      });
      setHasLocalToken(false);
      setServerStatus((prev) => (prev ? { ...prev, registered: false, active_count: 0 } : prev));
      setResult(res);
    } finally {
      setBusy(false);
    }
  };

  const handleSendTest = async () => {
    if (!user || busy) return;
    setBusy(true);
    try {
      const res = await API.post('/notifications/push/test');
      const d = res.data || {};
      if (d.deactivated_count > 0 && d.submitted_count === 0) {
        setServerStatus((prev) => (prev ? { ...prev, registered: false, active_count: 0 } : prev));
      }
      setResult({
        status: d.status || 'submitted',
        message:
          d.delivery_note ||
          `Submitted to FCM HTTP v1 for ${d.submitted_count || 0} device(s). Confirmation depends on browser reception.`,
      });
    } catch (err) {
      const errData = err?.response?.data || {};
      if (errData.deactivated_count > 0 && !errData.submitted_count) {
        setServerStatus((prev) => (prev ? { ...prev, registered: false, active_count: 0 } : prev));
      }
      setResult({
        status: errData.status || 'error',
        message: errData.error || errData.delivery_note || 'Could not send test notification.',
      });
    } finally {
      setBusy(false);
    }
  };

  const badgeText =
    serverStatus?.registered
      ? 'Subscribed · Supabase (HTTP v1)'
      : permState === 'granted'
      ? 'Browser Permission Granted'
      : permState === 'denied'
      ? 'Blocked in Browser'
      : permState === 'unsupported'
      ? 'Unsupported Browser'
      : 'Not Enabled';

  return (
    <section className="editorial-panel rounded-3xl p-5 sm:p-6 space-y-3 border border-[#CBB89E]/50">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <span className="text-[11px] font-semibold uppercase tracking-widest text-[#C7754E] flex items-center gap-1.5">
            <Bell className="w-3.5 h-3.5" /> Web Push Notifications · FCM HTTP v1
          </span>
          <h2 className="font-editorial text-2xl font-semibold text-[#171A18] dark:text-[#F6F3EB]">
            Travel Alert &amp; Reminder Permissions
          </h2>
        </div>
        <span className="px-3 py-1 rounded-full text-xs font-semibold bg-[#EFEAE0] dark:bg-[#142D27] border border-[#CBB89E]/50">
          {badgeText}
        </span>
      </div>

      <p className="text-xs text-[#48504B] dark:text-[#D9D2C5] leading-relaxed">
        Enable browser push alerts via Firebase Cloud Messaging (HTTP v1) and securely register your device token in your TripDNA Supabase account.
      </p>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleEnablePush}
          disabled={busy || permState === 'unsupported' || permState === 'denied'}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] px-4 py-2.5 text-xs font-semibold transition-colors disabled:opacity-50"
        >
          <Bell className="w-3.5 h-3.5" />
          {busy
            ? 'Updating notifications…'
            : serverStatus?.registered || hasLocalToken
            ? 'Refresh Push Token'
            : 'Enable Browser Notifications'}
        </button>

        {(serverStatus?.registered || hasLocalToken || permState === 'granted') && (
          <button
            type="button"
            onClick={handleUnsubscribe}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBB89E]/70 hover:border-[#C7754E] px-4 py-2.5 text-xs font-semibold transition-colors disabled:opacity-50"
          >
            <BellOff className="w-3.5 h-3.5 text-[#C7754E]" />
            Unsubscribe Push Notifications
          </button>
        )}

        {user && serverStatus?.registered && (
          <button
            type="button"
            onClick={handleSendTest}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#C7754E] hover:bg-[#142D27] text-white px-4 py-2.5 text-xs font-semibold transition-colors disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            Send Test Notification
          </button>
        )}

        {result && (
          <span
            className={`text-xs flex items-center gap-1.5 ${
              ['ready', 'vapid_pending', 'unsubscribed', 'submitted', 'partial'].includes(result.status)
                ? 'text-emerald-700 dark:text-emerald-300'
                : 'text-[#C7754E]'
            }`}
          >
            {['ready', 'vapid_pending', 'unsubscribed', 'submitted', 'partial'].includes(result.status) ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{result.message}</span>
          </span>
        )}
      </div>
    </section>
  );
}
