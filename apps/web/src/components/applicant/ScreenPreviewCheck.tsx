import React from 'react';
import {
  CheckCircle2,
  Upload,
  Lock,
  FileText,
} from 'lucide-react';
import { Button } from '@/components/Button';

interface ScreenPreviewCheckProps {
  onUsePhoto?: () => void;
  onRetake?: () => void;
  documentName?: string;
  fileName?: string;
  previewUrl?: string;
  completedCount?: number;
  totalCount?: number;
}

export const ScreenPreviewCheck: React.FC<ScreenPreviewCheckProps> = ({
  onUsePhoto,
  onRetake,
  documentName = 'Document',
  fileName = 'document.jpg',
  previewUrl,
  completedCount = 1,
  totalCount = 3,
}) => {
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
            Preview your {documentName.toLowerCase()}
          </h1>
          <p className="text-[15px] sm:text-[16px] text-slate-600 leading-relaxed">
            Check the captured image before you continue. If it is blurry, retake it now.
          </p>
        </div>

        {/* Progress Tracker */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-[14px]">
            <span className="font-semibold text-slate-900">
              {completedCount} of {totalCount} done
            </span>
            <span className="text-slate-500 font-normal">Documents</span>
          </div>

          <div className="flex items-center gap-1.5 w-full">
            {Array.from({ length: Math.max(1, totalCount) }).map((_, idx) => (
              <div
                key={idx}
                className={`h-1.5 flex-1 rounded-full transition-colors ${
                  idx < completedCount ? 'bg-[#075E57]' : 'bg-[#E2E8F0]'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Document Preview Card */}
        <div className="p-4 rounded-[16px] border border-slate-200/90 bg-white space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-[16px] font-semibold text-slate-900">{documentName}</h3>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]">
              <CheckCircle2 className="w-3 h-3" />
              <span>Captured</span>
            </span>
          </div>

          {/* Real Preview Container */}
          <div className="p-4 rounded-[12px] bg-[#F8FAF9] border border-slate-200/80 space-y-3">
            {previewUrl ? (
              <div className="relative rounded-[8px] overflow-hidden border border-slate-200 bg-black/5 max-h-[280px] flex items-center justify-center">
                <img
                  src={previewUrl}
                  alt={documentName}
                  className="max-h-[280px] w-auto object-contain rounded-[8px]"
                />
              </div>
            ) : (
              <div className="p-8 rounded-[8px] bg-white border border-slate-200 flex flex-col items-center justify-center text-center space-y-2">
                <FileText className="w-10 h-10 text-slate-400" />
                <p className="text-xs font-semibold text-slate-700">{fileName}</p>
                <p className="text-[11px] text-slate-400">Image uploaded and ready for review</p>
              </div>
            )}

            <p className="text-center text-[12px] text-slate-500 font-mono">
              {fileName}
            </p>
          </div>

          {/* Action Buttons inside Card */}
          <div className="space-y-2.5 pt-1">
            <Button onClick={onUsePhoto} variant="primary">
              Use this photo
            </Button>
            <Button
              onClick={onRetake}
              variant="secondary"
              leftIcon={<Upload className="w-4 h-4" />}
            >
              Retake photo
            </Button>
          </div>
        </div>

        {/* Tip Box */}
        <div className="p-4 rounded-[12px] bg-[#EDF6F4] flex items-start gap-3 text-slate-800">
          <Lock className="w-4 h-4 text-[#075E57] shrink-0 mt-0.5" strokeWidth={1.8} />
          <div className="space-y-0.5">
            <p className="text-[14px] font-semibold text-slate-900">Quality check</p>
            <p className="text-[13px] text-slate-600 leading-snug">
              Make sure document edges and printed text are clearly visible to avoid review delays.
            </p>
          </div>
        </div>
      </div>

      {/* Sticky Bottom Actions */}
      <div className="p-6 pt-3 pb-8 border-t border-slate-100 bg-white">
        <p className="text-center text-[13px] text-slate-500 font-normal">
          Next: review all documents and details
        </p>
      </div>
    </div>
  );
};

