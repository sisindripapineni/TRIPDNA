import React, { useState, useEffect, Suspense, lazy } from 'react';
import { Link } from 'react-router-dom';
import {
  MessageSquare, X, Sparkles, Send, Maximize2, Minimize2, Trash2, ArrowUpRight
} from 'lucide-react';
import API from '../services/api';
import { useAuth } from '../context/AuthContext';
import { isValidStructuredPlan, structuredPlanToMarkdown } from '../utils/structuredPlanUtils';

const ChatMessageList = lazy(() => import('./ChatMessageList'));
const DestinationAutocomplete = lazy(() => import('./DestinationAutocomplete'));
const LiveWeatherCard = lazy(() => import('./LiveWeatherCard'));

const STARTER_PROMPTS = [
  'Plan a 3-day Munnar trip from Chennai for 2 with ₹25,000 budget',
  '3-day Jaipur heritage & food itinerary with budget breakdown in INR',
  'Compare Goa vs Coorg for a 4-day nature getaway',
];

function sanitizeHistory(messages) {
  return messages
    .filter((m) => (m.role === 'user' || m.role === 'model') && typeof m.text === 'string' && m.text.trim())
    .slice(-16)
    .map((m) => ({ role: m.role, text: m.text }));
}

export default function ChatbotWidget() {
  const { user } = useAuth();
  const storageKey = user?.id ? `tripdna_widget_chat_${user.id}` : null;

  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [input, setInput] = useState('');
  const [pinnedDest, setPinnedDest] = useState('');
  const [pinnedCoords, setPinnedCoords] = useState(null);
  const [pinnedWeather, setPinnedWeather] = useState(null);
  const [weatherBusy, setWeatherBusy] = useState(false);
  const [chat, setChat] = useState([]);
  const [busy, setBusy] = useState(false);

  const loadPinnedWeather = async (destName, coordsObj) => {
    const clean = (destName || '').trim();
    if (!clean && !coordsObj) {
      setPinnedWeather(null);
      return;
    }
    setWeatherBusy(true);
    try {
      const params =
        coordsObj?.latitude != null && coordsObj?.longitude != null
          ? { city: clean, lat: coordsObj.latitude, lon: coordsObj.longitude }
          : { city: clean };
      const res = await API.get('/weather', { params });
      setPinnedWeather(res.data);
    } catch (e) {
      setPinnedWeather(
        e?.response?.data || {
          status: 'unavailable',
          error_type: 'network_error',
          error: 'Weather lookup failed.',
        }
      );
    } finally {
      setWeatherBusy(false);
    }
  };

  // Hydrate multi-turn conversation for the signed-in user
  useEffect(() => {
    if (!storageKey) {
      setChat([]);
      return;
    }
    try {
      const saved = sessionStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setChat(parsed);
      }
    } catch {
      // ignore storage failures
    }
  }, [storageKey]);

  useEffect(() => {
    if (!storageKey) return;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(chat.slice(-24)));
    } catch {
      // ignore storage failures
    }
  }, [chat, storageKey]);

  async function requestReply(promptText, baseMessages) {
    setBusy(true);
    try {
      const r = await API.post('/chatbot/ask', {
        message: promptText,
        ...(pinnedDest.trim() ? { destination: pinnedDest.trim() } : {}),
        history: sanitizeHistory(baseMessages),
      });
      const replyMsg = {
        id: `m-${Date.now()}`,
        role: 'model',
        text: r.data.reply,
        structured: r.data.structured || null,
        liveContext: r.data.live_context || null,
        model: r.data.model || 'Gemini',
      };
      setChat([...baseMessages, replyMsg]);
    } catch (err) {
      const errorMessage =
        err?.response?.data?.error || 'AI service is temporarily unavailable. Please try again.';
      setChat([
        ...baseMessages,
        {
          id: `e-${Date.now()}`,
          role: 'error',
          text: errorMessage,
          retryPrompt: promptText,
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  async function send(e, presetPrompt) {
    if (e) e.preventDefault();
    const message = (presetPrompt ?? input).trim();
    if (!message || busy) return;

    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: message,
      displayText: message,
    };
    const nextChat = [...chat, userMsg];
    setChat(nextChat);
    if (!presetPrompt) setInput('');
    await requestReply(message, nextChat);
  }

  async function handleRetry(targetIdx, explicitPrompt) {
    if (busy) return;
    // Find the user message preceding targetIdx
    let promptText = explicitPrompt;
    let sliceEnd = targetIdx;
    if (!promptText) {
      for (let i = targetIdx - 1; i >= 0; i--) {
        if (chat[i]?.role === 'user') {
          promptText = chat[i].text;
          break;
        }
      }
    }
    if (!promptText) return;
    const baseMessages = chat.slice(0, sliceEnd);
    setChat(baseMessages);
    await requestReply(promptText, baseMessages);
  }

  function handleUpdateStructuredPlan(idx, updatedPlan) {
    setChat((prev) =>
      prev.map((m, i) =>
        i === idx
          ? {
              ...m,
              structured: updatedPlan,
              text: isValidStructuredPlan(updatedPlan)
                ? structuredPlanToMarkdown(updatedPlan)
                : m.text,
            }
          : m
      )
    );
  }

  const panelWidth = expanded
    ? 'w-[min(640px,calc(100vw-32px))]'
    : 'w-[min(430px,calc(100vw-32px))]';

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end">
      {open && (
        <div
          className={`editorial-panel rounded-3xl mb-3 ${panelWidth} overflow-hidden shadow-2xl border border-[#CBB89E]/60 dark:border-[#CBB89E]/25 flex flex-col transition-all duration-200`}
        >
          {/* Editorial Forest-Green Header */}
          <div className="bg-[#142D27] text-[#F6F3EB] px-4 py-3.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#1D3E36] border border-[#CBB89E]/30 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4 text-[#E69F7D]" />
              </div>
              <div className="min-w-0">
                <strong className="font-editorial text-lg font-semibold block leading-tight truncate">
                  TripDNA Concierge
                </strong>
                <span className="text-[11px] text-[#E3D7C5]/80 block truncate">
                  Multi-turn AI planner · Estimates clearly marked
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {user && chat.length > 0 && (
                <button
                  type="button"
                  onClick={() => setChat([])}
                  title="Clear conversation"
                  aria-label="Clear conversation"
                  className="p-1.5 rounded-lg text-[#E3D7C5]/80 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                title={expanded ? 'Compact view' : 'Expand chat'}
                aria-label={expanded ? 'Compact view' : 'Expand chat'}
                className="hidden sm:inline-flex p-1.5 rounded-lg text-[#E3D7C5]/80 hover:text-white hover:bg-white/10 transition-colors"
              >
                {expanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close"
                className="p-1.5 rounded-lg text-[#E3D7C5]/80 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Studio Shortcut Bar */}
          <div className="px-4 py-2 bg-[#EFEAE0]/70 dark:bg-[#142D27]/60 border-b border-[#CBB89E]/40 dark:border-[#CBB89E]/15 flex items-center justify-between gap-2 text-xs">
            <span className="text-[#48504B] dark:text-[#CBB89E] truncate">
              Need route maps, flights & full brief?
            </span>
            <Link
              to="/studio"
              onClick={() => setOpen(false)}
              className="inline-flex items-center gap-1 font-semibold text-[#C7754E] hover:underline shrink-0"
            >
              Open Journey Studio
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* Body */}
          <div className="p-4 space-y-3 bg-[#F6F3EB]/70 dark:bg-[#171A18]/90">
            {!user ? (
              <div className="rounded-2xl border border-[#CBB89E]/50 dark:border-[#CBB89E]/20 bg-[#FCFBF8] dark:bg-[#1D2421] p-5 text-center space-y-3">
                <Sparkles className="w-6 h-6 text-[#C7754E] mx-auto" />
                <p className="font-editorial text-xl font-semibold text-[#142D27] dark:text-[#F6F3EB]">
                  Sign in to chat with TripDNA AI
                </p>
                <p className="text-xs text-[#48504B] dark:text-[#CBB89E] leading-relaxed">
                  Get structured day-by-day itineraries, budget breakdowns, and live destination photographs.
                </p>
                <Link
                  to="/login"
                  onClick={() => setOpen(false)}
                  className="inline-flex items-center justify-center rounded-xl bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] px-4 py-2 text-xs font-semibold transition-colors"
                >
                  Sign in to continue
                </Link>
              </div>
            ) : (
              <>
              <Suspense
                fallback={
                  <div className="space-y-3 py-2">
                    <div className="h-24 rounded-2xl bg-[#EFEAE0] dark:bg-[#1D2421] animate-pulse" />
                  </div>
                }
              >
                <ChatMessageList
                  messages={chat}
                  busy={busy}
                  compact={true}
                  maxHeightClass={expanded ? 'max-h-[60vh]' : 'max-h-[24rem]'}
                  onRetry={handleRetry}
                  onUpdateStructuredPlan={handleUpdateStructuredPlan}
                  emptyState={
                    <div className="rounded-2xl border border-[#CBB89E]/50 dark:border-[#CBB89E]/20 bg-[#FCFBF8] dark:bg-[#1D2421] p-4 space-y-3">
                      <p className="text-xs sm:text-sm text-[#171A18] dark:text-[#ECE7DC] leading-relaxed">
                        Share your destination, travel dates, group size, or budget—and I will craft an itinerary with expense charts and photos.
                      </p>
                      <div className="space-y-1.5">
                        <p className="text-[10px] font-semibold uppercase tracking-widest text-[#C7754E]">
                          Try asking
                        </p>
                        <div className="flex flex-col gap-1.5">
                          {STARTER_PROMPTS.map((p) => (
                            <button
                              key={p}
                              type="button"
                              onClick={() => send(null, p)}
                              className="text-left text-xs rounded-xl border border-[#CBB89E]/55 dark:border-[#CBB89E]/20 bg-[#F6F3EB]/70 dark:bg-[#142D27]/50 hover:border-[#C7754E] px-3 py-2 text-[#142D27] dark:text-[#E3D7C5] transition-colors"
                            >
                              {p}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  }
                />

                <div className="pb-1 space-y-2">
                  <DestinationAutocomplete
                    value={pinnedDest}
                    onChange={(raw) => {
                      setPinnedDest(raw);
                      setPinnedCoords(null);
                      if (!raw.trim()) setPinnedWeather(null);
                    }}
                    onSelect={(item) => {
                      setPinnedDest(item.name);
                      const c =
                        item?.latitude != null && item?.longitude != null
                          ? { latitude: item.latitude, longitude: item.longitude }
                          : null;
                      setPinnedCoords(c);
                      loadPinnedWeather(item.name, c);
                    }}
                    placeholder="Optional destination focus (e.g. Munnar, Hampi, Sikkim)..."
                    showCategoryChips={false}
                    allowNearMe={false}
                    inputClassName="w-full pl-9 pr-8 py-2 rounded-xl border border-[#CBB89E]/60 dark:border-[#CBB89E]/25 bg-white dark:bg-[#1D2421] text-xs text-[#171A18] dark:text-[#F6F3EB] focus:outline-none focus:border-[#C7754E]"
                  />
                  {(pinnedWeather || weatherBusy) && (
                    <LiveWeatherCard
                      compact
                      weather={pinnedWeather}
                      cityLabel={pinnedDest}
                      loading={weatherBusy}
                      onRetry={() => loadPinnedWeather(pinnedDest, pinnedCoords)}
                    />
                  )}
                </div>
              </Suspense>

                <form className="flex items-center gap-2 pt-1" onSubmit={send}>
                  <input
                    className="min-w-0 flex-1 rounded-xl border border-[#CBB89E]/70 dark:border-[#CBB89E]/25 bg-white dark:bg-[#1D2421] px-3.5 py-2.5 text-sm text-[#171A18] dark:text-[#F6F3EB] placeholder:text-[#6C746F] focus:outline-none focus:border-[#C7754E]"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Ask about destinations, budgets, or edits..."
                    disabled={busy}
                  />
                  <button
                    type="submit"
                    disabled={busy || !input.trim()}
                    aria-label="Send"
                    className="inline-flex items-center justify-center rounded-xl bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] p-2.5 transition-colors disabled:opacity-45"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}

      <button
        type="button"
        className="bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] rounded-full p-4 shadow-xl transition-colors border border-[#CBB89E]/30 flex items-center gap-2"
        aria-label="Travel assistant"
        onClick={() => setOpen((v) => !v)}
      >
        <MessageSquare className="w-5 h-5" />
      </button>
    </div>
  );
}
