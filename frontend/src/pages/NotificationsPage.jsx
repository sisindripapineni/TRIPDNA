import React from 'react';
import { Link } from 'react-router-dom';
import { useNotification } from '../context/NotificationContext';
import DataStateBadge, { DataStatePanel } from '../components/DataStateBadge';
import PageTransition from '../components/PageTransition';
import {
  NotificationPermissionControl,
  AnalyticsPreferenceToggle,
} from '../components/PrivacyAndNotificationBar';
import { Bell, CheckCheck, RefreshCw, ArrowUpRight } from 'lucide-react';

const NotificationsPage = () => {
  const {
    notifications,
    loadingNotifications,
    dataState,
    markAllRead,
    markOneRead,
    refreshNotifications,
  } = useNotification();

  return (
    <PageTransition className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#CBB89E]/45 dark:border-[#CBB89E]/15 pb-6">
        <div className="space-y-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C7754E]">
            Activity & Alerts
          </span>
          <h1 className="font-editorial text-4xl sm:text-5xl font-semibold text-[#171A18] dark:text-[#F6F3EB] flex items-center gap-3">
            <Bell className="w-7 h-7 text-[#C7754E]" /> Travel Briefings
          </h1>
          <p className="text-xs sm:text-sm text-[#48504B] dark:text-[#CBB89E]">
            Trip reminders and collection updates derived directly from your saved itineraries and wishlist.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <DataStateBadge state={dataState} />
          <button
            type="button"
            onClick={refreshNotifications}
            disabled={loadingNotifications}
            className="px-3.5 py-2 rounded-full bg-[#EFEAE0] dark:bg-[#142D27] text-xs font-semibold flex items-center gap-1.5 border border-[#CBB89E]/50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingNotifications ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={markAllRead}
            className="px-4 py-2 rounded-full bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] text-xs font-semibold flex items-center gap-1.5 transition-colors"
          >
            <CheckCheck className="w-3.5 h-3.5" /> Mark All Read
          </button>
        </div>
      </div>

      <NotificationPermissionControl />
      <AnalyticsPreferenceToggle />

      {notifications.length === 0 ? (
        <DataStatePanel
          state="cached"
          title="No travel briefings"
          message="Your notification feed is clear."
        />
      ) : (
        <div className="space-y-3">
          {notifications.map((n) => (
            <div
              key={n.id}
              onClick={() => markOneRead(n.id)}
              className={`editorial-card p-5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer ${
                n.isRead ? 'opacity-75' : 'border-[#C7754E]/60'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2.5 flex-wrap">
                  {!n.isRead && <span className="w-2 h-2 rounded-full bg-[#C7754E]" />}
                  <h3 className="font-editorial text-2xl font-semibold text-[#171A18] dark:text-[#F6F3EB]">
                    {n.title}
                  </h3>
                  <DataStateBadge state={n.sourceState || dataState} />
                </div>
                <p className="text-xs sm:text-sm text-[#48504B] dark:text-[#D9D2C5]">
                  {n.message}
                </p>
                <span className="text-[11px] text-[#6C746F] dark:text-[#CBB89E] block">
                  {n.timestamp}
                </span>
              </div>

              {n.link && (
                <Link
                  to={n.link}
                  onClick={(e) => e.stopPropagation()}
                  className="px-4 py-2 rounded-full bg-[#EFEAE0] dark:bg-[#142D27] hover:bg-[#142D27] hover:text-[#F6F3EB] text-xs font-semibold flex items-center gap-1 shrink-0 transition-colors"
                >
                  Open <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>
          ))}
        </div>
      )}
    </PageTransition>
  );
};

export default NotificationsPage;
