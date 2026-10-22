import React, { useState } from 'react';
import {
  Pencil,
  Check,
} from 'lucide-react';
import { Button } from '@/components/Button';
import { StatusChip } from '@/components/StatusChip';
import { orbApiClient } from '@/lib/api-client';

interface ScreenReviewSubmitProps {
  onSubmit?: (result?: { status: string; id: string }) => void;
  onEditDetails?: () => void;
  partnerName?: string;
  applicantName?: string;
  phoneNumber?: string;
  vehicleDetails?: string;
  plateAndState?: string;
  token?: string;
}

const UPLOADED_DOCUMENTS = [
  "Driver’s licence",
  'Hackney permit',
  'VIO inspection certificate',
  'Vehicle papers',
  'Proof of ownership',
  'A recent receipt',
  'A selfie',
];

export const ScreenReviewSubmit: React.FC<ScreenReviewSubmitProps> = ({
  onSubmit,
  onEditDetails,
  partnerName = 'Wheelers',
  applicantName = 'Adaeze Okafor',
  phoneNumber = '+234 803 456 7890',
  vehicleDetails = 'Toyota Corolla, 2015',
  plateAndState = 'ABC-123DE · Lagos',
  token = 'tok_adaeze_okafor_001',
}) => {
  const [confirmed, setConfirmed] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!confirmed || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const res = await orbApiClient.submitApplication(token);
      setIsSubmitting(false);
      onSubmit?.({
        status: res.application.status,
        id: res.application.id,
      });
    } catch (err) {
      console.warn('API submission error (demo fallback):', err);
      setIsSubmitting(false);
      onSubmit?.({
        status: 'in_review',
        id: 'ORB-2026-0148',
      });
    }
  };

  return (
    <div className="flex flex-col flex-1 justify-between">
      {/* Content Section */}
      <div className="px-6 pt-6 pb-6 space-y-6">
        {/* Section Heading */}
        <div className="space-y-1.5">
          <p className="text-[13px] font-semibold tracking-wider text-[#075E57] uppercase font-sans">
            06 / 07 · FINAL CHECK
          </p>
          <h1 className="text-[28px] sm:text-[30px] font-semibold text-slate-900 leading-[1.18] tracking-tight">
            Review and submit
          </h1>
          <p className="text-[15px] sm:text-[16px] text-slate-600 leading-relaxed">
            All documents are uploaded. Check your details before sending.
          </p>
        </div>

        {/* Progress Tracker (7 of 7 done) */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-[14px]">
            <span className="font-semibold text-slate-900">7 of 7 done</span>
            <span className="text-slate-500 font-normal">Documents</span>
          </div>

          <div className="flex items-center gap-1.5 w-full">
            {[0, 1, 2, 3, 4, 5, 6].map((idx) => (
              <div
                key={idx}
                className="h-1.5 flex-1 rounded-full bg-[#075E57]"
              />
            ))}
          </div>
        </div>

        {/* Driver & Vehicle Details Table */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-[16px] font-semibold text-slate-900">Driver & vehicle</h3>
            <button
              onClick={onEditDetails}
              className="inline-flex items-center gap-1 text-[14px] font-medium text-[#075E57] hover:text-[#054843] transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Edit</span>
            </button>
          </div>

          <div className="rounded-[12px] border border-slate-200/90 bg-white overflow-hidden text-[14px]">
            <div className="flex items-center justify-between p-3.5 border-b border-slate-100">
              <span className="text-slate-500 font-normal">Name</span>
              <span className="text-slate-900 font-medium">{applicantName}</span>
            </div>

            <div className="flex items-center justify-between p-3.5 border-b border-slate-100">
              <span className="text-slate-500 font-normal">Phone</span>
              <span className="text-slate-900 font-medium font-mono text-[13px]">{phoneNumber}</span>
            </div>

            <div className="flex items-start justify-between p-3.5">
              <span className="text-slate-500 font-normal">Vehicle</span>
              <div className="text-right">
                <p className="text-slate-900 font-medium">{vehicleDetails}</p>
                <p className="text-slate-500 text-xs font-mono">{plateAndState}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Your Documents Summary List */}
        <div className="space-y-2.5">
          <h3 className="text-[16px] font-semibold text-slate-900">Your documents</h3>

          <div className="rounded-[12px] border border-slate-200/90 bg-white divide-y divide-slate-100 overflow-hidden">
            {UPLOADED_DOCUMENTS.map((doc, idx) => (
              <div
                key={idx}
                className="p-3.5 flex items-center justify-between gap-3 text-[14.5px]"
              >
                <span className="text-slate-900 font-medium truncate">{doc}</span>
                <StatusChip status="uploaded" size="sm" />
              </div>
            ))}
          </div>
        </div>

        {/* Confirmation Checkbox */}
        <div
          onClick={() => setConfirmed(!confirmed)}
          className="flex items-start gap-3.5 pt-1 cursor-pointer select-none group"
        >
          <div
            className={`w-6 h-6 rounded-[6px] flex items-center justify-center shrink-0 transition-colors mt-0.5 ${
              confirmed
                ? 'bg-[#075E57] text-white'
                : 'border-2 border-slate-300 bg-white group-hover:border-slate-400'
            }`}
          >
            {confirmed && <Check className="w-4 h-4 stroke-[2.5]" />}
          </div>
          <p className="text-[13.5px] text-slate-800 leading-snug">
            I confirm these documents are mine and the details are correct. I authorise verification
            for {partnerName}.
          </p>
        </div>
      </div>

      {/* Sticky Bottom Actions */}
      <div className="p-6 pt-3 pb-8 border-t border-slate-100 bg-white space-y-2.5">
        <Button
          onClick={handleSubmit}
          disabled={!confirmed || isSubmitting}
          isLoading={isSubmitting}
          variant="primary"
        >
          Submit for verification
        </Button>
        <p className="text-center text-[12.5px] text-slate-500 font-normal">
          Sent securely to Orb for {partnerName}
        </p>
      </div>
    </div>
  );
};
