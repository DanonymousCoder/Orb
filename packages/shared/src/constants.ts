import type { ApplicationStatus, RiskLevel } from './types/status.js';
import type { DocumentType } from './types/document.js';

export const APPLICATION_STATUSES: readonly ApplicationStatus[] = [
  'draft',
  'submitted',
  'needs_fix',
  'in_review',
  'precheck_passed',
  'cleared',
  'rejected',
] as const;

export const DOCUMENT_TYPES: readonly DocumentType[] = [
  'drivers_licence',
  'hackney_permit',
  'vio_certificate',
  'vehicle_papers',
  'proof_of_ownership',
  'receipt',
  'selfie',
  'national_id',
] as const;

export const RISK_LEVELS: readonly RiskLevel[] = ['low', 'medium', 'high'] as const;

export const DOCUMENT_TYPE_LABELS: Record<DocumentType, string> = {
  drivers_licence: "Driver's Licence",
  hackney_permit: 'Hackney Permit',
  vio_certificate: 'VIO Road Worthiness Certificate',
  vehicle_papers: 'Vehicle Papers',
  proof_of_ownership: 'Proof of Ownership',
  receipt: 'Payment Receipt',
  selfie: 'Live Selfie Photo',
  national_id: 'National Identity Card (NIN)',
};

export const STATUS_LABELS: Record<ApplicationStatus, string> = {
  draft: 'Draft',
  submitted: 'Submitted',
  needs_fix: 'Needs Fix',
  in_review: 'In Review',
  precheck_passed: 'Pre-check passed: ready to approve',
  cleared: 'Cleared',
  rejected: 'Rejected',
};
