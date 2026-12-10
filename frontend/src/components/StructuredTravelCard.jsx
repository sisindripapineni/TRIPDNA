import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Chart as ChartJS, ArcElement, Tooltip, Legend } from 'chart.js';
import { Doughnut } from 'react-chartjs-2';
import {
  MapPin, Calendar, Wallet, Sunrise, Sun, Sunset, Moon, Compass,
  BookmarkCheck, Bookmark, Map as MapIcon, Edit3, Check, Plus, Trash2,
  ExternalLink, CloudSun, Sparkles, Camera
} from 'lucide-react';
import API from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';
import DataStateBadge from './DataStateBadge';
import DestinationImage from './DestinationImage';
import MarkdownResponse from './MarkdownResponse';

ChartJS.register(ArcElement, Tooltip, Legend);

const CHART_COLORS = ['#142D27', '#C7754E', '#CBB89E', '#3D6B5F', '#8C5E49', '#6B8F83'];

const PERIOD_META = [
  { key: 'morning', Icon: Sunrise },
  { key: 'afternoon', Icon: Sun },
  { key: 'evening', Icon: Sunset },
  { key: 'night', Icon: Moon },
];

function getPeriodIcon(period = '') {
  const lower = String(period).toLowerCase();
  const match = PERIOD_META.find((p) => lower.includes(p.key));
  return match ? match.Icon : Compass;
}

function formatPlanCurrency(amount, currency = 'INR') {
  const num = Number(amount);
  if (!Number.isFinite(num)) return 'N/A';
  const code = String(currency || 'INR').toUpperCase();
  const locale = code === 'INR' ? 'en-IN' : 'en-US';
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: code,
      maximumFractionDigits: 0,
    }).format(num);
  } catch {
    return `${code} ${Math.round(num).toLocaleString()}`;
  }
}

/**
 * Frontend schema guard for structured travel responses.
 * Returns false if invalid so callers cleanly fall back to MarkdownResponse.
 */
export function isValidStructuredPlan(plan) {
  if (!plan || typeof plan !== 'object') return false;
  if (typeof plan.destination !== 'string' || !plan.destination.trim()) return false;
  const hasItinerary =
    Array.isArray(plan.itinerary) &&
    plan.itinerary.length > 0 &&
    plan.itinerary.every(
      (d) => d && Array.isArray(d.activities) && d.activities.length > 0
    );
  const hasBudget =
    plan.budget &&
    typeof plan.budget === 'object' &&
    (Number(plan.budget.total_estimated) > 0 ||
      (Array.isArray(plan.budget.categories) && plan.budget.categories.length > 0));
  return Boolean(hasItinerary || hasBudget);
}

/**
 * Convert structured plan to readable Markdown for clipboard copy or chat history.
 */
export function structuredPlanToMarkdown(plan) {
  if (!isValidStructuredPlan(plan)) return '';
  const lines = [`### ${plan.destination} — AI Travel Plan (Estimated)`];
  if (plan.summary_markdown) lines.push(plan.summary_markdown);
  if (Array.isArray(plan.highlights) && plan.highlights.length) {
    lines.push(`**Highlights:** ${plan.highlights.join(' · ')}`);
  }
  if (plan.budget) {
    const curr = plan.budget.currency || 'INR';
    lines.push(
      `\n**Estimated Budget:** ${formatPlanCurrency(plan.budget.total_estimated, curr)}`
    );
    (plan.budget.categories || []).forEach((c) => {
      lines.push(
        `- **${c.name}:** ${formatPlanCurrency(c.amount, curr)} (${c.percentage ?? 0}%)`
      );
    });
  }
  if (Array.isArray(plan.itinerary) && plan.itinerary.length) {
    lines.push('\n---');
    plan.itinerary.forEach((day) => {
      lines.push(`\n#### Day ${day.day}: ${day.title}`);
      (day.activities || []).forEach((a) => {
        const cost = a.estimated_cost
          ? ` *(est. ${formatPlanCurrency(a.estimated_cost, plan.budget?.currency || 'INR')})*`
          : '';
        const note = a.note ? ` — ${a.note}` : '';
        lines.push(`- **${a.period}:** ${a.title}${cost}${note}`);
      });
    });
  }
  if (plan.tips_markdown) {
    lines.push(`\n---\n**Practical Notes:**\n${plan.tips_markdown}`);
  }
  return lines.join('\n');
}

function toLegacySavedItinerary(itinerary = []) {
  return itinerary.map((day, idx) => {
    const slots = {};
    const timeline = (day.activities || []).map((act) => {
      const period = act.period || 'Activity';
      if (!slots[period]) slots[period] = act.title;
      return {
        period,
        time: 'Flexible',
        activity: act.note ? `${act.title} — ${act.note}` : act.title,
      };
    });
    return {
      day: day.day || idx + 1,
      title: day.title || `Day ${idx + 1}`,
      slots,
      timeline,
    };
  });
}

export default function StructuredTravelCard({
  plan,
  liveContext,
  compact = false,
  onUpdatePlan,
  travelBrief,
}) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { addToast, refreshNotifications } = useNotification();

  const [draftPlan, setDraftPlan] = useState(plan);
  const [activeDay, setActiveDay] = useState(0);
  const [showAllDays, setShowAllDays] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [fallbackPhoto, setFallbackPhoto] = useState(null);

  useEffect(() => {
    setDraftPlan(plan);
  }, [plan]);

  // If backend didn't attach Unsplash photo (e.g. from older turn), check /live/photo once safely
  useEffect(() => {
    let active = true;
    if (liveContext?.photo?.url || !draftPlan?.destination) return undefined;
    API.get('/live/photo', {
      params: { q: draftPlan.photo_query || `${draftPlan.destination} travel landscape` },
    })
      .then((res) => {
        if (active && res.data?.photo?.url) {
          setFallbackPhoto({
            ...res.data.photo,
            source: res.data.source || 'Unsplash',
            status: res.data.status || 'live',
          });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [draftPlan?.destination, draftPlan?.photo_query, liveContext?.photo?.url]);

  if (!isValidStructuredPlan(draftPlan)) return null;

  const livePhoto = liveContext?.photo?.url ? liveContext.photo : fallbackPhoto;
  const liveWeather = liveContext?.weather?.status === 'live' ? liveContext.weather : null;
  const days = Array.isArray(draftPlan.itinerary) ? draftPlan.itinerary : [];
  const budget = draftPlan.budget;
  const categories = Array.isArray(budget?.categories) ? budget.categories : [];

  const chartData =
    categories.length > 0
      ? {
          labels: categories.map((c) => c.name),
          datasets: [
            {
              data: categories.map((c) => Number(c.amount) || 0),
              backgroundColor: categories.map((_, idx) => CHART_COLORS[idx % CHART_COLORS.length]),
              borderColor: '#FCFBF8',
              borderWidth: 2,
            },
          ],
        }
      : null;

  const handleSaveTrip = async () => {
    if (!user) {
      addToast('Sign in to save this trip to My Trips.', 'info');
      navigate('/login');
      return;
    }
    if (saving) return;
    setSaving(true);
    try {
      const legacyItinerary = toLegacySavedItinerary(days);
      const numDays = Math.max(1, Math.min(14, legacyItinerary.length || Number(travelBrief?.days) || 3));
      const budgetUsd =
        budget?.currency === 'USD' ? Number(budget.total_estimated) || 0 : 0;

      await API.post('/trips', {
        destination_name: draftPlan.destination,
        title: `${numDays}-Day ${draftPlan.destination} AI Journey`,
        num_days: numDays,
        num_people: Number(travelBrief?.people) || 2,
        start_date: travelBrief?.start || undefined,
        end_date: travelBrief?.end || undefined,
        budget: budgetUsd,
        itinerary: legacyItinerary.length ? legacyItinerary : undefined,
      });
      setSaved(true);
      refreshNotifications?.();
      addToast(`Saved "${draftPlan.destination}" to My Trips.`, 'success');
    } catch {
      addToast('Could not save trip right now. Please try again.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleViewMap = () => {
    navigate('/map', { state: { query: draftPlan.destination } });
  };

  const handleOpenItineraryPage = () => {
    navigate('/itinerary', {
      state: {
        destination_name: draftPlan.destination.split(',')[0].trim(),
        num_days: days.length || 3,
        savedItinerary: toLegacySavedItinerary(days),
      },
    });
  };

  const updateActivity = (dayIdx, actIdx, field, value) => {
    const next = {
      ...draftPlan,
      itinerary: days.map((d, di) =>
        di !== dayIdx
          ? d
          : {
              ...d,
              activities: d.activities.map((a, ai) =>
                ai !== actIdx ? a : { ...a, [field]: value }
              ),
            }
      ),
    };
    setDraftPlan(next);
    onUpdatePlan?.(next);
  };

  const addActivity = (dayIdx) => {
    const next = {
      ...draftPlan,
      itinerary: days.map((d, di) =>
        di !== dayIdx
          ? d
          : {
              ...d,
              activities: [
                ...d.activities,
                { period: 'Flexible', title: 'New custom activity', note: '' },
              ],
            }
      ),
    };
    setDraftPlan(next);
    onUpdatePlan?.(next);
  };

  const removeActivity = (dayIdx, actIdx) => {
    const next = {
      ...draftPlan,
      itinerary: days.map((d, di) =>
        di !== dayIdx
          ? d
          : {
              ...d,
              activities: d.activities.filter((_, ai) => ai !== actIdx),
            }
      ),
    };
    setDraftPlan(next);
    onUpdatePlan?.(next);
  };

  const visibleDays = showAllDays
    ? days.map((d, i) => ({ d, i }))
    : days[activeDay]
    ? [{ d: days[activeDay], i: activeDay }]
    : [];

  return (
    <div className="space-y-4 w-full">
      {/* Destination Hero Photograph & Live Telemetry */}
      <div className="overflow-hidden rounded-2xl border border-[#CBB89E]/55 dark:border-[#CBB89E]/20 bg-[#FCFBF8] dark:bg-[#19201D]">
        <div className={`relative w-full overflow-hidden ${compact ? 'h-40' : 'h-56 sm:h-64'}`}>
          {livePhoto ? (
            <img
              src={livePhoto.url}
              alt={livePhoto.label || draftPlan.destination}
              className="w-full h-full object-cover"
              loading="lazy"
            />
          ) : (
            <DestinationImage
              name={draftPlan.destination.split(',')[0]}
              alt={draftPlan.destination}
              className="w-full h-full object-cover"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#10251F]/90 via-[#142D27]/35 to-black/25 pointer-events-none" />

          {/* Top Data-State Badges (Live vs AI Estimate) */}
          <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {livePhoto ? (
                <DataStateBadge state="live" label="Live · Unsplash Photo" />
              ) : (
                <DataStateBadge state="cached" label="Curated Photo" />
              )}
              <DataStateBadge state="estimated" label="AI-Estimated Plan" />
            </div>
            {liveWeather && (
              <div
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#142D27]/85 backdrop-blur-md text-[#F6F3EB] text-[11px] font-medium border border-[#CBB89E]/30"
                title={[
                  typeof liveWeather.feels_like_c === 'number'
                    ? `Feels like ${liveWeather.feels_like_c}°C`
                    : null,
                  typeof liveWeather.humidity === 'number'
                    ? `Humidity ${liveWeather.humidity}%`
                    : null,
                  liveWeather.fetched_at
                    ? `Updated ${new Date(liveWeather.fetched_at).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}`
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              >
                <CloudSun className="w-3.5 h-3.5 text-[#E69F7D]" />
                <span>
                  {liveWeather.temp_c}°C · {liveWeather.condition}
                  {typeof liveWeather.feels_like_c === 'number'
                    ? ` (Feels ${liveWeather.feels_like_c}°C)`
                    : ''}
                </span>
                <span className="text-[10px] uppercase tracking-wider text-emerald-300 font-semibold">
                  Live
                </span>
              </div>
            )}
          </div>

          <div className="absolute bottom-3 left-4 right-4 text-[#F6F3EB]">
            <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.18em] text-[#E3D7C5] font-semibold">
              <MapPin className="w-3.5 h-3.5 text-[#C7754E]" />
              <span>AI Travel Blueprint</span>
            </div>
            <h3 className={`font-editorial font-semibold leading-tight mt-0.5 ${compact ? 'text-2xl' : 'text-3xl'}`}>
              {draftPlan.destination}
            </h3>
          </div>
        </div>

        {/* Photo Credit + Summary */}
        <div className="p-4 sm:p-5 space-y-3">
          {livePhoto && (
            <p className="flex items-center gap-1.5 text-[11px] text-[#6C746F] dark:text-[#9E998E]">
              <Camera className="w-3 h-3 text-[#C7754E]" />
              <span>
                Photo by{' '}
                <a
                  href={livePhoto.profile || 'https://unsplash.com'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline hover:text-[#C7754E]"
                >
                  {livePhoto.credit || 'Unsplash Photographer'}
                </a>{' '}
                on{' '}
                <a
                  href="https://unsplash.com/?utm_source=tripdna&utm_medium=referral"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline hover:text-[#C7754E]"
                >
                  Unsplash
                </a>
              </span>
            </p>
          )}

          {draftPlan.summary_markdown && (
            <MarkdownResponse content={draftPlan.summary_markdown} compact={compact} />
          )}

          {Array.isArray(draftPlan.highlights) && draftPlan.highlights.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {draftPlan.highlights.map((item, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#EFEAE0] dark:bg-[#142D27] text-[#142D27] dark:text-[#E3D7C5] border border-[#CBB89E]/45 dark:border-[#CBB89E]/20"
                >
                  <Sparkles className="w-3 h-3 text-[#C7754E]" />
                  {item}
                </span>
              ))}
            </div>
          )}

          {/* Primary Action Bar: Save Trip, View Map, Edit Itinerary */}
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#CBB89E]/35 dark:border-[#CBB89E]/15">
            <button
              type="button"
              onClick={handleSaveTrip}
              disabled={saving || saved}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                saved
                  ? 'bg-emerald-700 text-white'
                  : 'bg-[#142D27] text-[#F6F3EB] hover:bg-[#C7754E]'
              } disabled:opacity-70`}
            >
              {saved ? <BookmarkCheck className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
              {saving ? 'Saving...' : saved ? 'Saved to My Trips' : 'Save Trip'}
            </button>

            <button
              type="button"
              onClick={handleViewMap}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBB89E]/70 dark:border-[#CBB89E]/25 bg-[#F6F3EB] dark:bg-[#142D27]/60 px-3.5 py-2 text-xs font-semibold text-[#142D27] dark:text-[#F6F3EB] hover:border-[#C7754E] hover:text-[#C7754E] transition-colors"
            >
              <MapIcon className="w-3.5 h-3.5" />
              View Map
            </button>

            {days.length > 0 && (
              <button
                type="button"
                onClick={() => setEditing((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                  editing
                    ? 'border-[#C7754E] bg-[#C7754E] text-white'
                    : 'border-[#CBB89E]/70 dark:border-[#CBB89E]/25 bg-[#F6F3EB] dark:bg-[#142D27]/60 text-[#142D27] dark:text-[#F6F3EB] hover:border-[#C7754E] hover:text-[#C7754E]'
                }`}
              >
                {editing ? <Check className="w-3.5 h-3.5" /> : <Edit3 className="w-3.5 h-3.5" />}
                {editing ? 'Done Editing' : 'Edit Itinerary'}
              </button>
            )}

            {days.length > 0 && !compact && (
              <button
                type="button"
                onClick={handleOpenItineraryPage}
                className="inline-flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-medium text-[#C7754E] hover:underline ml-auto"
              >
                Open in Itinerary Studio
                <ExternalLink className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Budget Card & Expense Chart */}
      {budget && (
        <div className="rounded-2xl border border-[#CBB89E]/55 dark:border-[#CBB89E]/20 bg-[#FCFBF8] dark:bg-[#19201D] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#C7754E]" />
                <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C7754E]">
                  Estimated Trip Budget
                </span>
              </div>
              <p className={`font-editorial font-semibold text-[#142D27] dark:text-[#F6F3EB] mt-1 ${compact ? 'text-2xl' : 'text-3xl'}`}>
                {formatPlanCurrency(budget.total_estimated, budget.currency)}
              </p>
            </div>
            <DataStateBadge state="estimated" label="AI Budget Estimate" />
          </div>

          {(budget.per_person || budget.per_day) && (
            <div className="grid grid-cols-2 gap-2.5">
              {budget.per_person && (
                <div className="rounded-xl bg-[#EFEAE0]/70 dark:bg-[#142D27]/50 px-3 py-2">
                  <p className="text-[10px] uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E]">
                    Per Person
                  </p>
                  <p className="text-sm font-semibold text-[#142D27] dark:text-[#F6F3EB]">
                    {formatPlanCurrency(budget.per_person, budget.currency)}
                  </p>
                </div>
              )}
              {budget.per_day && (
                <div className="rounded-xl bg-[#EFEAE0]/70 dark:bg-[#142D27]/50 px-3 py-2">
                  <p className="text-[10px] uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E]">
                    Per Day
                  </p>
                  <p className="text-sm font-semibold text-[#142D27] dark:text-[#F6F3EB]">
                    {formatPlanCurrency(budget.per_day, budget.currency)}
                  </p>
                </div>
              )}
            </div>
          )}

          {categories.length > 0 && (
            <div className={`grid gap-4 items-center ${compact ? 'grid-cols-1' : 'sm:grid-cols-[170px_1fr]'}`}>
              {chartData && (
                <div className={`mx-auto ${compact ? 'w-36 h-36' : 'w-40 h-40'}`}>
                  <Doughnut
                    data={chartData}
                    options={{
                      responsive: true,
                      maintainAspectRatio: true,
                      cutout: '64%',
                      plugins: {
                        legend: { display: false },
                        tooltip: {
                          callbacks: {
                            label: (ctx) =>
                              `${ctx.label}: ${formatPlanCurrency(ctx.raw, budget.currency)}`,
                          },
                        },
                      },
                    }}
                  />
                </div>
              )}

              <div className="space-y-2.5">
                {categories.map((cat, idx) => (
                  <div key={cat.name + idx} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-2 font-medium text-[#171A18] dark:text-[#ECE7DC]">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                        />
                        {cat.name}
                      </span>
                      <span className="font-semibold text-[#142D27] dark:text-[#F6F3EB]">
                        {formatPlanCurrency(cat.amount, budget.currency)}
                        {cat.percentage ? (
                          <span className="ml-1 text-[11px] font-normal text-[#6C746F] dark:text-[#CBB89E]">
                            ({cat.percentage}%)
                          </span>
                        ) : null}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#EFEAE0] dark:bg-[#142D27] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${Math.min(100, Math.max(4, Number(cat.percentage) || 0))}%`,
                          backgroundColor: CHART_COLORS[idx % CHART_COLORS.length],
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <p className="text-[11px] text-[#6C746F] dark:text-[#9E998E] border-t border-[#CBB89E]/30 pt-2">
            {budget.note || 'AI-generated estimate; verify seasonal fares, stays, and taxes.'}
          </p>
        </div>
      )}

      {/* Day-by-Day Visual Itinerary Cards */}
      {days.length > 0 && (
        <div className="rounded-2xl border border-[#CBB89E]/55 dark:border-[#CBB89E]/20 bg-[#FCFBF8] dark:bg-[#19201D] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#C7754E]" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C7754E]">
                Day-by-Day Itinerary ({days.length} {days.length === 1 ? 'Day' : 'Days'})
              </span>
            </div>
            <div className="flex items-center gap-2">
              <DataStateBadge state="estimated" label="AI Suggested Schedule" />
              {days.length > 1 && (
                <button
                  type="button"
                  onClick={() => setShowAllDays((v) => !v)}
                  className="text-[11px] font-semibold text-[#C7754E] hover:underline"
                >
                  {showAllDays ? 'Single day view' : 'View all days'}
                </button>
              )}
            </div>
          </div>

          {!showAllDays && (
            <div className="flex flex-wrap gap-1.5">
              {days.map((d, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveDay(idx)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                    activeDay === idx
                      ? 'bg-[#142D27] text-[#F6F3EB] border-[#142D27] dark:bg-[#C7754E] dark:border-[#C7754E]'
                      : 'border-[#CBB89E]/60 text-[#48504B] dark:text-[#D9D2C5] hover:border-[#C7754E]'
                  }`}
                >
                  Day {d.day || idx + 1}
                </button>
              ))}
            </div>
          )}

          <div className="space-y-4">
            {visibleDays.map(({ d, i: dayIdx }) => (
              <div key={dayIdx} className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-editorial text-xl font-semibold text-[#142D27] dark:text-[#F6F3EB]">
                    Day {d.day || dayIdx + 1}: {d.title}
                  </h4>
                  {editing && (
                    <button
                      type="button"
                      onClick={() => addActivity(dayIdx)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#C7754E] hover:underline"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add stop
                    </button>
                  )}
                </div>

                <div className="space-y-2.5 border-l-2 border-[#C7754E]/45 pl-4">
                  {(d.activities || []).map((act, actIdx) => {
                    const Icon = getPeriodIcon(act.period);
                    return (
                      <div
                        key={actIdx}
                        className="rounded-xl border border-[#CBB89E]/45 dark:border-[#CBB89E]/20 bg-[#F6F3EB]/65 dark:bg-[#142D27]/40 p-3 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#C7754E]">
                            <Icon className="w-3.5 h-3.5" />
                            {act.period}
                          </span>
                          <div className="flex items-center gap-2">
                            {act.estimated_cost ? (
                              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#EFEAE0] dark:bg-[#1D2421] text-[#142D27] dark:text-[#CBB89E]">
                                est. {formatPlanCurrency(act.estimated_cost, budget?.currency || 'INR')}
                              </span>
                            ) : null}
                            {editing && (
                              <button
                                type="button"
                                onClick={() => removeActivity(dayIdx, actIdx)}
                                aria-label="Remove activity"
                                className="text-rose-600 hover:text-rose-700 p-0.5"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {editing ? (
                          <div className="space-y-1.5">
                            <input
                              type="text"
                              value={act.title}
                              onChange={(e) => updateActivity(dayIdx, actIdx, 'title', e.target.value)}
                              className="w-full rounded-lg border border-[#CBB89E]/70 bg-white dark:bg-[#171A18] px-2.5 py-1.5 text-xs font-medium"
                              placeholder="Activity title"
                            />
                            <input
                              type="text"
                              value={act.note || ''}
                              onChange={(e) => updateActivity(dayIdx, actIdx, 'note', e.target.value)}
                              className="w-full rounded-lg border border-[#CBB89E]/60 bg-white dark:bg-[#171A18] px-2.5 py-1 text-xs"
                              placeholder="Notes or tips"
                            />
                          </div>
                        ) : (
                          <>
                            <p className="text-sm font-semibold text-[#142D27] dark:text-[#F6F3EB]">
                              {act.title}
                            </p>
                            {act.note && (
                              <p className="text-xs text-[#48504B] dark:text-[#D9D2C5] leading-relaxed">
                                {act.note}
                              </p>
                            )}
                            <a
                              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                                `${act.title} ${draftPlan.destination}`
                              )}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#C7754E] hover:underline pt-0.5"
                            >
                              Locate on Maps <ExternalLink className="w-3 h-3" />
                            </a>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <p className="text-[11px] text-[#6C746F] dark:text-[#9E998E]">
            AI-suggested schedule · Verify local transit times, opening hours, and reservations.
          </p>
        </div>
      )}

      {/* Practical Tips */}
      {draftPlan.tips_markdown && (
        <div className="rounded-2xl border border-[#CBB89E]/45 dark:border-[#CBB89E]/20 bg-[#EFEAE0]/50 dark:bg-[#142D27]/35 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C7754E] mb-1.5">
            Practical Travel Notes
          </p>
          <MarkdownResponse content={draftPlan.tips_markdown} compact={compact} />
        </div>
      )}
    </div>
  );
}
