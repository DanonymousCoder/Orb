import type { ApplicationStatus, RiskLevel } from './status.js';
import type { Document } from './document.js';
import type { CheckResult } from './check.js';
import type { AuditEvent } from './audit.js';

export interface Applicant {
  id: string;
  fullName: string;
  phoneNumber: string;
  email?: string;
  vehiclePlateNumber?: string;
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
  reviewedBy?: string;
  reviewedAt?: string;
  reviewDurationMinutes?: number;
  reviewerMinutes?: number;
  turnaroundMinutes?: number;
}
