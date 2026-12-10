import React, { useState, useRef, useEffect } from 'react';
import {
  Sparkles, Copy, Check, RotateCcw, AlertTriangle, Bot, User as UserIcon
} from 'lucide-react';
import MarkdownResponse from './MarkdownResponse';
import StructuredTravelCard, {
  isValidStructuredPlan,
  structuredPlanToMarkdown,
} from './StructuredTravelCard';
import DataStateBadge from './DataStateBadge';

export function AIThinkingIndicator({ compact = false, label = 'TripDNA AI is thinking...' }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex items-start gap-2.5 ${compact ? 'mr-4' : 'mr-6 sm:mr-12'}`}
    >
      <div className="w-7 h-7 rounded-full bg-[#142D27] text-[#F6F3EB] flex items-center justify-center shrink-0 mt-0.5 shadow-sm">
        <Sparkles className="w-3.5 h-3.5 animate-pulse text-[#E69F7D]" />
      </div>
      <div className="rounded-2xl rounded-tl-sm border border-[#CBB89E]/55 dark:border-[#CBB89E]/20 bg-[#FCFBF8] dark:bg-[#1D2421] px-4 py-3 shadow-sm">
        <div className="flex items-center gap-2.5">
          <span className="flex items-center gap-1" aria-hidden="true">
            <span className="w-1.5 h-1.5 rounded-full bg-[#C7754E] animate-bounce [animation-delay:-0.3s]" />
            <span className="w-1.5 h-1.5 rounded-full bg-[#C7754E] animate-bounce [animation-delay:-0.15s]" />
            <span className="w-1.5 h-1.5 rounded-full bg-[#C7754E] animate-bounce" />
          </span>
          <span className="text-xs font-medium text-[#48504B] dark:text-[#D9D2C5]">
            {label}
          </span>
        </div>
      </div>
    </div>
  );
}

export default function ChatMessageList({
  messages = [],
  busy = false,
  compact = false,
  travelBrief = null,
  onRetry,
  onUpdateStructuredPlan,
  emptyState = null,
  maxHeightClass = 'max-h-[34rem]',
}) {
  const [copiedIdx, setCopiedIdx] = useState(null);
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, busy]);

  const handleCopy = async (msg, idx) => {
    const copyText = isValidStructuredPlan(msg.structured)
      ? structuredPlanToMarkdown(msg.structured) || msg.text
      : msg.text;
    if (!copyText) return;
    try {
      await navigator.clipboard.writeText(copyText);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx((curr) => (curr === idx ? null : curr)), 2000);
    } catch {
      // Clipboard API fallback
      const area = document.createElement('textarea');
      area.value = copyText;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      try {
        document.execCommand('copy');
        setCopiedIdx(idx);
        setTimeout(() => setCopiedIdx((curr) => (curr === idx ? null : curr)), 2000);
      } finally {
        document.body.removeChild(area);
      }
    }
  };

  return (
    <div className={`overflow-y-auto pr-1 space-y-4 ${maxHeightClass}`}>
      {messages.length === 0 && !busy && emptyState}

      {messages.map((msg, idx) => {
        if (msg.role === 'user') {
          return (
            <div key={msg.id || idx} className="flex justify-end pl-8">
              <div className="max-w-[88%] rounded-2xl rounded-tr-sm bg-[#142D27] text-[#F6F3EB] px-4 py-3 shadow-sm space-y-1">
                <div className="flex items-center justify-end gap-1.5 text-[10px] uppercase tracking-wider text-[#E3D7C5]/80 font-semibold">
                  <span>You</span>
                  <UserIcon className="w-3 h-3" />
                </div>
                <p className={`${compact ? 'text-[13px]' : 'text-sm'} leading-relaxed whitespace-pre-wrap`}>
                  {msg.displayText || msg.text}
                </p>
              </div>
            </div>
          );
        }

        if (msg.role === 'error') {
          return (
            <div
              key={msg.id || idx}
              role="alert"
              className={`flex items-start gap-2.5 ${compact ? 'mr-2' : 'mr-6 sm:mr-12'}`}
            >
              <div className="w-7 h-7 rounded-full bg-[#C7754E]/15 text-[#C7754E] border border-[#C7754E]/40 flex items-center justify-center shrink-0 mt-0.5">
                <AlertTriangle className="w-3.5 h-3.5" />
              </div>
              <div className="flex-1 rounded-2xl rounded-tl-sm border border-[#C7754E]/50 bg-[#C7754E]/10 dark:bg-[#C7754E]/15 px-4 py-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9A4E2B] dark:text-[#E69F7D]">
                    Request Issue
                  </span>
                  <DataStateBadge state="unavailable" label="Error" />
                </div>
                <p className="text-xs sm:text-sm text-[#171A18] dark:text-[#F6F3EB] leading-relaxed">
                  {msg.text}
                </p>
                {onRetry && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onRetry(idx, msg.retryPrompt)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Retry Request
                  </button>
                )}
              </div>
            </div>
          );
        }

        const hasStructured = isValidStructuredPlan(msg.structured);

        return (
          <div
            key={msg.id || idx}
            className={`flex items-start gap-2.5 ${compact ? 'mr-1' : 'mr-2 sm:mr-6'}`}
          >
            <div className="w-7 h-7 rounded-full bg-[#142D27] text-[#F6F3EB] flex items-center justify-center shrink-0 mt-0.5 shadow-sm">
              <Bot className="w-3.5 h-3.5 text-[#CBB89E]" />
            </div>

            <div className="flex-1 min-w-0 rounded-2xl rounded-tl-sm border border-[#CBB89E]/55 dark:border-[#CBB89E]/20 bg-[#FCFBF8] dark:bg-[#1D2421] p-3.5 sm:p-4 shadow-sm space-y-3">
              {/* Header row with model attribution + Copy & Retry */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#CBB89E]/35 dark:border-[#CBB89E]/15">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#142D27] dark:text-[#E3D7C5]">
                    TripDNA Concierge
                  </span>
                  {msg.model && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#EFEAE0] dark:bg-[#142D27] text-[#48504B] dark:text-[#CBB89E] font-medium">
                      {msg.model}
                    </span>
                  )}
                  {!hasStructured && (
                    <DataStateBadge state="estimated" label="AI Guidance" />
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleCopy(msg, idx)}
                    aria-label="Copy AI response"
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#48504B] dark:text-[#CBB89E] hover:bg-[#EFEAE0] dark:hover:bg-[#142D27] transition-colors"
                  >
                    {copiedIdx === idx ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span className="text-emerald-700 dark:text-emerald-400">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>

                  {onRetry && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onRetry(idx)}
                      aria-label="Retry this response"
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#48504B] dark:text-[#CBB89E] hover:bg-[#EFEAE0] dark:hover:bg-[#142D27] transition-colors disabled:opacity-40"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Retry</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Body: Validated Structured Cards OR Safe Markdown Fallback */}
              {hasStructured ? (
                <StructuredTravelCard
                  plan={msg.structured}
                  liveContext={msg.liveContext}
                  compact={compact}
                  travelBrief={travelBrief}
                  onUpdatePlan={(updated) => onUpdateStructuredPlan?.(idx, updated)}
                />
              ) : (
                <MarkdownResponse content={msg.text} compact={compact} />
              )}
            </div>
          </div>
        );
      })}

      {busy && <AIThinkingIndicator compact={compact} />}
      <div ref={bottomRef} aria-hidden="true" />
    </div>
  );
}
