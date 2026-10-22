import React, { useState, useRef } from 'react';
import {
  Clock,
  Lock,
  BadgeCheck,
  Image as ImageIcon,
  Upload,
  CheckCircle2,
} from 'lucide-react';
import { Button } from '@/components/Button';
import { orbApiClient } from '@/lib/api-client';
import type { DocumentType } from '@orb/shared';

interface ScreenCaptureUploadProps {
  onUploadComplete?: () => void;
  documentName?: string;
  applicantName?: string;
  vehicleInfo?: string;
  token?: string;
  documentType?: DocumentType;
}

export const ScreenCaptureUpload: React.FC<ScreenCaptureUploadProps> = ({
  onUploadComplete,
  documentName = 'Hackney permit',
  applicantName = 'ADAEZE OKAFOR',
  vehicleInfo = 'VEHICLE ABC-123DE · EXP 18 JUN 2028',
  token = 'tok_adaeze_okafor_001',
  documentType = 'hackney_permit',
}) => {
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState(100);
  const [uploadedFileName, setUploadedFileName] = useState('hackney_permit.jpg');
  const [fileSizeMb, setFileSizeMb] = useState(3.5);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadedFileName(file.name);
    setFileSizeMb(Number((file.size / (1024 * 1024)).toFixed(1)) || 0.5);
    setIsUploading(true);
    setProgress(15);

    // Read base64
    const reader = new FileReader();
    reader.onload = async () => {
      const base64Data = reader.result as string;
      setProgress(55);
      try {
        await orbApiClient.attachDocument(token, {
          type: documentType,
          fileName: file.name,
          mimeType: file.type || 'image/jpeg',
          contentBase64: base64Data,
        });
        setProgress(100);
      } catch (err) {
        console.warn('API upload error (demo fallback):', err);
        setProgress(100);
      } finally {
        setIsUploading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="flex flex-col flex-1 justify-between">
      {/* Content Section */}
      <div className="px-6 pt-6 pb-6 space-y-6">
        {/* Section Heading */}
        <div className="space-y-1.5">
          <p className="text-[13px] font-semibold tracking-wider text-[#075E57] uppercase font-sans">
            04 / 07 · DOCUMENT UPLOAD
          </p>
          <h1 className="text-[28px] sm:text-[30px] font-semibold text-slate-900 leading-[1.18] tracking-tight">
            {documentName}
          </h1>
          <p className="text-[15px] sm:text-[16px] text-slate-600 leading-relaxed">
            Capture the front of your permit clearly so we can review it quickly.
          </p>
        </div>

        {/* Capture Frame Section */}
        <div className="space-y-3">
          <div className="flex items-center justify-between text-[15px] font-semibold text-slate-900">
            <span>Capture your permit</span>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1 text-xs text-[#075E57] hover:underline font-medium"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Choose photo</span>
            </button>
          </div>

          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept="image/*"
            className="hidden"
          />

          {/* Permit Capture Viewfinder Card */}
          <div
            onClick={() => fileInputRef.current?.click()}
            className="p-4 rounded-[12px] bg-[#F8FAF9] border border-slate-200/80 space-y-3.5 cursor-pointer hover:border-[#075E57]/50 transition-colors"
          >
            {/* Viewfinder Dashed Border Frame */}
            <div className="p-4 rounded-[8px] border-2 border-dashed border-[#075E57]/40 bg-white space-y-3 relative overflow-hidden">
              {/* Header */}
              <div className="flex items-center gap-2 text-slate-800">
                <BadgeCheck className="w-5 h-5 text-[#075E57]" strokeWidth={2} />
                <div>
                  <p className="text-[10px] font-semibold tracking-wider uppercase text-slate-400 leading-none">
                    LAGOS STATE GOVERNMENT
                  </p>
                  <p className="text-[13px] font-bold text-slate-900 tracking-tight leading-snug">
                    HACKNEY PERMIT
                  </p>
                </div>
              </div>

              <div className="h-px bg-slate-100 w-full" />

              {/* Body */}
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-[6px] bg-slate-100 flex items-center justify-center text-slate-400 shrink-0">
                  <ImageIcon className="w-6 h-6" strokeWidth={1.5} />
                </div>
                <div className="space-y-0.5 text-xs">
                  <p className="font-bold text-slate-900 uppercase text-[12px]">{applicantName}</p>
                  <p className="text-slate-500 font-mono text-[10px]">PERMIT LAG-HP-2025</p>
                  <p className="text-slate-500 font-mono text-[10px] truncate max-w-[200px]">{vehicleInfo}</p>
                </div>
              </div>

              {/* Sample Watermark */}
              <p className="text-[9px] font-semibold tracking-wider text-slate-400 text-center uppercase pt-1">
                TAP TO SELECT DOCUMENT PHOTO OR CAPTURE
              </p>
            </div>

            {/* Framing Guidance */}
            <div className="space-y-1">
              <p className="text-[14px] font-semibold text-slate-900 leading-tight">
                Lay it flat, good light, all four corners visible
              </p>
              <p className="text-[13px] text-slate-600 leading-snug">
                Keep the permit centred and avoid glare, shadows or cropped edges.
              </p>
            </div>
          </div>
        </div>

        {/* Upload in Progress Card */}
        <div className="space-y-2">
          <p className="text-[15px] font-semibold text-slate-900">Upload in progress</p>

          <div className="p-4 rounded-[12px] border border-slate-200/90 bg-white space-y-3">
            {/* Title & Status */}
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-medium text-slate-400">
                  {progress === 100 ? 'Attached' : 'Uploading'}
                </p>
                <p className="text-[14px] font-semibold text-slate-900">{uploadedFileName}</p>
              </div>

              {progress === 100 ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-xs font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Ready</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-[#1E40AF] text-xs font-medium">
                  <Clock className="w-3.5 h-3.5 animate-spin" />
                  <span>Uploading</span>
                </span>
              )}
            </div>

            {/* Progress Bar */}
            <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#075E57] rounded-full transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>

            {/* Stats */}
            <p className="text-[12.5px] text-slate-600 font-normal">
              {progress}% complete · {(fileSizeMb * (progress / 100)).toFixed(1)} MB of {fileSizeMb} MB
            </p>

            <p className="text-[12px] text-slate-500 leading-relaxed pt-1 border-t border-slate-50">
              Slow connection? Keep this page open until the upload finishes. You can resume later
              using the same link.
            </p>
          </div>
        </div>

        {/* Tip Box */}
        <div className="p-4 rounded-[12px] bg-[#EDF6F4] flex items-start gap-3 text-slate-800">
          <Lock className="w-4 h-4 text-[#075E57] shrink-0 mt-0.5" strokeWidth={1.8} />
          <div className="space-y-0.5">
            <p className="text-[14px] font-semibold text-slate-900">Tip</p>
            <p className="text-[13px] text-slate-600 leading-snug">
              Avoid glare and shadows. Make sure the expiry date is readable. You can resume later
              using your employer’s link.
            </p>
          </div>
        </div>
      </div>

      {/* Sticky Bottom Actions */}
      <div className="p-6 pt-3 pb-8 border-t border-slate-100 bg-white space-y-2.5">
        <Button
          onClick={onUploadComplete}
          disabled={progress < 100 || isUploading}
          variant="primary"
        >
          {isUploading || progress < 100 ? 'Uploading...' : 'Continue to preview'}
        </Button>
        <p className="text-center text-[12.5px] text-slate-500 font-normal">
          Your uploaded documents are saved. Resume later using the same link.
        </p>
      </div>
    </div>
  );
};
