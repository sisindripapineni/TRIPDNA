import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { MOTION_EASE } from '../theme/tokens';

const PageTransition = ({ children, className = '' }) => {
  const shouldReduceMotion = useReducedMotion();

  if (shouldReduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: MOTION_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

export default PageTransition;
