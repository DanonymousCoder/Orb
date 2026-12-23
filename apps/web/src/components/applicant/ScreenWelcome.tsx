import React, { useState } from 'react';
import {
  ShieldCheck,
  CreditCard,
  FileBadge,
  ClipboardCheck,
  Files,
  Receipt,
  Lock,
  Check,
} from 'lucide-react';
import type { PrivacyNotice } from '@orb/shared';
import { Button } from '@/components/Button';

interface ScreenWelcomeProps {
  /** Records acceptance of the notice (when needed) and moves on. Rejects with a message. */
  onStart: () => Promise<void>;
  notice: PrivacyNotice;
  /** True when this applicant already accepted the notice in force. */
  noticeAccepted: boolean;
  /** True when the applicant accepted an earlier version and is being asked again. */
  noticeUpdated?: boolean;
  partnerName?: string;
  location?: string;
  requiredDocuments?: Array<{ type: string; label: string; required?: boolean }>;
}

export const ScreenWelcome: React.FC<ScreenWelcomeProps> = ({
  onStart,
  notice,
  noticeAccepted,
  noticeUpdated = false,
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
  const [agreed, setAgreed] = useState(noticeAccepted);
  const [isStarting, setIsStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  const handleStart = async () => {
    if (!agreed || isStarting) return;
    setIsStarting(true);
    setStartError(null);
    try {
      await onStart();
    } catch (err) {
      setStartError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
      setIsStarting(false);
    }
  };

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

        {/* Privacy notice: must be accepted before anything is uploaded */}
        <section
          aria-labelledby="privacy-notice-title"
          className="p-4 rounded-[12px] bg-[#EDF6F4] space-y-3 text-slate-800"
        >
          <div className="flex items-center gap-3">
            <Lock className="w-5 h-5 text-[#075E57] shrink-0" strokeWidth={1.8} />
            <h2 id="privacy-notice-title" className="text-[15px] font-semibold text-slate-900">
              {notice.title}
            </h2>
          </div>
          {noticeUpdated && (
            <p role="status" className="text-[14px] font-medium text-[#075E57] leading-snug">
              We&apos;ve updated this notice since you last accepted it. Please read it again before
              you continue.
            </p>
          )}
          <p className="text-[14px] leading-snug">{notice.summary}</p>
          <details>
            <summary className="cursor-pointer text-[14px] font-medium text-[#075E57] underline underline-offset-2">
              Read the full notice
            </summary>
            <div className="pt-3 space-y-3">
              {notice.sections.map((section) => (
                <div key={section.heading} className="space-y-1">
                  <h3 className="text-[14px] font-semibold text-slate-900">{section.heading}</h3>
                  <p className="text-[13.5px] text-slate-700 leading-snug">{section.body}</p>
                </div>
              ))}
              <p className="text-[12px] text-slate-500">Notice version {notice.version}</p>
            </div>
          </details>
          <label className="relative flex items-start gap-3.5 pt-1 cursor-pointer select-none group">
            <input
              type="checkbox"
              checked={agreed}
              disabled={noticeAccepted}
              onChange={(e) => setAgreed(e.target.checked)}
              className="peer sr-only"
            />
            <div
              aria-hidden="true"
              className={`peer-focus-visible:ring-2 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-[#075E57] w-6 h-6 rounded-[6px] flex items-center justify-center shrink-0 transition-colors mt-0.5 ${
                agreed
                  ? 'bg-[#075E57] text-white'
                  : 'border-2 border-slate-300 bg-white group-hover:border-slate-400'
              }`}
            >
              {agreed && <Check className="w-4 h-4 stroke-[2.5]" />}
            </div>
            <span className="text-[14px] text-slate-800 leading-snug">{notice.acceptLabel}</span>
          </label>
        </section>
      </div>

      {/* Sticky Bottom Actions */}
      <div className="p-6 pt-3 pb-8 border-t border-slate-100 bg-white space-y-2.5">
        {startError && (
          <p role="alert" className="text-center text-[13px] text-rose-700">
            {startError}
          </p>
        )}
        <Button onClick={handleStart} disabled={!agreed} isLoading={isStarting} variant="primary">
          Start
        </Button>
        <p className="text-center text-[13px] text-slate-500 font-normal">
          For {partnerName} drivers in {location}
        </p>
      </div>
    </div>
  );
};
