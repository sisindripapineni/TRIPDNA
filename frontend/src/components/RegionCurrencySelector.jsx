import React, { useState, useRef, useEffect } from 'react';
import { Globe, ChevronDown, RefreshCw } from 'lucide-react';
import {
  useLocalization,
  REGION_PRESETS,
  SUPPORTED_LANGUAGES,
} from '../context/LocalizationContext';
import DataStateBadge from './DataStateBadge';

const RegionCurrencySelector = ({ transparentMode = false, compact = false }) => {
  const {
    prefs,
    ratesData,
    updateRegion,
    updateCurrency,
    updateLanguage,
    refreshRates,
  } = useLocalization();

  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const onOutside = (e) => {
      if (ref.current && !ref.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const currentRate =
    prefs.currency === 'USD'
      ? 1
      : ratesData.rates?.[prefs.currency];

  const sourceNote =
    prefs.currency === 'AED'
      ? ratesData.aed_reference?.source || 'CBUAE Fixed USD Peg (3.6725)'
      : ratesData.source;

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        aria-label="Select country, language, and currency"
        aria-expanded={open}
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
          transparentMode
            ? 'bg-[#F6F3EB]/10 hover:bg-[#F6F3EB]/20 text-[#F6F3EB] border-[#F6F3EB]/25'
            : 'bg-[#EFEAE0] dark:bg-[#1D2421] text-[#142D27] dark:text-[#F6F3EB] border-[#CBB89E]/60 dark:border-[#CBB89E]/20 hover:border-[#C7754E]'
        }`}
      >
        <Globe className="w-3.5 h-3.5 text-[#C7754E]" />
        <span>{prefs.countryCode}</span>
        <span className="opacity-50">•</span>
        <span>{prefs.currency}</span>
        <ChevronDown className="w-3 h-3 opacity-70" />
      </button>

      {open && (
        <div
          className={`${
            compact ? 'left-0 right-0 w-full' : 'right-0 w-80'
          } absolute mt-3 editorial-panel rounded-2xl p-4 z-50 text-[#171A18] dark:text-[#F6F3EB] space-y-3.5`}
        >
          <div className="flex items-center justify-between border-b border-[#CBB89E]/40 dark:border-[#CBB89E]/15 pb-2.5">
            <span className="font-editorial text-lg font-semibold">Region & Currency</span>
            <DataStateBadge
              state={ratesData.status === 'unavailable' ? 'unavailable' : ratesData.status}
            />
          </div>

          <div className="space-y-2.5 text-xs">
            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1">
                Country / Region
              </label>
              <select
                value={prefs.countryCode}
                onChange={(e) => updateRegion(e.target.value)}
                className="w-full px-3 py-2 rounded-xl editorial-input text-xs font-medium"
              >
                {REGION_PRESETS.map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.country} ({r.currency})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1">
                  Display Currency
                </label>
                <select
                  value={prefs.currency}
                  onChange={(e) => updateCurrency(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl editorial-input text-xs font-semibold"
                >
                  {['INR', 'USD', 'AED', 'GBP', 'EUR', 'JPY', 'SGD', 'AUD', 'CAD'].map((cur) => (
                    <option key={cur} value={cur}>
                      {cur}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1">
                  Language
                </label>
                <select
                  value={prefs.language}
                  onChange={(e) => updateLanguage(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl editorial-input text-xs font-medium"
                >
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[#EFEAE0]/80 dark:bg-[#142D27]/70 text-[11px] space-y-1 border border-[#CBB89E]/40 dark:border-[#CBB89E]/15">
            <div className="flex items-center justify-between font-semibold">
              <span>
                {currentRate
                  ? `1 USD = ${Number(currentRate).toLocaleString(prefs.locale, { maximumFractionDigits: 2 })} ${prefs.currency}`
                  : 'Conversion unavailable (showing USD)'}
              </span>
              <button
                type="button"
                onClick={refreshRates}
                aria-label="Refresh exchange rates"
                className="p-1 text-[#C7754E] hover:opacity-80"
              >
                <RefreshCw className="w-3 h-3" />
              </button>
            </div>
            <div className="text-[#6C746F] dark:text-[#CBB89E]">
              Source: {sourceNote}
              {ratesData.effective_date ? ` • Effective ${ratesData.effective_date}` : ''}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default RegionCurrencySelector;
