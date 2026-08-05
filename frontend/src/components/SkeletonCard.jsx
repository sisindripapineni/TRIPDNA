import React from 'react';

const SkeletonCard = () => {
  return (
    <div className="glass-card rounded-2xl overflow-hidden animate-pulse border border-slate-700/50">
      <div className="h-48 bg-slate-800/80 w-full" />
      <div className="p-5 space-y-3">
        <div className="h-6 bg-slate-800/80 rounded w-3/4" />
        <div className="h-4 bg-slate-800/80 rounded w-1/2" />
        <div className="h-16 bg-slate-800/80 rounded w-full mt-2" />
        <div className="flex justify-between items-center pt-2">
          <div className="h-6 bg-slate-800/80 rounded w-1/4" />
          <div className="h-9 bg-slate-800/80 rounded-xl w-28" />
        </div>
      </div>
    </div>
  );
};

export default SkeletonCard;
