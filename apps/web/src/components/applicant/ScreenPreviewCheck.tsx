import React, { useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  Upload,
  Lock,
  Building,
} from 'lucide-react';
import { Button } from '@/components/Button';
import { StatusChip } from '@/components/StatusChip';

interface ScreenPreviewCheckProps {
  onUsePhoto?: () => void;
  onRetake?: () => void;
  initialMode?: 'clear' | 'blurry';
}

export const ScreenPreviewCheck: React.FC<ScreenPreviewCheckProps> = ({
  onUsePhoto,
  onRetake,
  initialMode = 'clear',
}) => {
  const [mode, setMode] = useState<'clear' | 'blurry'>(initialMode);
  const isClear = mode === 'clear';

  return (
    <div className="flex flex-col flex-1 justify-between">
      {/* Content Section */}
      <div className="px-6 pt-6 pb-6 space-y-6">
        {/* Section Heading */}
        <div className="space-y-1.5">
          <p className="text-[13px] font-semibold tracking-wider text-[#075E57] uppercase font-sans">
            05 / 07 · PREVIEW AND CHECK
          </p>
          <h1 className="text-[28px] sm:text-[30px] font-semibold text-slate-900 leading-[1.18] tracking-tight">
            Preview your permit
          </h1>
          <p className="text-[15px] sm:text-[16px] text-slate-600 leading-relaxed">
            Check the captured image before you continue. If it is blurry, retake it now.
          </p>
        </div>

        {/* Progress Tracker (3 of 7 done) */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-[14px]">
            <span className="font-semibold text-slate-900">3 of 7 done</span>
            <span className="text-slate-500 font-normal">Documents</span>
          </div>

          <div className="flex items-center gap-1.5 w-full">
            {[0, 1, 2, 3, 4, 5, 6].map((idx) => (
              <div
                key={idx}
                className={`h-1.5 flex-1 rounded-full transition-colors ${
                  idx < 3 ? 'bg-[#075E57]' : 'bg-[#E2E8F0]'
                }`}
              />
            ))}
          </div>
        </div>

        {/* State Simulator Pill Toggle (Clear vs Blurry) */}
        <div className="flex items-center justify-between bg-slate-100 p-1 rounded-lg text-xs">
          <span className="text-slate-500 font-medium px-2">Design State:</span>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setMode('clear')}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-all ${
                isClear
                  ? 'bg-white text-[#065F46] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Clear (Valid)
            </button>
            <button
              onClick={() => setMode('blurry')}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-all ${
                !isClear
                  ? 'bg-white text-[#92400E] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Blurry (Flagged)
            </button>
          </div>
        </div>

        {/* Outer Permit Card */}
        <div className="p-4 rounded-[16px] border border-slate-200/90 bg-white space-y-4">
          {/* Card Header */}
          <div className="flex items-center justify-between">
            <h3 className="text-[16px] font-semibold text-slate-900">Hackney permit</h3>
            <StatusChip
              status={isClear ? 'clear' : 'needs_fix'}
              size="sm"
            />
          </div>

          {/* Document Preview Box */}
          <div className="p-4 rounded-[12px] bg-[#F8FAF9] border border-slate-200/80 space-y-3">
            {/* The Document Paper */}
            <div
              className={`p-4 rounded-[8px] bg-white border border-slate-200 space-y-2.5 relative transition-all ${
                !isClear ? 'filter blur-[1.2px]' : ''
              }`}
            >
              {/* Header */}
              <div className="flex items-center gap-2">
                <Building className="w-5 h-5 text-slate-600" />
                <div>
                  <p className="text-[9px] font-semibold text-slate-400 tracking-wider uppercase">
                    LAGOS STATE
                  </p>
                  <p className="text-[12px] font-bold text-slate-900 tracking-tight">
                    HACKNEY PERMIT
                  </p>
                </div>
              </div>

              <div className="h-px bg-slate-100" />

              {/* Data fields */}
              <div className="space-y-1 text-xs">
                <p className="font-bold text-slate-900 text-[12px]">ADAEZE OKAFOR</p>
                <p className="text-slate-500 font-mono text-[10px]">PLATE ABC-123DE</p>
                <p className="text-slate-500 font-mono text-[10px]">TOYOTA COROLLA · 2015</p>
              </div>

              {/* Expiry Row */}
              <div
                className={`p-2 rounded-md flex items-center justify-between text-[11px] font-mono ${
                  isClear
                    ? 'bg-[#ECFDF5] text-[#065F46]'
                    : 'bg-[#FEF3C7] text-[#92400E]'
                }`}
              >
                <span>EXPIRY</span>
                <span className="font-bold">{isClear ? '18 JUN 2028' : '••••••••'}</span>
                {!isClear && <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />}
              </div>

              {/* Watermark */}
              <p className="text-[9px] font-medium text-slate-400 text-center uppercase pt-1">
                SAMPLE DOCUMENT · NOT VALID FOR USE
              </p>
            </div>

            {/* File info */}
            <p className="text-center text-[13px] text-slate-500 font-normal">
              hackney_permit.jpg · 1.8 MB
            </p>
          </div>

          {/* Feedback Banner (Green if clear, Amber if blurry) */}
          {isClear ? (
            <div className="p-4 rounded-[12px] bg-[#ECFDF5] flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#065F46] shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="text-[14px] font-semibold text-[#065F46]">Looks clear</p>
                <p className="text-[13px] text-[#065F46]/90 leading-snug">
                  The expiry date is sharp and readable. You can use this photo.
                </p>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-[12px] bg-[#FEF3C7] flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-[#92400E] shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="text-[14px] font-semibold text-[#92400E]">Image is blurry, retake</p>
                <p className="text-[13px] text-[#92400E]/90 leading-snug">
                  Retake the full permit in good light. Make sure the expiry date is sharp and
                  readable, with no glare.
                </p>
              </div>
            </div>
          )}

          {/* Action Buttons inside Card */}
          <div className="space-y-2.5 pt-1">
            {isClear ? (
              <>
                <Button onClick={onUsePhoto} variant="primary">
                  Use this photo
                </Button>
                <Button
                  onClick={onRetake}
                  variant="secondary"
                  leftIcon={<Upload className="w-4 h-4" />}
                >
                  Retake
                </Button>
              </>
            ) : (
              <>
                <Button disabled variant="primary">
                  Use this photo
                </Button>
                <Button onClick={onRetake} variant="primary">
                  Retake
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Tip Box */}
        <div className="p-4 rounded-[12px] bg-[#EDF6F4] flex items-start gap-3 text-slate-800">
          <Lock className="w-4 h-4 text-[#075E57] shrink-0 mt-0.5" strokeWidth={1.8} />
          <div className="space-y-0.5">
            <p className="text-[14px] font-semibold text-slate-900">Tip</p>
            <p className="text-[13px] text-slate-600 leading-snug">
              If your connection drops, save this draft and continue when your internet is stable.
            </p>
          </div>
        </div>
      </div>

      {/* Sticky Bottom Actions */}
      <div className="p-6 pt-3 pb-8 border-t border-slate-100 bg-white">
        <p className="text-center text-[13px] text-slate-500 font-normal">
          Next: review the rest of your documents
        </p>
      </div>
    </div>
  );
};
