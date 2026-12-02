import React from 'react';
import {
  ShieldCheck,
  CreditCard,
  FileBadge,
  ClipboardCheck,
  Files,
  Receipt,
  Lock,
} from 'lucide-react';
import { Button } from '@/components/Button';

interface ScreenWelcomeProps {
  onStart: () => void;
  partnerName?: string;
  location?: string;
  requiredDocuments?: Array<{ type: string; label: string; required?: boolean }>;
}

export const ScreenWelcome: React.FC<ScreenWelcomeProps> = ({
  onStart,
  partnerName = 'Wheelers',
  location = 'Lagos',
  requiredDocuments = [
    { type: 'drivers_licence', label: "Driver's Licence", required: true },
    { type: 'hackney_permit', label: 'Hackney Permit', required: true },
    { type: 'vio_certificate', label: 'VIO Inspection Certificate', required: true },
    { type: 'vehicle_papers', label: 'Vehicle Papers', required: false },
    { type: 'receipt', label: 'Receipt / Insurance Certificate', required: false },
  ],
}) => {
  return (
    <div className="flex flex-col flex-1 justify-between">
      {/* Content Section */}
      <div className="px-6 pt-6 pb-6 space-y-6">
        {/* Shield Icon Badge */}
        <div className="w-14 h-14 rounded-[14px] bg-[#EDF6F4] flex items-center justify-center text-[#075E57] shadow-none">
          <ShieldCheck className="w-7 h-7 text-[#075E57]" strokeWidth={1.8} />
        </div>

        {/* Section Heading */}
        <div className="space-y-2.5">
          <p className="text-[13px] font-semibold tracking-wider text-[#075E57] uppercase font-sans">
            01 / 06 · WELCOME TO ORB
          </p>
          <h1 className="text-[28px] sm:text-[30px] font-semibold text-slate-900 leading-[1.18] tracking-tight">
            Verify your documents in about 10 minutes
          </h1>
          <p className="text-[15px] sm:text-[16px] text-slate-600 leading-relaxed">
            {partnerName} invited you to verify your driver and vehicle documents.
          </p>
        </div>

        {/* Preparation Checklist */}
        <div className="space-y-3.5 pt-1">
          <h2 className="text-[16px] font-semibold text-slate-900 tracking-tight">
            Have these ready
          </h2>

          <div className="space-y-3">
            {requiredDocuments.map((doc, idx) => {
              const isRequired = doc.required !== false;
              let Icon = Files;
              if (doc.type === 'drivers_licence') Icon = CreditCard;
              else if (doc.type === 'hackney_permit') Icon = FileBadge;
              else if (doc.type === 'vio_certificate') Icon = ClipboardCheck;
              else if (doc.type === 'receipt') Icon = Receipt;

              return (
                <div key={idx} className="flex items-center justify-between gap-3.5 text-slate-800">
                  <div className="flex items-center gap-3.5">
                    <div className="w-5 h-5 flex items-center justify-center text-slate-700 shrink-0">
                      <Icon className="w-[18px] h-[18px] text-slate-700" strokeWidth={1.75} />
                    </div>
                    <span className="text-[15px] text-slate-800 font-normal leading-normal">
                      {doc.label}
                    </span>
                  </div>
                  <span
                    className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                      isRequired
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {isRequired ? 'Required' : 'Optional'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Information Panel */}
        <div className="p-4 rounded-[12px] bg-[#EDF6F4] flex items-center gap-3 text-slate-800">
          <Lock className="w-5 h-5 text-[#075E57] shrink-0" strokeWidth={1.8} />
          <p className="text-[14px] text-slate-800 font-normal leading-snug">
            Your documents are used only for verification
          </p>
        </div>
      </div>

      {/* Sticky Bottom Actions */}
      <div className="p-6 pt-3 pb-8 border-t border-slate-100 bg-white space-y-2.5">
        <Button onClick={onStart} variant="primary">
          Start
        </Button>
        <p className="text-center text-[13px] text-slate-500 font-normal">
          For {partnerName} drivers in {location}
        </p>
      </div>
    </div>
  );
};
