// Centralized Design System Tokens for TripDNA

export const COLORS = {
  forest: '#142D27',
  forestSoft: '#1D3E36',
  ivory: '#F6F3EB',
  ivoryPure: '#FCFBF8',
  sand: '#CBB89E',
  sandLight: '#E3D7C5',
  terracotta: '#C7754E',
  terracottaHover: '#B2623D',
  charcoal: '#171A18',
  charcoalSoft: '#2B312D',
};

export const DATA_STATES = {
  live: {
    label: 'Live',
    description: 'Fetched in real time from connected API',
    className: 'bg-[#142D27] text-[#F6F3EB] border-[#CBB89E]/40 dark:bg-[#1D3E36] dark:text-[#F6F3EB]',
    dotClass: 'bg-emerald-400',
  },
  cached: {
    label: 'Catalog',
    description: 'Served from verified TripDNA database / session cache',
    className: 'bg-[#EFEAE0] text-[#142D27] border-[#CBB89E] dark:bg-[#232926] dark:text-[#CBB89E] dark:border-[#CBB89E]/30',
    dotClass: 'bg-[#CBB89E]',
  },
  estimated: {
    label: 'Estimated',
    description: 'Modelled or fallback estimate when live key is unconfigured',
    className: 'bg-[#C7754E]/15 text-[#9A4E2B] border-[#C7754E]/40 dark:bg-[#C7754E]/20 dark:text-[#E69F7D]',
    dotClass: 'bg-[#C7754E]',
  },
  unavailable: {
    label: 'Unavailable',
    description: 'No live or catalog data available for this field',
    className: 'bg-stone-200/80 text-stone-700 border-stone-300 dark:bg-stone-800/80 dark:text-stone-300 dark:border-stone-700',
    dotClass: 'bg-stone-400',
  },
};

export const MOTION_EASE = [0.22, 1, 0.36, 1];
