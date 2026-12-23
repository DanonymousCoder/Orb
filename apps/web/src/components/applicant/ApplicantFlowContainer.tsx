'use client';

import React, { useState } from 'react';
import { OrbHeader } from '@/components/OrbHeader';
import { ScreenWelcome } from './ScreenWelcome';
import { ScreenYourDetails } from './ScreenYourDetails';
import { ScreenDocumentChecklist } from './ScreenDocumentChecklist';
import { ScreenCaptureUpload } from './ScreenCaptureUpload';
import { ScreenPreviewCheck } from './ScreenPreviewCheck';
import { ScreenReviewSubmit, type ReviewSubmitDocument } from './ScreenReviewSubmit';
import { AlertTriangle, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { loadBusinessConfig } from '@orb/config';
import type { DocumentType } from '@orb/shared';
import { ApiError, orbApiClient, type ApplicantInvite } from '@/lib/api-client';

interface ApplicantFlowContainerProps {
  token: string;
  invite: ApplicantInvite;
}

export const ApplicantFlowContainer: React.FC<ApplicantFlowContainerProps> = ({
  token,
  invite,
}) => {
  const config = loadBusinessConfig(invite.businessId);
  const needsFix = invite.status === 'needs_fix';
  // Shown exactly as the API sent it, so the version accepted is the one it checks
  const { notice } = invite.consent;
  const [noticeAccepted, setNoticeAccepted] = useState(invite.consent.accepted);
  // A returning applicant with a fix request goes straight to the checklist,
  // unless the privacy notice changed since they accepted it
  const firstStep = needsFix && noticeAccepted ? 3 : 1;
  const [currentStep, setCurrentStep] = useState<number>(firstStep);
  const [furthestStep, setFurthestStep] = useState<number>(firstStep);
  const [isSubmitted, setIsSubmitted] = useState<boolean>(false);
  const [submissionResult, setSubmissionResult] = useState<{
    status: string;
    id: string;
  } | null>(null);

  const goToStep = (step: number) => {
    setCurrentStep(step);
    setFurthestStep((furthest) => Math.max(furthest, step));
  };

  // Applicant details start from the staff invite and anything saved earlier
  const [applicantData, setApplicantData] = useState({
    fullName: invite.applicant.fullName,
    phoneNumber: invite.applicant.phoneNumber || '',
    plateNumber: invite.applicant.vehiclePlateNumber || '',
    make: invite.applicant.vehicleMake || '',
    year: invite.applicant.vehicleYear || '',
    city: invite.applicant.city || '',
  });

  // Document types the reviewer asked for that have not been replaced yet
  const [pendingFixes, setPendingFixes] = useState<DocumentType[]>(() =>
    invite.requestedDocuments.filter((type) => !invite.replacedDocuments.includes(type)),
  );

  // Uploaded documents state (maps document type to uploaded metadata)
  const [uploadedDocs, setUploadedDocs] = useState<
    Record<string, { id: string; fileName: string; previewUrl?: string }>
  >(() => {
    const initial: Record<string, { id: string; fileName: string; previewUrl?: string }> = {};
    for (const d of invite.documents) {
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
      status: pendingFixes.includes(rule.type as DocumentType)
        ? ('needs_fix' as const)
        : uploaded
          ? ('uploaded' as const)
          : ('not_started' as const),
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
  const allRequiredDone =
    completedRequiredCount === requiredDocs.length && pendingFixes.length === 0;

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
              onClick={() => setCurrentStep(step)}
              disabled={isSubmitted || step > furthestStep}
              className={`px-2 py-0.5 rounded-full transition-all text-[11px] font-medium whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed ${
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

        {needsFix && !isSubmitted && (
          <div className="mx-6 mt-4 p-4 rounded-[12px] bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] text-[13px] space-y-1.5">
            <p className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{config.displayName} asked you to fix something</span>
            </p>
            {invite.decisionNote && <p className="whitespace-pre-line">{invite.decisionNote}</p>}
            {pendingFixes.length > 0 && (
              <p className="font-medium">
                Upload again:{' '}
                {checklistDocuments
                  .filter((d) => d.status === 'needs_fix')
                  .map((d) => d.label)
                  .join(', ')}
              </p>
            )}
          </div>
        )}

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
                : 'Application Submitted!'}
            </h2>

            <p className="text-sm text-slate-600 max-w-xs leading-relaxed">
              {submissionResult?.status === 'precheck_passed'
                ? `All pre-checks passed. Your application is queued for final staff approval.`
                : `Your documents have been sent to ${config.displayName} for staff review.`}
            </p>

            {submissionResult?.id && (
              <p className="text-xs font-mono text-slate-400 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-100">
                Reference ID: {submissionResult.id}
              </p>
            )}
          </div>
        ) : (
          <>
            {/* Screen 1: Welcome */}
            {currentStep === 1 && (
              <ScreenWelcome
                partnerName={config.displayName}
                requiredDocuments={config.requiredDocuments}
                notice={notice}
                noticeAccepted={noticeAccepted}
                noticeUpdated={invite.consent.updatedSinceAccepted}
                onStart={async () => {
                  if (!noticeAccepted) {
                    try {
                      await orbApiClient.acceptPrivacyNotice(token, {
                        noticeVersion: invite.consent.noticeVersion,
                        noticeFingerprint: invite.consent.noticeFingerprint,
                      });
                    } catch (err) {
                      // The notice changed after this page loaded: show the new one
                      if (err instanceof ApiError && err.status === 409) window.location.reload();
                      throw err;
                    }
                    setNoticeAccepted(true);
                  }
                  goToStep(needsFix ? 3 : 2);
                }}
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
                nameLocked={Boolean(invite.applicant.fullName)}
                plateLocked={invite.applicant.plateLocked}
                onContinue={async (details) => {
                  await orbApiClient.saveApplicantDetails(token, {
                    phoneNumber: details.phoneNumber,
                    vehiclePlateNumber: details.plateNumber,
                    vehicleMake: details.vehicleMake,
                    vehicleYear: details.vehicleYear,
                    city: details.city,
                  });
                  setApplicantData((prev) => ({
                    ...prev,
                    phoneNumber: details.phoneNumber,
                    plateNumber: details.plateNumber || '',
                    make: details.vehicleMake || '',
                    year: details.vehicleYear || '',
                    city: details.city || '',
                  }));
                  goToStep(3);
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
                  goToStep(4);
                }}
                onPrimaryAction={() => {
                  if (allRequiredDone) {
                    goToStep(6);
                  } else {
                    const firstUnfinished =
                      requiredDocs.find((d) => d.status !== 'uploaded') || requiredDocs[0];
                    if (firstUnfinished) {
                      setActiveDocType(firstUnfinished.type as DocumentType);
                    }
                    goToStep(4);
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
                    setPendingFixes((prev) => prev.filter((t) => t !== activeDocRule.type));
                    setUploadedDocs((prev) => ({
                      ...prev,
                      [activeDocRule.type]: {
                        id: `doc-${Date.now()}`,
                        fileName: result.fileName,
                        previewUrl: result.previewBase64,
                      },
                    }));
                  }
                  goToStep(5);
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
                    goToStep(6);
                  } else {
                    goToStep(3);
                  }
                }}
                onRetake={() => goToStep(4)}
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
