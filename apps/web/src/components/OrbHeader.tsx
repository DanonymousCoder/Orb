import React from 'react';
import { BadgeCheck } from 'lucide-react';

interface OrbHeaderProps {
  partnerName?: string;
  className?: string;
}

export const OrbHeader: React.FC<OrbHeaderProps> = ({
  partnerName = 'Wheelers',
  className = '',
}) => {
  return (
    <header className={`w-full bg-white border-b border-slate-100/90 ${className}`}>
      <div className="max-w-[430px] mx-auto px-6 h-16 flex items-center justify-between">
        {/* Orb Identity */}
        <div className="flex items-center gap-2">
          {/* Logo symbol from Figma: teal ring with centered dot */}
          <div className="relative w-6 h-6 flex items-center justify-center">
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="text-[#075E57]"
            >
              <circle
                cx="12"
                cy="12"
                r="9.5"
                stroke="currentColor"
                strokeWidth="2.5"
              />
              <circle
                cx="12"
                cy="12"
                r="3.5"
                fill="currentColor"
              />
            </svg>
          </div>
          <span className="font-semibold text-xl tracking-tight text-slate-900 font-sans">
            orb
          </span>
        </div>

        {/* Partner Badge */}
        <div className="flex items-center gap-1.5 text-slate-800 font-medium text-[15px]">
          <span>{partnerName}</span>
          <BadgeCheck className="w-4 h-4 text-[#075E57] fill-[#075E57]/10" strokeWidth={2.2} />
        </div>
      </div>
    </header>
  );
};
