import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';

const Modal = ({ isOpen, onClose, title, subtitle, children, maxWidth = 'max-w-2xl' }) => {
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#171A18]/75 backdrop-blur-sm overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onClick={onClose}
        >
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.97, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={shouldReduceMotion ? undefined : { opacity: 0, scale: 0.97, y: 12 }}
            transition={{ duration: 0.25 }}
            onClick={(e) => e.stopPropagation()}
            className={`w-full ${maxWidth} editorial-panel rounded-3xl p-6 sm:p-8 relative my-8 max-h-[90vh] overflow-y-auto`}
          >
            <div className="flex justify-between items-start gap-4 pb-4 border-b border-[#CBB89E]/40 dark:border-[#CBB89E]/15">
              <div>
                <h3 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#171A18] dark:text-[#F6F3EB]">
                  {title}
                </h3>
                {subtitle && (
                  <p className="text-xs text-[#48504B] dark:text-[#CBB89E] mt-1">{subtitle}</p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close dialog"
                className="p-2 rounded-full bg-[#EFEAE0] dark:bg-[#142D27] text-[#171A18] dark:text-[#F6F3EB] hover:bg-[#C7754E] hover:text-[#F6F3EB] transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-5">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

export default Modal;
