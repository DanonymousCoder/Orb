import React, { useState, useRef } from 'react';
import {
  Clock,
  Lock,
  BadgeCheck,
  Image as ImageIcon,
  Upload,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/components/Button';
import { orbApiClient, ApiError } from '@/lib/api-client';
import type { DocumentType } from '@orb/shared';

interface ScreenCaptureUploadProps {
  onUploadComplete?: (uploadedDoc?: { docType: DocumentType; fileName: string; previewBase64?: string }) => void;
  documentName?: string;
  applicantName?: string;
  vehicleInfo?: string;
  token?: string;
  documentType?: DocumentType;
}

/**
 * Resizes and compresses an image in browser using canvas.
 * Scales down long side to max 1600px and encodes as JPEG at ~0.8 quality.
 */
async function resizeAndCompressImage(
  file: File,
  maxDimension: number = 1600,
  quality: number = 0.8,
): Promise<{ base64: string; sizeMb: number }> {
  if (!file.type.startsWith('image/')) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        const sizeMb = Number((file.size / (1024 * 1024)).toFixed(2));
        resolve({ base64: result, sizeMb });
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          const result = reader.result as string;
          resolve({ base64: result, sizeMb: Number((file.size / (1024 * 1024)).toFixed(2)) });
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);

        const head = 'data:image/jpeg;base64,';
        const rawLength = compressedDataUrl.length - head.length;
        const approxBytes = Math.round((rawLength * 3) / 4);
        const sizeMb = Number((approxBytes / (1024 * 1024)).toFixed(2));

        resolve({ base64: compressedDataUrl, sizeMb: sizeMb || 0.1 });
      };
      img.onerror = () => {
        const result = reader.result as string;
        resolve({ base64: result, sizeMb: Number((file.size / (1024 * 1024)).toFixed(2)) });
      };
      img.src = reader.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export const ScreenCaptureUpload: React.FC<ScreenCaptureUploadProps> = ({
  onUploadComplete,
  documentName = 'Document',
  applicantName = '',
  vehicleInfo = '',
  token = '',
  documentType = 'drivers_licence',
}) => {
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [fileSizeMb, setFileSizeMb] = useState<number | null>(null);
  const [previewBase64, setPreviewBase64] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadedFileName(file.name);
    setUploadError(null);
    setIsUploading(true);
    setProgress(15);

    try {
      // 1. Client-side resize and compression (max 1600px long side, JPEG 0.8)
      const { base64, sizeMb } = await resizeAndCompressImage(file, 1600, 0.8);
      setFileSizeMb(sizeMb);
      setPreviewBase64(base64);
      setProgress(50);

      // 2. Attach document via API
      await orbApiClient.attachDocument(token, {
        type: documentType,
        fileName: file.name,
        mimeType: 'image/jpeg',
        contentBase64: base64,
      });

      setProgress(100);
    } catch (err: unknown) {
      console.warn('API upload error:', err);
      let errorMsg = 'Upload could not be processed. Please try again.';
      if (err instanceof ApiError) {
        if (err.status === 413) {
          errorMsg = 'File is too large for the 12 MB limit even after compression.';
        } else if (err.status === 409) {
          errorMsg = 'Application is already submitted and cannot accept new documents.';
        } else if (err.status === 410) {
          errorMsg = 'Your onboarding link has expired. Please request a new invitation.';
        } else {
          errorMsg = err.message || errorMsg;
        }
      } else if (err instanceof Error) {
        errorMsg = err.message;
      }
      setUploadError(errorMsg);
      setProgress(0);
    } finally {
      setIsUploading(false);
    }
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

        {uploadError && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{uploadError}</span>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-900 hover:underline shrink-0"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Retry</span>
            </button>
          </div>
        )}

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

        {/* Upload in Progress Card - Only shown when file selected or uploading */}
        {uploadedFileName && (
          <div className="space-y-2">
            <p className="text-[15px] font-semibold text-slate-900">Upload status</p>

            <div className="p-4 rounded-[12px] border border-slate-200/90 bg-white space-y-3">
              {/* Title & Status */}
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-medium text-slate-400">
                    {progress === 100 ? 'Attached' : isUploading ? 'Compressing & uploading' : 'Ready to upload'}
                  </p>
                  <p className="text-[14px] font-semibold text-slate-900">{uploadedFileName}</p>
                </div>

                {progress === 100 ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-xs font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Ready</span>
                  </span>
                ) : isUploading ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-[#1E40AF] text-xs font-medium">
                    <Clock className="w-3.5 h-3.5 animate-spin" />
                    <span>Processing</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-600 text-xs font-medium">
                    <span>Waiting</span>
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
              {fileSizeMb != null && (
                <p className="text-[12.5px] text-slate-600 font-normal">
                  {progress}% complete · {(fileSizeMb * (progress / 100)).toFixed(1)} MB of {fileSizeMb} MB
                </p>
              )}

              <p className="text-[12px] text-slate-500 leading-relaxed pt-1 border-t border-slate-50">
                Photos are automatically optimized before upload for fast delivery. You can resume later
                using the same link.
              </p>
            </div>
          </div>
        )}

        {/* Tip Box */}
        <div className="p-4 rounded-[12px] bg-[#EDF6F4] flex items-start gap-3 text-slate-800">
          <Lock className="w-4 h-4 text-[#075E57] shrink-0 mt-0.5" strokeWidth={1.8} />
          <div className="space-y-0.5">
            <p className="text-[14px] font-semibold text-slate-900">Tip</p>
            <p className="text-[13px] text-slate-600 leading-snug">
              Avoid glare and shadows. Make sure all text is readable. You can resume later
              using your onboarding link.
            </p>
          </div>
        </div>
      </div>

      {/* Sticky Bottom Actions */}
      <div className="p-6 pt-3 pb-8 border-t border-slate-100 bg-white space-y-2.5">
        <Button
          onClick={() =>
            onUploadComplete?.({
              docType: documentType,
              fileName: uploadedFileName || `${documentType}.jpg`,
              previewBase64: previewBase64 || undefined,
            })
          }
          disabled={progress < 100 || isUploading}
          variant="primary"
        >
          {isUploading ? 'Uploading...' : 'Continue to preview'}
        </Button>
        <p className="text-center text-[12.5px] text-slate-500 font-normal">
          Your uploaded documents are saved. Resume later using the same link.
        </p>
      </div>
    </div>
  );
};
