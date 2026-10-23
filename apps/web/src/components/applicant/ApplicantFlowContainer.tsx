'use client';

import React, { useState } from 'react';
import { OrbHeader } from '@/components/OrbHeader';
import { ScreenWelcome } from './ScreenWelcome';
import { ScreenYourDetails } from './ScreenYourDetails';
import { ScreenDocumentChecklist } from './ScreenDocumentChecklist';
import { ScreenCaptureUpload } from './ScreenCaptureUpload';
import { ScreenPreviewCheck } from './ScreenPreviewCheck';
import { ScreenReviewSubmit, type ReviewSubmitDocument } from './ScreenReviewSubmit';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { loadBusinessConfig } from '@orb/config';
import type { DocumentType } from '@orb/shared';

interface ApplicantFlowContainerProps {
  token?: string;
  initialStep?: number;
  businessId?: string;
  initialApplicant?: {
    fullName?: string;
    phoneNumber?: string;
    vehiclePlateNumber?: string;
  };
  initialDocuments?: Array<{
    id: string;
    type: string;
    fileName: string;
  }>;
}

export const ApplicantFlowContainer: React.FC<ApplicantFlowContainerProps> = ({
  token = '',
  initialStep = 1,
  businessId = 'wheelers',
  initialApplicant,
  initialDocuments = [],
}) => {
  const config = loadBusinessConfig(businessId || 'wheelers');
  const [currentStep, setCurrentStep] = useState<number>(initialStep);
  const [isSubmitted, setIsSubmitted] = useState<boolean>(false);
  const [submissionResult, setSubmissionResult] = useState<{
    status: string;
    id: string;
  } | null>(null);

  // Applicant details start empty or from staff invite only
  const [applicantData, setApplicantData] = useState({
    fullName: initialApplicant?.fullName || '',
    phoneNumber: initialApplicant?.phoneNumber || '',
    plateNumber: initialApplicant?.vehiclePlateNumber || '',
    make: '',
    year: '',
    city: '',
    partnerName: config.displayName,
  });

  // Uploaded documents state (maps document type to uploaded metadata)
  const [uploadedDocs, setUploadedDocs] = useState<
    Record<string, { id: string; fileName: string; previewUrl?: string }>
  >(() => {
    const initial: Record<string, { id: string; fileName: string; previewUrl?: string }> = {};
    for (const d of initialDocuments) {
      initial[d.type] = { id: d.id, fileName: d.fileName };
    }
    return initial;
  });

  // Track the document currently selected for upload/preview
  const [activeDocType, setActiveDocType] = useState<DocumentType>(
    (config.requiredDocuments[0]?.type as DocumentType) || 'drivers_licence',
  );

  const activeDocRule =
    config.requiredDocuments.find((d) => d.type === activeDocType) || config.requiredDocuments[0];

  // Document checklist items driven by active business config
  const checklistDocuments = config.requiredDocuments.map((rule) => {
    const uploaded = uploadedDocs[rule.type];
    const iconType =
      rule.type === 'drivers_licence'
        ? 'credit_card'
        : rule.type === 'hackney_permit'
          ? 'file_badge'
          : rule.type === 'vio_certificate'
            ? 'clipboard_check'
            : rule.type === 'receipt'
              ? 'receipt'
              : 'files';

    return {
      id: rule.type,
      type: rule.type,
      title: rule.label,
      label: rule.label,
      required: rule.required,
      status: uploaded ? ('uploaded' as const) : ('not_started' as const),
      iconType,
      fileName: uploaded?.fileName,
      previewUrl: uploaded?.previewUrl,
    };
  });

  const reviewDocuments: ReviewSubmitDocument[] = checklistDocuments.map((d) => ({
    type: d.type,
    label: d.label,
    status: d.status,
    required: d.required,
    fileName: d.fileName,
  }));

  const requiredDocs = checklistDocuments.filter((d) => d.required);
  const completedRequiredCount = requiredDocs.filter((d) => d.status === 'uploaded').length;
  const allRequiredDone = completedRequiredCount === requiredDocs.length;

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
        <OrbHeader partnerName={config.displayName} />

        {/* Success View if Submitted */}
        {isSubmitted ? (
          <div className="flex flex-col flex-1 justify-center items-center px-6 py-12 text-center space-y-4">
            <div
              className={`w-16 h-16 rounded-full flex items-center justify-center ${
                submissionResult?.status === 'precheck_passed' || submissionResult?.status === 'cleared'
                  ? 'bg-[#ECFDF5] text-[#065F46]'
                  : 'bg-blue-50 text-blue-700'
              }`}
            >
              <CheckCircle2 className="w-9 h-9" />
            </div>

            <h2 className="text-2xl font-bold text-slate-900">
              {submissionResult?.status === 'precheck_passed'
                ? 'Pre-check Passed!'
                : submissionResult?.status === 'cleared'
                  ? 'Application Cleared!'
                  : 'Application Submitted!'}
            </h2>

            <p className="text-sm text-slate-600 max-w-xs leading-relaxed">
              {submissionResult?.status === 'precheck_passed'
                ? `All pre-checks passed cleanly. Your application is queued for final staff approval.`
                : submissionResult?.status === 'cleared'
                  ? `All checks passed. You are verified and ready to drive for ${config.displayName}.`
                  : `Your documents have been encrypted and sent to ${config.displayName} for staff review.`}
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
                Start Over
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Screen 1: Welcome */}
            {currentStep === 1 && (
              <ScreenWelcome
                partnerName={config.displayName}
                onStart={() => setCurrentStep(2)}
              />
            )}

            {/* Screen 2: Your details */}
            {currentStep === 2 && (
              <ScreenYourDetails
                partnerName={config.displayName}
                initialName={applicantData.fullName}
                initialPhone={applicantData.phoneNumber}
                initialPlate={applicantData.plateNumber}
                initialMake={applicantData.make}
                initialYear={applicantData.year}
                initialCity={applicantData.city}
                onContinue={(details) => {
                  setApplicantData((prev) => ({
                    ...prev,
                    fullName: details.fullName,
                    phoneNumber: details.phoneNumber,
                    plateNumber: details.plateNumber || '',
                    make: details.vehicleMake || '',
                    year: details.vehicleYear || '',
                    city: details.city || '',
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
                documents={checklistDocuments}
                onSelectDocument={(id) => {
                  setActiveDocType(id as DocumentType);
                  setCurrentStep(4);
                }}
                onPrimaryAction={() => {
                  if (allRequiredDone) {
                    setCurrentStep(6);
                  } else {
                    const firstUnfinished =
                      requiredDocs.find((d) => d.status !== 'uploaded') || requiredDocs[0];
                    if (firstUnfinished) {
                      setActiveDocType(firstUnfinished.type as DocumentType);
                    }
                    setCurrentStep(4);
                  }
                }}
              />
            )}

            {/* Screen 4: Capture/Upload active document */}
            {currentStep === 4 && (
              <ScreenCaptureUpload
                documentName={activeDocRule.label}
                applicantName={applicantData.fullName.toUpperCase()}
                token={token}
                documentType={activeDocRule.type}
                onUploadComplete={(result) => {
                  if (result) {
                    setUploadedDocs((prev) => ({
                      ...prev,
                      [activeDocRule.type]: {
                        id: `doc-${Date.now()}`,
                        fileName: result.fileName,
                        previewUrl: result.previewBase64,
                      },
                    }));
                  }
                  setCurrentStep(5);
                }}
              />
            )}

            {/* Screen 5: Preview & check */}
            {currentStep === 5 && (
              <ScreenPreviewCheck
                documentName={activeDocRule.label}
                fileName={uploadedDocs[activeDocRule.type]?.fileName || 'document.jpg'}
                previewUrl={uploadedDocs[activeDocRule.type]?.previewUrl}
                completedCount={checklistDocuments.filter((d) => d.status === 'uploaded').length}
                totalCount={checklistDocuments.length}
                onUsePhoto={() => {
                  if (allRequiredDone) {
                    setCurrentStep(6);
                  } else {
                    setCurrentStep(3);
                  }
                }}
                onRetake={() => setCurrentStep(4)}
              />
            )}

            {/* Screen 6: Review & submit */}
            {currentStep === 6 && (
              <ScreenReviewSubmit
                applicantName={applicantData.fullName}
                phoneNumber={applicantData.phoneNumber}
                partnerName={config.displayName}
                vehicleDetails={
                  applicantData.make
                    ? `${applicantData.make} ${applicantData.year}`.trim()
                    : applicantData.plateNumber
                      ? `Vehicle (${applicantData.plateNumber})`
                      : ''
                }
                plateAndState={
                  applicantData.plateNumber
                    ? `${applicantData.plateNumber}${applicantData.city ? ` · ${applicantData.city}` : ''}`
                    : ''
                }
                token={token}
                documents={reviewDocuments}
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
