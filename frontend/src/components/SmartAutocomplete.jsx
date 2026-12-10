import React, { useState, useEffect, useRef, useCallback } from 'react';
import { X, RotateCcw, AlertTriangle } from 'lucide-react';

/**
 * Reusable, race-condition-safe autocomplete combobox.
 * Separates selected item display label from active user search text so
 * selecting or focusing a formatted label never triggers a bogus search.
 */
export default function SmartAutocomplete({
  id,
  label,
  selectedLabel = '',
  freeTextValue,
  onFreeTextChange,
  onSelect,
  onClear,
  fetchResults,
  getItems = (data) => data?.items || [],
  getOptionKey = (item, idx) => item?.id || item?.code || item?.iata || idx,
  renderOption,
  renderHeader,
  renderFooter,
  placeholder = 'Search...',
  ariaLabel,
  emptyMessage = 'No matching results found.',
  loadingMessage = 'Searching...',
  icon: Icon,
  className = '',
  inputClassName = '',
  debounceMs = 200,
  deps = [],
}) {
  const isControlledFreeText = freeTextValue !== undefined;

  const [open, setOpen] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [hasSearched, setHasSearched] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);

  const wrapRef = useRef(null);
  const inputRef = useRef(null);
  const requestSeqRef = useRef(0);
  const abortRef = useRef(null);

  // Sync external selectedLabel changes (e.g. swap or route state) without firing searches
  useEffect(() => {
    if (!isControlledFreeText) {
      setIsTyping(false);
      setSearchInput('');
      setError('');
    }
  }, [selectedLabel, isControlledFreeText]);

  useEffect(() => {
    const onOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
        setIsTyping(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const runSearch = useCallback(
    async (rawQuery) => {
      const seq = ++requestSeqRef.current;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(true);
      setError('');
      setHasSearched(false);

      try {
        const resData = await fetchResults(rawQuery, { signal: controller.signal });
        if (seq !== requestSeqRef.current) return;
        setData(resData);
        setHasSearched(true);
        setActiveIdx(-1);
      } catch (err) {
        if (
          err?.name === 'CanceledError' ||
          err?.name === 'AbortError' ||
          err?.code === 'ERR_CANCELED'
        ) {
          return;
        }
        if (seq !== requestSeqRef.current) return;
        setData(null);
        setHasSearched(true);
        setError(
          err?.response?.data?.error ||
            'Unable to reach search service. Check connection and retry.'
        );
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [fetchResults]
  );

  // Only search with active user search text (or '' for popular/default suggestions on focus)
  const activeQuery = isControlledFreeText
    ? freeTextValue
    : isTyping
    ? searchInput
    : '';

  useEffect(() => {
    if (!open) return undefined;
    const timer = setTimeout(() => {
      runSearch(activeQuery);
    }, debounceMs);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, activeQuery, debounceMs, runSearch, ...deps]);

  const items = getItems(data) || [];

  const handleChoose = (item) => {
    abortRef.current?.abort();
    requestSeqRef.current += 1;
    setOpen(false);
    setIsTyping(false);
    setSearchInput('');
    setError('');
    setLoading(false);
    onSelect?.(item);
  };

  const handleClear = () => {
    abortRef.current?.abort();
    requestSeqRef.current += 1;
    setError('');
    setHasSearched(false);
    setData(null);
    setActiveIdx(-1);
    if (isControlledFreeText) {
      onFreeTextChange?.('');
    } else {
      setIsTyping(true);
      setSearchInput('');
    }
    onClear?.();
    setOpen(true);
    inputRef.current?.focus();
  };

  const handleInputChange = (e) => {
    const val = e.target.value;
    setError('');
    setHasSearched(false);
    if (isControlledFreeText) {
      onFreeTextChange?.(val);
    } else {
      setIsTyping(true);
      setSearchInput(val);
    }
    setOpen(true);
  };

  const handleKeyDown = (e) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      setOpen(true);
      return;
    }
    if (!open) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => Math.min(items.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && activeIdx >= 0 && items[activeIdx]) {
      e.preventDefault();
      handleChoose(items[activeIdx]);
    } else if (e.key === 'Escape') {
      setOpen(false);
      setIsTyping(false);
    }
  };

  const displayValue = isControlledFreeText
    ? freeTextValue
    : isTyping
    ? searchInput
    : selectedLabel;

  return (
    <div ref={wrapRef} className={`relative space-y-1 ${className}`}>
      {label && (
        <label
          htmlFor={id}
          className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E]"
        >
          {label}
        </label>
      )}
      <div className="relative">
        {Icon && (
          <Icon className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#C7754E] pointer-events-none" />
        )}
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          aria-label={ariaLabel || label || placeholder}
          value={displayValue}
          onFocus={() => setOpen(true)}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          autoComplete="off"
          className={
            inputClassName ||
            `w-full ${Icon ? 'pl-10' : 'pl-3.5'} pr-9 py-3 rounded-xl border border-[#CBB89E]/70 dark:border-[#CBB89E]/25 bg-white dark:bg-[#1D2421] text-sm text-[#171A18] dark:text-[#F6F3EB] focus:outline-none focus:border-[#C7754E]`
          }
        />
        {displayValue && (
          <button
            type="button"
            onClick={handleClear}
            aria-label="Clear search"
            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6C746F] hover:text-[#C7754E]"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {open && (
        <div
          role="listbox"
          className="absolute left-0 right-0 mt-1.5 z-50 rounded-2xl border border-[#CBB89E]/65 dark:border-[#CBB89E]/25 bg-[#FCFBF8] dark:bg-[#1D2421] text-[#171A18] dark:text-[#F6F3EB] shadow-2xl max-h-80 overflow-y-auto p-2 space-y-1.5"
        >
          {renderHeader?.({
            data,
            activeQuery,
            choose: handleChoose,
            close: () => setOpen(false),
          })}

          {loading && (
            <p className="px-3 py-2 text-xs text-[#6C746F] dark:text-[#CBB89E]">
              {loadingMessage}
            </p>
          )}

          {!loading && error && (
            <div
              role="alert"
              className="px-3 py-2.5 rounded-xl bg-[#C7754E]/10 border border-[#C7754E]/40 text-xs flex items-center justify-between gap-2"
            >
              <span className="flex items-center gap-1.5 text-[#9A4E2B] dark:text-[#E69F7D]">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                {error}
              </span>
              <button
                type="button"
                onClick={() => runSearch(activeQuery)}
                className="inline-flex items-center gap-1 font-semibold text-[#142D27] dark:text-[#F6F3EB] hover:text-[#C7754E] shrink-0"
              >
                <RotateCcw className="w-3 h-3" /> Retry
              </button>
            </div>
          )}

          {!loading && !error && hasSearched && items.length === 0 && (
            <p className="px-3 py-2 text-xs text-[#6C746F] dark:text-[#CBB89E]">
              {emptyMessage}
            </p>
          )}

          {!loading &&
            !error &&
            items.map((item, idx) => (
              <button
                key={getOptionKey(item, idx)}
                type="button"
                role="option"
                aria-selected={activeIdx === idx}
                onClick={() => handleChoose(item)}
                className={`w-full text-left px-3 py-2 rounded-xl transition-colors ${
                  activeIdx === idx
                    ? 'bg-[#142D27] text-[#F6F3EB]'
                    : 'hover:bg-[#EFEAE0] dark:hover:bg-[#142D27]/70'
                }`}
              >
                {renderOption(item, activeIdx === idx)}
              </button>
            ))}

          {renderFooter?.({ data, activeQuery, choose: handleChoose })}
        </div>
      )}
    </div>
  );
}
