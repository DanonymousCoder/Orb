import React, { useState } from 'react';
import {
  Pencil,
  Check,
  AlertCircle,
} from 'lucide-react';
import { Button } from '@/components/Button';
import { StatusChip } from '@/components/StatusChip';
import { orbApiClient } from '@/lib/api-client';

export interface ReviewSubmitDocument {
  type: string;
  label: string;
  status: 'uploaded' | 'not_started' | 'needs_fix';
  required: boolean;
  fileName?: string;
}

interface ScreenReviewSubmitProps {
  onSubmit?: (result?: { status: string; id: string }) => void;
  onEditDetails?: () => void;
  partnerName?: string;
  applicantName?: string;
  phoneNumber?: string;
  vehicleDetails?: string;
  plateAndState?: string;
  token?: string;
  documents?: ReviewSubmitDocument[];
}

export const ScreenReviewSubmit: React.FC<ScreenReviewSubmitProps> = ({
  onSubmit,
  onEditDetails,
  partnerName = 'Wheelers',
  applicantName = '',
  phoneNumber = '',
  vehicleDetails = '',
  plateAndState = '',
  token = '',
  documents = [],
}) => {
  const [confirmed, setConfirmed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const uploadedCount = documents.filter((d) => d.status === 'uploaded').length;
  const totalCount = documents.length;
  const missingRequired = documents.some(
    (d) => d.status === 'needs_fix' || (d.required && d.status !== 'uploaded'),
  );
  const detailsFilled = Boolean(applicantName.trim() && phoneNumber.trim());
  const canSubmit = confirmed && !missingRequired && detailsFilled && !isSubmitting;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const res = await orbApiClient.submitApplication(token);
      setIsSubmitting(false);
      onSubmit?.({
        status: res.application.status,
        id: res.application.id,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Submission failed. Please check your documents and try again.';
      setSubmitError(msg);
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col flex-1 justify-between">
      {/* Content Section */}
      <div className="px-6 pt-6 pb-6 space-y-6">
        {/* Section Heading */}
        <div className="space-y-1.5">
          <p className="text-[13px] font-semibold tracking-wider text-[#075E57] uppercase font-sans">
            FINAL CHECK
          </p>
          <h1 className="text-[28px] sm:text-[30px] font-semibold text-slate-900 leading-[1.18] tracking-tight">
            Review and submit
          </h1>
          <p className="text-[15px] sm:text-[16px] text-slate-600 leading-relaxed">
            {missingRequired
              ? 'Upload all required documents before submitting.'
              : 'All required documents are uploaded. Check your details before sending.'}
          </p>
        </div>

        {/* Progress Tracker (computed from real uploads) */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-[14px]">
            <span className="font-semibold text-slate-900">
              {uploadedCount} of {totalCount} uploaded
            </span>
            <span className="text-slate-500 font-normal">Documents</span>
          </div>

          <div className="flex items-center gap-1.5 w-full">
            {documents.map((doc, idx) => (
              <div
                key={doc.type || idx}
                className={`h-1.5 flex-1 rounded-full transition-colors ${
                  doc.status === 'uploaded' ? 'bg-[#075E57]' : 'bg-slate-200'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Error Alert */}
        {submitError && (
          <div className="p-3.5 rounded-[12px] bg-rose-50 border border-rose-200 flex items-start gap-2.5 text-rose-800 text-xs">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-semibold text-rose-900">Submission Error</p>
              <p>{submitError}</p>
            </div>
          </div>
        )}

        {/* Driver & Vehicle Details Table */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-[16px] font-semibold text-slate-900">Applicant & vehicle</h3>
            {onEditDetails && (
              <button
                type="button"
                onClick={onEditDetails}
                className="inline-flex items-center gap-1 text-[14px] font-medium text-[#075E57] hover:text-[#054843] transition-colors"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>
            )}
          </div>

          <div className="rounded-[12px] border border-slate-200/90 bg-white overflow-hidden text-[14px]">
            <div className="flex items-center justify-between p-3.5 border-b border-slate-100">
              <span className="text-slate-500 font-normal">Name</span>
              <span className="text-slate-900 font-medium">{applicantName || '—'}</span>
            </div>

            <div className="flex items-center justify-between p-3.5 border-b border-slate-100">
              <span className="text-slate-500 font-normal">Phone</span>
              <span className="text-slate-900 font-medium font-mono text-[13px]">{phoneNumber || '—'}</span>
            </div>

            <div className="flex items-start justify-between p-3.5">
              <span className="text-slate-500 font-normal">Vehicle</span>
              <div className="text-right">
                <p className="text-slate-900 font-medium">{vehicleDetails || '—'}</p>
                {plateAndState ? (
                  <p className="text-slate-500 text-xs font-mono">{plateAndState}</p>
                ) : null}
              </div>
            </div>
          </div>
        </div>

        {/* Your Documents Summary List */}
        <div className="space-y-2.5">
          <h3 className="text-[16px] font-semibold text-slate-900">Your documents</h3>

          <div className="rounded-[12px] border border-slate-200/90 bg-white divide-y divide-slate-100 overflow-hidden">
            {documents.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400">No documents configured</div>
            ) : (
              documents.map((doc) => (
                <div
                  key={doc.type}
                  className="p-3.5 flex items-center justify-between gap-3 text-[14.5px]"
                >
                  <div className="min-w-0 flex items-center gap-2">
                    <span className="text-slate-900 font-medium">{doc.label}</span>
                    {doc.required ? (
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                        Required
                      </span>
                    ) : (
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">
                        Optional
                      </span>
                    )}
                  </div>
                  <StatusChip status={doc.status} size="sm" />
                </div>
              ))
            )}
          </div>
        </div>

        {/* Confirmation Checkbox (Unticked by default) */}
        <label
          className="relative flex items-start gap-3.5 pt-1 cursor-pointer select-none group"
        >
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
            className="peer sr-only"
          />
          <div
            aria-hidden="true"
            className={`peer-focus-visible:ring-2 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-[#075E57] w-6 h-6 rounded-[6px] flex items-center justify-center shrink-0 transition-colors mt-0.5 ${
              confirmed
                ? 'bg-[#075E57] text-white'
                : 'border-2 border-slate-300 bg-white group-hover:border-slate-400'
            }`}
          >
            {confirmed && <Check className="w-4 h-4 stroke-[2.5]" />}
          </div>
          <span className="text-[13.5px] text-slate-800 leading-snug">
            I confirm these documents are mine and the details are correct. I authorise verification
            for {partnerName}.
          </span>
        </label>
      </div>

      {/* Sticky Bottom Actions */}
      <div className="p-6 pt-3 pb-8 border-t border-slate-100 bg-white space-y-2.5">
        <Button
          onClick={handleSubmit}
          disabled={!canSubmit}
          isLoading={isSubmitting}
          variant="primary"
        >
          Submit for verification
        </Button>
        <p className="text-center text-[12.5px] text-slate-500 font-normal">
          {missingRequired
            ? 'Complete all required document uploads to submit'
            : !detailsFilled
              ? 'Complete applicant details to submit'
              : !confirmed
                ? 'Check the confirmation box above to proceed'
                : `Sent securely to Orb for ${partnerName}`}
        </p>
      </div>
    </div>
  );
};
