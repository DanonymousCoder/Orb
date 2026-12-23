import type { ApplicationStatus, RiskLevel } from './status.js';
import type { Document, DocumentType } from './document.js';
import type { CheckResult } from './check.js';
import type { AuditEvent } from './audit.js';

export interface Applicant {
  id: string;
  fullName: string;
  phoneNumber: string;
  email?: string;
  vehiclePlateNumber?: string;
  /** True when the applicant supplied the plate (staff left it blank), so they may correct it. */
  plateProvidedByApplicant?: boolean;
  vehicleMake?: string;
  vehicleYear?: string;
  city?: string;
  /** When the applicant accepted the privacy notice named by consentNoticeVersion. */
  consentedAt?: string;
  /** The PRIVACY_NOTICE_VERSION the applicant accepted. */
  consentNoticeVersion?: string;
  /** SHA-256 of the exact notice text accepted, business name included ("sha256:<hex>"). */
  consentNoticeFingerprint?: string;
}

export interface Application {
  id: string;
  token: string;
  tokenExpiresAt?: string;
  businessId: 'wheelers' | 'bux' | string;
  applicant: Applicant;
  status: ApplicationStatus;
  riskLevel: RiskLevel;
  documents: Document[];
  checkResults: CheckResult[];
  auditLog: AuditEvent[];
  createdAt: string;
  updatedAt: string;
  decisionNote?: string;
  /** Document types the reviewer asked to be uploaded again (status needs_fix). */
  requestedDocuments?: DocumentType[];
  /** Ids of the documents that existed when the fix was requested. */
  documentIdsAtFixRequest?: string[];
  reviewedBy?: string;
  reviewedAt?: string;
  reviewDurationMinutes?: number;
  reviewerMinutes?: number;
  turnaroundMinutes?: number;
}
