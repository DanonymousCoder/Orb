'use client';

import React, { useState } from 'react';
import { OrbHeader } from '@/components/OrbHeader';
import { ScreenWelcome } from './ScreenWelcome';
import { ScreenYourDetails } from './ScreenYourDetails';
import { ScreenDocumentChecklist } from './ScreenDocumentChecklist';
import { ScreenCaptureUpload } from './ScreenCaptureUpload';
import { ScreenPreviewCheck } from './ScreenPreviewCheck';
import { ScreenReviewSubmit } from './ScreenReviewSubmit';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';

interface ApplicantFlowContainerProps {
  token?: string;
  initialStep?: number;
}

export const ApplicantFlowContainer: React.FC<ApplicantFlowContainerProps> = ({
  token = 'tok_adaeze_okafor_001',
  initialStep = 1,
}) => {
  const [currentStep, setCurrentStep] = useState<number>(initialStep);
  const [isSubmitted, setIsSubmitted] = useState<boolean>(false);
  const [submissionResult, setSubmissionResult] = useState<{
    status: string;
    id: string;
  } | null>(null);

  const [applicantData, setApplicantData] = useState({
    fullName: 'Adaeze Okafor',
    phoneNumber: '+234 803 456 7890',
    plateNumber: 'ABC-123DE',
    partnerName: 'Wheelers',
  });

  const STEPS = [
    { step: 1, label: '1 · Welcome' },
    { step: 2, label: '2 · Details' },
    { step: 3, label: '3 · Checklist' },
    { step: 4, label: '4 · Upload' },
    { step: 5, label: '5 · Preview' },
    { step: 6, label: '6 · Review' },
  ];

  return (
    <div className="min-h-screen bg-slate-100/60 sm:py-8 flex flex-col items-center justify-start font-sans">
      {/* Top Screen Selector / Step Nav */}
      <div className="w-full max-w-[430px] px-3 py-2 flex items-center justify-between text-xs text-slate-500 mb-2 overflow-x-auto">
        <div className="flex items-center gap-1 bg-white p-1 rounded-full border border-slate-200 shadow-xs shrink-0">
          {STEPS.map(({ step, label }) => (
            <button
              key={step}
              onClick={() => {
                setIsSubmitted(false);
                setCurrentStep(step);
              }}
              className={`px-2 py-0.5 rounded-full transition-all text-[11px] font-medium whitespace-nowrap ${
                currentStep === step && !isSubmitted
                  ? 'bg-[#075E57] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {currentStep > 1 && !isSubmitted && (
          <button
            onClick={() => setCurrentStep((prev) => Math.max(1, prev - 1))}
            className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-slate-200 text-slate-600 hover:text-slate-900 text-[11px] font-medium transition-colors shrink-0 ml-2"
          >
            <ArrowLeft className="w-3 h-3" />
            <span>Back</span>
          </button>
        )}
      </div>

      {/* Main Mobile Screen Viewport (414px - 430px) */}
      <div className="w-full max-w-[430px] min-h-[880px] bg-white sm:rounded-[28px] sm:shadow-xl sm:border sm:border-slate-200/90 flex flex-col overflow-hidden relative">
        {/* Figma Header */}
        <OrbHeader partnerName={applicantData.partnerName} />

        {/* Success View if Submitted */}
        {isSubmitted ? (
          <div className="flex flex-col flex-1 justify-center items-center px-6 py-12 text-center space-y-4">
            <div className={`w-16 h-16 rounded-full flex items-center justify-center ${
              submissionResult?.status === 'cleared'
                ? 'bg-[#ECFDF5] text-[#065F46]'
                : 'bg-blue-50 text-blue-700'
            }`}>
              <CheckCircle2 className="w-9 h-9" />
            </div>

            <h2 className="text-2xl font-bold text-slate-900">
              {submissionResult?.status === 'cleared'
                ? 'Application Cleared!'
                : 'Application Submitted!'}
            </h2>

            <p className="text-sm text-slate-600 max-w-xs leading-relaxed">
              {submissionResult?.status === 'cleared'
                ? `All automated checks passed. You are verified and ready to drive for ${applicantData.partnerName}.`
                : `Your documents have been encrypted and sent to ${applicantData.partnerName} for staff review.`}
            </p>

            {submissionResult?.id && (
              <p className="text-xs font-mono text-slate-400 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-100">
                Reference ID: {submissionResult.id}
              </p>
            )}

            <div className="pt-4 w-full space-y-2">
              {submissionResult?.id && (
                <a
                  href={`/review/${submissionResult.id}`}
                  className="block w-full py-3 px-4 rounded-xl bg-[#075E57] hover:bg-[#054843] text-white font-medium text-xs text-center transition-colors shadow-sm"
                >
                  Open in Staff Review Queue →
                </a>
              )}

              <button
                onClick={() => {
                  setIsSubmitted(false);
                  setCurrentStep(1);
                }}
                className="text-xs text-slate-500 hover:text-slate-700 font-medium pt-2 block mx-auto"
              >
                Restart Demo Flow
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Screen 1: Welcome */}
            {currentStep === 1 && (
              <ScreenWelcome
                partnerName={applicantData.partnerName}
                onStart={() => setCurrentStep(2)}
              />
            )}

            {/* Screen 2: Your details */}
            {currentStep === 2 && (
              <ScreenYourDetails
                partnerName={applicantData.partnerName}
                initialName={applicantData.fullName}
                initialPhone={applicantData.phoneNumber}
                onContinue={(details) => {
                  setApplicantData((prev) => ({
                    ...prev,
                    fullName: details.fullName,
                    phoneNumber: details.phoneNumber,
                  }));
                  setCurrentStep(3);
                }}
              />
            )}

            {/* Screen 3: Document checklist */}
            {currentStep === 3 && (
              <ScreenDocumentChecklist
                applicantName={applicantData.fullName}
                plateNumber={applicantData.plateNumber}
                onPrimaryAction={() => setCurrentStep(4)}
                onSelectDocument={(id) => {
                  if (id === 'hackney_permit' || id === 'drivers_licence') {
                    setCurrentStep(4);
                  }
                }}
              />
            )}

            {/* Screen 4: Hackney permit upload */}
            {currentStep === 4 && (
              <ScreenCaptureUpload
                documentName="Hackney permit"
                applicantName={applicantData.fullName.toUpperCase()}
                token={token}
                documentType="hackney_permit"
                onUploadComplete={() => setCurrentStep(5)}
              />
            )}

            {/* Screen 5: Preview & check (Clear vs Blurry) */}
            {currentStep === 5 && (
              <ScreenPreviewCheck
                onUsePhoto={() => setCurrentStep(6)}
                onRetake={() => setCurrentStep(4)}
              />
            )}

            {/* Screen 6: Review & submit */}
            {currentStep === 6 && (
              <ScreenReviewSubmit
                applicantName={applicantData.fullName}
                phoneNumber={applicantData.phoneNumber}
                partnerName={applicantData.partnerName}
                token={token}
                onEditDetails={() => setCurrentStep(2)}
                onSubmit={(result) => {
                  if (result) {
                    setSubmissionResult(result);
                  }
                  setIsSubmitted(true);
                }}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
};
