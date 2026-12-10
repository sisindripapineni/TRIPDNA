import React from 'react';
import { DATA_STATES } from '../theme/tokens';
import { AlertCircle } from 'lucide-react';

export const DataStateBadge = ({ state = 'cached', label, className = '' }) => {
  const cfg = DATA_STATES[state] || DATA_STATES.cached;
  return (
    <span
      title={cfg.description}
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border tracking-wide ${cfg.className} ${className}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${cfg.dotClass}`} aria-hidden="true" />
      {label || cfg.label}
    </span>
  );
};

export const DataStatePanel = ({
  state = 'unavailable',
  title,
  message,
  action,
  className = '',
}) => {
  return (
    <div className={`editorial-panel rounded-2xl p-6 text-center space-y-3 ${className}`}>
      <div className="flex justify-center">
        <DataStateBadge state={state} />
      </div>
      <div className="flex justify-center text-[#C7754E]">
        <AlertCircle className="w-6 h-6" />
      </div>
      {title && (
        <h3 className="font-editorial text-xl font-semibold text-[#171A18] dark:text-[#F6F3EB]">
          {title}
        </h3>
      )}
      {message && (
        <p className="text-xs sm:text-sm text-[#48504B] dark:text-[#CBB89E] max-w-md mx-auto leading-relaxed">
          {message}
        </p>
      )}
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
};

export default DataStateBadge;
