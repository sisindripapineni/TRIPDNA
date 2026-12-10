import React from 'react';
import DestinationImage from './DestinationImage';
import { Compass } from 'lucide-react';

export default function PlannerHero({ destination = 'Munnar', eyebrow, title, subtitle }) {
  return <section className="planner-hero relative isolate overflow-hidden rounded-[2rem] bg-[#142D27] text-[#F6F3EB]">
    <div className="absolute inset-0 -z-10" aria-hidden="true"><DestinationImage name={destination} priority className="w-full h-full object-cover" /></div>
    <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#10251F] via-[#142D27]/80 to-[#142D27]/20" />
    <div className="relative max-w-2xl px-6 py-12 sm:px-12 sm:py-16 lg:py-20 space-y-4">
      <div className="flex items-center gap-2 text-[11px] tracking-[.24em] uppercase font-semibold text-[#E3D7C5]"><Compass size={16}/>{eyebrow}</div>
      <h1 className="font-editorial text-4xl sm:text-6xl font-semibold leading-[1.04]">{title}</h1>
      <p className="text-sm sm:text-base text-[#F6F3EB]/90 max-w-lg leading-relaxed">{subtitle}</p>
    </div>
  </section>;
}
