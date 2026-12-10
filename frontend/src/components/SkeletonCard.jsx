import React from 'react';

const SkeletonCard = () => {
  return (
    <div className="editorial-card rounded-2xl overflow-hidden animate-pulse flex flex-col h-full">
      <div className="h-56 bg-[#E6DFD1] dark:bg-[#252D29] w-full" />
      <div className="p-5 space-y-3.5 flex-1 flex flex-col justify-between">
        <div className="space-y-2.5">
          <div className="h-3 bg-[#E6DFD1] dark:bg-[#252D29] rounded-full w-1/3" />
          <div className="h-6 bg-[#E6DFD1] dark:bg-[#252D29] rounded-md w-3/4" />
          <div className="h-10 bg-[#E6DFD1] dark:bg-[#252D29] rounded-md w-full" />
        </div>
        <div className="pt-3 border-t border-[#CBB89E]/30 dark:border-[#CBB89E]/10 flex justify-between items-center">
          <div className="h-5 bg-[#E6DFD1] dark:bg-[#252D29] rounded w-16" />
          <div className="h-8 bg-[#E6DFD1] dark:bg-[#252D29] rounded-full w-24" />
        </div>
      </div>
    </div>
  );
};

export default SkeletonCard;
