import React from 'react';
import { useNotification } from '../context/NotificationContext';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

const ToastNotification = () => {
  const { toasts, dismissToast } = useNotification();

  return (
    <div
      className="fixed bottom-5 left-5 sm:left-auto sm:right-24 z-50 flex flex-col gap-2.5 max-w-sm w-[calc(100%-2.5rem)] sm:w-full pointer-events-none"
      aria-live="polite"
    >
      <AnimatePresence>
        {toasts.map(toast => (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 24, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, x: 40, scale: 0.95 }}
            className={`pointer-events-auto flex items-center gap-3 px-4 py-3.5 rounded-2xl shadow-editorial border backdrop-blur-md ${
              toast.type === 'success'
                ? 'bg-[#142D27] border-[#CBB89E]/40 text-[#F6F3EB]'
                : toast.type === 'error'
                ? 'bg-[#3D1D16] border-[#C7754E]/60 text-[#F6F3EB]'
                : 'bg-[#FCFBF8]/95 dark:bg-[#1D2421]/95 border-[#CBB89E] dark:border-[#CBB89E]/30 text-[#171A18] dark:text-[#F6F3EB]'
            }`}
          >
            {toast.type === 'success' && <CheckCircle2 className="w-4 h-4 text-[#CBB89E] shrink-0" />}
            {toast.type === 'error' && <AlertCircle className="w-4 h-4 text-[#E69F7D] shrink-0" />}
            {toast.type === 'info' && <Info className="w-4 h-4 text-[#C7754E] shrink-0" />}
            <span className="text-xs sm:text-sm font-medium leading-snug flex-1">{toast.message}</span>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="p-1 rounded-full opacity-70 hover:opacity-100 transition-opacity"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
};

export default ToastNotification;
