import crypto from 'node:crypto';
import type { FastifyPluginAsync, FastifyRequest, FastifyReply } from 'fastify';
import {
  DOCUMENT_TYPES,
  DOCUMENT_TYPE_LABELS,
  PRIVACY_NOTICE_VERSION,
  staffAccess,
  type Application,
  type ApplicationStatus,
  type DocumentType,
  type Document,
  type AuditEvent,
  type StaffUser,
} from '@orb/shared';
import { loadBusinessConfig } from '@orb/config';
import type { PreviouslySeenHashRecord } from '@orb/rules';
import {
  buildStoragePath,
  createDocumentId,
  decodeDocumentPayload,
  detectImageType,
  DocumentContentError,
  type ImageMimeType,
} from '../documents/content.js';
import { fingerprintImage, type Fingerprint } from '../documents/fingerprint.js';
import { extractFields, ExtractionError, normalizeDateValue } from '../extraction/gemini.js';
import { getKycProvider } from '../providers/kyc.stub.js';
import { getObjectStorage, StorageError } from '../providers/storage.js';
import { decideOutcome, findMissingDocuments, runVerification } from '../orchestration/index.js';
import { canAccessBusiness, extractAndVerifySession } from '../auth/session.js';
import { SnapshotPersistence } from '../state/persistence.js';
import { driverSafeReason } from '../services/driver-reasons.js';
import { createRateLimiter } from '../auth/rate-limit.js';
import { draftFixMessage } from '../services/draft-fix.js';
import { noticeForBusiness } from '../consent/notice.js';

const validateRateLimiter = createRateLimiter({
  name: 'applicant-validate',
  envVarMax: 'RATE_LIMIT_VALIDATE_MAX',
  envVarWindowMs: 'RATE_LIMIT_VALIDATE_WINDOW_MS',
  windowMs: 60 * 1000,
  max: 60,
  message: 'Too many verification requests. Please wait a moment and try again.',
});

const documentsRateLimiter = createRateLimiter({
  name: 'applicant-documents',
  envVarMax: 'RATE_LIMIT_DOCUMENTS_MAX',
  envVarWindowMs: 'RATE_LIMIT_DOCUMENTS_WINDOW_MS',
  windowMs: 60 * 1000,
  max: 30,
  message: 'Too many document uploads. Please wait a moment and try again.',
});

const consentRateLimiter = createRateLimiter({
  name: 'applicant-consent',
  envVarMax: 'RATE_LIMIT_CONSENT_MAX',
  envVarWindowMs: 'RATE_LIMIT_CONSENT_WINDOW_MS',
  windowMs: 60 * 1000,
  max: 15,
  message: 'Too many attempts to accept the privacy notice. Please wait a moment and try again.',
});

const submitRateLimiter = createRateLimiter({
  name: 'applicant-submit',
  envVarMax: 'RATE_LIMIT_SUBMIT_MAX',
  envVarWindowMs: 'RATE_LIMIT_SUBMIT_WINDOW_MS',
  windowMs: 60 * 1000,
  max: 15,
  message: 'Too many submission requests. Please wait a moment and try again.',
});

// Applications are served from memory; see persistence below for surviving restarts
const applicationStore: Map<string, Application> = new Map();

let persistence: SnapshotPersistence | undefined;

function getPersistence(): SnapshotPersistence | undefined {
  const storage = getObjectStorage();
  if (storage.mode === 'memory') return undefined;
  persistence ??= new SnapshotPersistence(storage, () => Array.from(applicationStore.values()));
  return persistence;
}

/** Restores saved applications. Call once, before the server starts listening. */
export async function loadApplications(): Promise<number> {
  const saved = await getPersistence()?.load();
  for (const app of saved ?? []) {
    applicationStore.set(app.id, app);
  }
  return applicationStore.size;
}

/**
 * Test helper: seed fixture applications for tests only. Never used at runtime.
 */
export function seedTestApplications(apps: Application[]): void {
  applicationStore.clear();
  for (const app of apps) {
    applicationStore.set(app.id, { ...app });
  }
}

/**
 * Wipes all applications and clears storage documents.
 */
export async function resetData(): Promise<{ applicationsCleared: number }> {
  const count = applicationStore.size;
  applicationStore.clear();
  const storage = getObjectStorage();
  const storageWithClear = storage as unknown as { clear?: () => void | Promise<void> };
  if (typeof storageWithClear.clear === 'function') {
    await storageWithClear.clear();
  }
  return { applicationsCleared: count };
}

// Statuses from which an applicant may (re)submit for verification
const SUBMITTABLE_STATUSES: ApplicationStatus[] = ['draft', 'submitted', 'needs_fix'];

type Decision = 'cleared' | 'needs_fix' | 'rejected';

/** Decisions a reviewer may record from each status. Anything absent is final or not yet submitted. */
const ALLOWED_DECISIONS: Partial<Record<ApplicationStatus, Decision[]>> = {
  in_review: ['cleared', 'needs_fix', 'rejected'],
  precheck_passed: ['cleared', 'needs_fix', 'rejected'],
  needs_fix: ['rejected'],
};

const LINK_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_NOTE_LENGTH = 2000;
const MAX_FIELD_LENGTH = 300;
const MAX_DETAIL_LENGTH = 100;
const MAX_NAME_LENGTH = 120;
const MAX_PHONE_LENGTH = 40;
const MAX_EMAIL_LENGTH = 254;
const MAX_PLATE_LENGTH = 20;
const MAX_FILE_NAME_LENGTH = 200;
/** Far more than any retake or fix loop needs; stops one link filling storage. */
const MAX_DOCUMENTS_PER_APPLICATION = 40;
const TOO_MANY_DOCUMENTS = 'This application has reached its upload limit. Please contact the company.';

/** Why a staff-entered applicant field is unusable, or undefined when it is fine. */
function applicantFieldError(body: {
  fullName?: unknown;
  phoneNumber?: unknown;
  email?: unknown;
  vehiclePlateNumber?: unknown;
}): string | undefined {
  const { fullName, phoneNumber, email, vehiclePlateNumber } = body;
  const fits = (value: unknown, max: number): value is string =>
    typeof value === 'string' && value.trim().length <= max;
  if (!fits(fullName, MAX_NAME_LENGTH) || !/\p{L}/u.test(fullName)) {
    return `fullName must be a name of at most ${MAX_NAME_LENGTH} characters`;
  }
  if (!fits(phoneNumber, MAX_PHONE_LENGTH) || !/\d/.test(phoneNumber)) {
    return `phoneNumber must be a phone number of at most ${MAX_PHONE_LENGTH} characters`;
  }
  if (email != null && !fits(email, MAX_EMAIL_LENGTH)) {
    return `email must be text of at most ${MAX_EMAIL_LENGTH} characters`;
  }
  if (vehiclePlateNumber != null && !fits(vehiclePlateNumber, MAX_PLATE_LENGTH)) {
    return `vehiclePlateNumber must be text of at most ${MAX_PLATE_LENGTH} characters`;
  }
  return undefined;
}

function findApplication(idOrToken: string): Application | undefined {
  return (
    applicationStore.get(idOrToken) ||
    Array.from(applicationStore.values()).find((a) => a.token === idOrToken)
  );
}

function isExpired(app: Application): boolean {
  return Boolean(app.tokenExpiresAt && new Date(app.tokenExpiresAt).getTime() < Date.now());
}

function addAudit(
  app: Application,
  type: string,
  actor: string,
  detail: AuditEvent['detail'],
  timestamp = new Date().toISOString(),
): void {
  app.auditLog.push({ type, actor, timestamp, detail });
  app.updatedAt = timestamp;
}

/**
 * True when the applicant accepted, word for word, the notice in force now. Comparing
 * fingerprints rather than version labels also asks again if the business name changes.
 * Pass `served` when the caller already has the notice, to avoid hashing it twice.
 */
function hasCurrentConsent(
  app: Application,
  served: { fingerprint: string } = noticeForBusiness(app.businessId),
): boolean {
  return app.applicant.consentNoticeFingerprint === served.fingerprint;
}

/** What the applicant may learn about their own application. */
function applicantView(app: Application) {
  return { id: app.id, status: app.status };
}

export function findApplicationByToken(token: string): Application | undefined {
  if (!token || typeof token !== 'string') return undefined;
  return Array.from(applicationStore.values()).find((a) => a.token === token);
}

function isSubmittedStatus(status: ApplicationStatus): boolean {
  return (
    status === 'cleared' ||
    status === 'rejected' ||
    status === 'in_review' ||
    status === 'precheck_passed'
  );
}

export function sortApplicationsForReviewQueue(apps: Application[]): Application[] {
  return [...apps].sort((a, b) => {
    const isFlaggedA =
      a.status === 'in_review' ||
      a.status === 'needs_fix' ||
      Boolean(a.checkResults && a.checkResults.some((c) => c.status !== 'pass'));
    const isFlaggedB =
      b.status === 'in_review' ||
      b.status === 'needs_fix' ||
      Boolean(b.checkResults && b.checkResults.some((c) => c.status !== 'pass'));

    const isPrecheckA = a.status === 'precheck_passed';
    const isPrecheckB = b.status === 'precheck_passed';

    const rankA = isFlaggedA ? 0 : isPrecheckA ? 1 : 2;
    const rankB = isFlaggedB ? 0 : isPrecheckB ? 1 : 2;

    if (rankA !== rankB) return rankA - rankB;

    const timeA = new Date(a.createdAt || 0).getTime();
    const timeB = new Date(b.createdAt || 0).getTime();
    return timeB - timeA;
  });
}

// Document hashes from every other application, for cross-applicant reuse detection
function collectPriorHashes(excludeApplicationId: string): PreviouslySeenHashRecord[] {
  return Array.from(applicationStore.values())
    .filter((a) => a.id !== excludeApplicationId)
    .flatMap((a) =>
      a.documents.flatMap((d) =>
        d.perceptualHash || d.contentHash
          ? [
              {
                hash: d.perceptualHash ?? '',
                contentHash: d.contentHash,
                applicationId: a.id,
                documentId: d.id,
                documentType: d.type,
              },
            ]
          : [],
      ),
    );
}

const DOCUMENT_TYPE_SET = new Set<string>(DOCUMENT_TYPES);

function isDocumentType(value: string): value is DocumentType {
  return DOCUMENT_TYPE_SET.has(value);
}

export const applicationRoutes: FastifyPluginAsync = async (fastify) => {
  const kycProvider = getKycProvider();
  const storage = getObjectStorage();

  // Save after every request that may have changed an application, before replying,
  // so a success response means the change is stored
  const saved = new WeakSet<FastifyRequest>();
  fastify.addHook('preSerialization', async (req, _reply, payload) => {
    if (req.method !== 'GET' && !saved.has(req)) {
      saved.add(req);
      await getPersistence()?.save();
    }
    return payload;
  });

  /** The signed-in reviewer, or undefined after replying 401. */
  function requireStaff(
    req: FastifyRequest,
    reply: FastifyReply,
    message = 'Valid staff session required',
  ): StaffUser | undefined {
    const session = extractAndVerifySession(req);
    if (!session) reply.unauthorized(message);
    return session ?? undefined;
  }

  /** A reviewer allowed to change things, or undefined after replying 401 or 403. */
  function requireReviewer(
    req: FastifyRequest,
    reply: FastifyReply,
    message?: string,
  ): StaffUser | undefined {
    const staff = requireStaff(req, reply, message);
    if (staff && staffAccess(staff.role) === 'read') {
      reply.forbidden('Your role can view applications but not change them');
      return undefined;
    }
    return staff;
  }

  /** An application the reviewer may access, or undefined after replying 404. */
  function staffApplication(
    reply: FastifyReply,
    staff: StaffUser,
    id: string,
  ): Application | undefined {
    const app = findApplication(id);
    if (!app || !canAccessBusiness(staff, app.businessId)) {
      reply.notFound(`Application "${id}" not found`);
      return undefined;
    }
    return app;
  }

  /** The application behind an applicant link that can still be edited, or undefined after replying. */
  function editableByApplicant(
    reply: FastifyReply,
    token: string,
    unauthorizedMessage: string,
  ): Application | undefined {
    const app = findApplicationByToken(token);
    if (!app) {
      reply.unauthorized(unauthorizedMessage);
      return undefined;
    }
    if (isExpired(app)) {
      reply.status(410).send({ statusCode: 410, error: 'Gone', message: 'Application link has expired' });
      return undefined;
    }
    if (isSubmittedStatus(app.status)) {
      reply.conflict(`Application has already been submitted (status: ${app.status}) and cannot be changed`);
      return undefined;
    }
    return app;
  }

  /**
   * Replies 428 unless the applicant accepted the current privacy notice. Nothing an
   * applicant sends is stored or read until they have.
   */
  function requireConsent(reply: FastifyReply, app: Application): boolean {
    if (hasCurrentConsent(app)) return true;
    reply.status(428).send({
      statusCode: 428,
      error: 'Precondition Required',
      message: 'Please read and accept the privacy notice before continuing.',
      noticeVersion: PRIVACY_NOTICE_VERSION,
    });
    return false;
  }

  function visibleApplications(staff: StaffUser): Application[] {
    return Array.from(applicationStore.values()).filter((a) =>
      canAccessBusiness(staff, a.businessId),
    );
  }

  // GET /apply/validate/:token - validate applicant onboarding token (rate limited)
  fastify.get<{
    Params: { token: string };
  }>('/apply/validate/:token', { preHandler: [validateRateLimiter] }, async (req, reply) => {
    const app = findApplicationByToken(req.params.token);

    if (!app) {
      return reply.status(404).send({
        statusCode: 404,
        error: 'Not Found',
        message: 'Application token is invalid or does not exist',
      });
    }

    if (isExpired(app)) {
      return reply.status(410).send({
        statusCode: 410,
        error: 'Gone',
        message: 'Application link has expired. Please request a new invite.',
      });
    }

    if (isSubmittedStatus(app.status)) {
      return reply.status(409).send({
        statusCode: 409,
        error: 'Conflict',
        message: `Application has already been submitted (status: ${app.status}).`,
      });
    }

    const needsFix = app.status === 'needs_fix';
    const { applicant } = app;
    const served = noticeForBusiness(app.businessId);
    const accepted = hasCurrentConsent(app, served);

    return {
      valid: true,
      applicationId: app.id,
      businessId: app.businessId,
      status: app.status,
      decisionNote: needsFix ? app.decisionNote : undefined,
      requestedDocuments: needsFix ? (app.requestedDocuments ?? []) : [],
      // Requested documents already replaced since the fix request
      replacedDocuments: needsFix ? replacedDocumentTypes(app) : [],
      documents: app.documents.map((d) => ({ id: d.id, type: d.type, fileName: d.fileName })),
      applicant: {
        fullName: applicant.fullName,
        phoneNumber: applicant.phoneNumber,
        vehiclePlateNumber: applicant.vehiclePlateNumber,
        plateLocked: Boolean(applicant.vehiclePlateNumber) && !applicant.plateProvidedByApplicant,
        vehicleMake: applicant.vehicleMake,
        vehicleYear: applicant.vehicleYear,
        city: applicant.city,
      },
      expiresAt: app.tokenExpiresAt,
      // The notice is sent from here, not bundled in the web app, so the text an
      // applicant accepts is always the version this API checks, even mid-deploy
      consent: {
        noticeVersion: PRIVACY_NOTICE_VERSION,
        // Sent back on acceptance, so the record names the exact text the applicant saw
        noticeFingerprint: served.fingerprint,
        accepted,
        // They agreed to an earlier version (or, before versions, to the old details-screen
        // checkbox), so the welcome screen says why it asks again
        updatedSinceAccepted: Boolean(applicant.consentedAt) && !accepted,
        notice: served.notice,
      },
    };
  });

  // POST /applications/:token/consent - applicant accepts the privacy notice they were shown.
  // The version and fingerprint must match the notice in force, so nobody is held to text
  // they did not see, and the record proves which text that was.
  fastify.post<{
    Params: { id: string };
    Body: { noticeVersion?: unknown; noticeFingerprint?: unknown };
  }>('/applications/:id/consent', { preHandler: [consentRateLimiter] }, async (req, reply) => {
    const app = editableByApplicant(reply, req.params.id, 'Valid applicant token required');
    if (!app) return reply;

    const { noticeVersion, noticeFingerprint } = req.body ?? {};
    if (typeof noticeVersion !== 'string' || !noticeVersion) {
      return reply.badRequest('noticeVersion is required');
    }
    if (typeof noticeFingerprint !== 'string' || !noticeFingerprint) {
      return reply.badRequest('noticeFingerprint is required');
    }
    const served = noticeForBusiness(app.businessId);
    if (noticeVersion !== PRIVACY_NOTICE_VERSION || noticeFingerprint !== served.fingerprint) {
      return reply.status(409).send({
        statusCode: 409,
        error: 'Conflict',
        message: 'The privacy notice has changed. Please reload the page and read the new one.',
        noticeVersion: PRIVACY_NOTICE_VERSION,
      });
    }

    if (!hasCurrentConsent(app, served)) {
      const now = new Date().toISOString();
      app.applicant.consentedAt = now;
      app.applicant.consentNoticeVersion = noticeVersion;
      app.applicant.consentNoticeFingerprint = noticeFingerprint;
      addAudit(app, 'CONSENT_ACCEPTED', 'applicant', { noticeVersion, noticeFingerprint }, now);
    }

    return {
      message: 'Privacy notice accepted',
      consent: { noticeVersion, noticeFingerprint, acceptedAt: app.applicant.consentedAt },
      application: applicantView(app),
    };
  });

  // POST /applications/:token/details - applicant confirms contact and vehicle details.
  // The name is not editable: documents are checked against the name staff entered.
  fastify.post<{
    Params: { id: string };
    Body: {
      phoneNumber?: unknown;
      vehiclePlateNumber?: unknown;
      vehicleMake?: unknown;
      vehicleYear?: unknown;
      city?: unknown;
      consent?: unknown;
    };
  }>('/applications/:id/details', { preHandler: [documentsRateLimiter] }, async (req, reply) => {
    const app = editableByApplicant(reply, req.params.id, 'Valid applicant token required');
    if (!app) return reply;

    if (!requireConsent(reply, app)) return reply;

    const body = req.body || {};

    const keys = ['phoneNumber', 'vehiclePlateNumber', 'vehicleMake', 'vehicleYear', 'city'] as const;
    const values: Partial<Record<(typeof keys)[number], string>> = {};
    for (const key of keys) {
      const value = body[key];
      if (value === undefined) continue;
      const max =
        key === 'phoneNumber'
          ? MAX_PHONE_LENGTH
          : key === 'vehiclePlateNumber'
            ? MAX_PLATE_LENGTH
            : MAX_DETAIL_LENGTH;
      if (typeof value !== 'string' || value.trim().length > max) {
        return reply.badRequest(`${key} must be text of at most ${max} characters`);
      }
      if (key === 'phoneNumber' && value.trim() && !/\d/.test(value)) {
        return reply.badRequest('phoneNumber must be a phone number');
      }
      values[key] = value.trim();
    }

    const applicant = app.applicant;
    const changed: string[] = [];
    if (values.phoneNumber && values.phoneNumber !== applicant.phoneNumber) {
      applicant.phoneNumber = values.phoneNumber;
      changed.push('phoneNumber');
    }
    // A plate entered by staff is the reference documents are checked against
    const plateEditable = !applicant.vehiclePlateNumber || applicant.plateProvidedByApplicant;
    if (plateEditable && values.vehiclePlateNumber !== undefined) {
      const plate = values.vehiclePlateNumber.toUpperCase() || undefined;
      if (plate !== applicant.vehiclePlateNumber) {
        applicant.vehiclePlateNumber = plate;
        applicant.plateProvidedByApplicant = Boolean(plate);
        changed.push('vehiclePlateNumber');
      }
    }
    for (const key of ['vehicleMake', 'vehicleYear', 'city'] as const) {
      const value = values[key];
      if (value !== undefined && (value || undefined) !== applicant[key]) {
        applicant[key] = value || undefined;
        changed.push(key);
      }
    }
    addAudit(app, 'APPLICANT_DETAILS_CONFIRMED', 'applicant', { changed });

    return { message: 'Details saved', application: applicantView(app) };
  });

  // POST /admin/reset-data - wipes all applications, documents and audit events in current storage
  fastify.post('/admin/reset-data', async (req, reply) => {
    if (process.env.ENABLE_RESET !== 'true') {
      return reply.notFound();
    }
    const session = extractAndVerifySession(req);
    // Only an administrator with access to every business may wipe everyone's data
    if (!session || staffAccess(session.role) !== 'admin' || session.businessIds?.length) {
      return reply.notFound();
    }
    const result = await resetData();
    return reply.status(200).send({
      success: true,
      message: `Reset complete. Wiped ${result.applicationsCleared} applications and storage documents.`,
      cleared: result.applicationsCleared,
    });
  });

  function listApplications(
    staff: StaffUser,
    filter: { businessId?: string; status?: ApplicationStatus } = {},
  ) {
    const apps = sortApplicationsForReviewQueue(
      visibleApplications(staff).filter(
        (app) =>
          (!filter.businessId || app.businessId === filter.businessId) &&
          (!filter.status || app.status === filter.status),
      ),
    );
    return { total: apps.length, applications: apps, mode: process.env.API_MODE || 'stub' };
  }

  // GET /applications - list all applications with optional filtering (review queue route)
  fastify.get<{
    Querystring: { businessId?: string; status?: ApplicationStatus };
  }>('/applications', async (req, reply) => {
    const staff = requireStaff(req, reply);
    return staff ? listApplications(staff, req.query) : reply;
  });

  fastify.get('/review/applications', async (req, reply) => {
    const staff = requireStaff(req, reply);
    return staff ? listApplications(staff) : reply;
  });

  // GET /applications/:id - get application by ID (staff review route, session required)
  for (const path of ['/applications/:id', '/review/applications/:id']) {
    fastify.get<{ Params: { id: string } }>(path, async (req, reply) => {
      const staff = requireStaff(req, reply, 'Valid staff session required to view application details');
      if (!staff) return reply;
      return staffApplication(reply, staff, req.params.id) ?? reply;
    });
  }

  // GET /applications/:id/documents/:docId/file - stream document image (staff session required)
  fastify.get<{
    Params: { id: string; docId: string };
  }>('/applications/:id/documents/:docId/file', async (req, reply) => {
    const staff = requireStaff(req, reply, 'Valid staff session required to view document file');
    if (!staff) return reply;

    const app = staffApplication(reply, staff, req.params.id);
    if (!app) return reply;

    const doc = app.documents.find((d) => d.id === req.params.docId);
    if (!doc) {
      return reply.notFound(`Document "${req.params.docId}" not found`);
    }

    try {
      const buffer = await storage.get(doc.storagePath);
      const type = detectImageType(buffer);
      reply.header('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      reply.header('Pragma', 'no-cache');
      reply.header('Expires', '0');
      // Uploaded bytes come from outside: never let the browser run them as a page
      reply.header('X-Content-Type-Options', 'nosniff');
      reply.header('Content-Security-Policy', "default-src 'none'; sandbox");
      if (!type) reply.header('Content-Disposition', 'attachment');
      reply.type(type ?? 'application/octet-stream');
      return reply.send(buffer);
    } catch {
      return reply.notFound('Document image file not available in storage');
    }
  });

  // POST /applications - create a new draft application (staff-only route)
  fastify.post<{
    Body: {
      businessId: string;
      fullName: string;
      phoneNumber: string;
      email?: string;
      vehiclePlateNumber?: string;
    };
  }>('/applications', async (req, reply) => {
    const session = requireReviewer(req, reply, 'Valid staff session required to create applications');
    if (!session) return reply;

    const { businessId, fullName, phoneNumber, email, vehiclePlateNumber } = req.body || {};

    if (!businessId || !fullName || !phoneNumber) {
      return reply.badRequest('businessId, fullName, and phoneNumber are required');
    }

    const invalid = applicantFieldError(req.body);
    if (invalid || typeof businessId !== 'string') {
      return reply.badRequest(invalid ?? 'businessId must be text');
    }

    let canonicalBusinessId: string;
    try {
      canonicalBusinessId = loadBusinessConfig(businessId).id;
    } catch (err) {
      return reply.badRequest((err as Error).message);
    }
    if (!canAccessBusiness(session, canonicalBusinessId)) {
      return reply.forbidden('You do not have access to this business');
    }

    const id = `app-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const token = `tok_${crypto.randomBytes(24).toString('base64url')}`;
    const now = new Date().toISOString();

    const newApp: Application = {
      id,
      token,
      tokenExpiresAt: new Date(Date.now() + LINK_LIFETIME_MS).toISOString(),
      businessId: canonicalBusinessId,
      applicant: {
        id: `usr-${crypto.randomUUID()}`,
        fullName: fullName.trim(),
        phoneNumber: phoneNumber.trim(),
        email: email?.trim() || undefined,
        vehiclePlateNumber: vehiclePlateNumber?.trim() || undefined,
      },
      status: 'draft',
      riskLevel: 'low',
      documents: [],
      checkResults: [],
      auditLog: [],
      createdAt: now,
      updatedAt: now,
    };
    addAudit(
      newApp,
      'APPLICATION_CREATED',
      session.name,
      { businessId: canonicalBusinessId, fullName, createdBy: session.email },
      now,
    );

    applicationStore.set(id, newApp);
    reply.status(201);
    return newApp;
  });

  // POST /applications/:id/documents - upload/attach document to application (requires applicant token, rate limited)
  fastify.post<{
    Params: { id: string };
    Body: {
      type: DocumentType;
      fileName: string;
      /** Required when API_MODE=live. The type is read from the bytes. */
      contentBase64?: string;
    };
  }>('/applications/:id/documents', { bodyLimit: 12 * 1024 * 1024, preHandler: [documentsRateLimiter] }, async (req, reply) => {
    const unauthorized = 'Valid applicant token required to attach documents';
    const app = editableByApplicant(reply, req.params.id, unauthorized);
    if (!app) return reply;
    if (!requireConsent(reply, app)) return reply;

    const { type, contentBase64 } = req.body || {};
    // The end of a long name is kept, so the extension survives
    const fileName =
      typeof req.body?.fileName === 'string' ? req.body.fileName.slice(-MAX_FILE_NAME_LENGTH) : '';
    if (!type || !fileName) {
      return reply.badRequest('Document type and fileName are required');
    }
    if (!isDocumentType(type)) {
      return reply.badRequest(`Unknown document type "${type}"`);
    }
    if (contentBase64 != null && typeof contentBase64 !== 'string') {
      return reply.badRequest('Document content must be a base64 string');
    }

    if (app.documents.length >= MAX_DOCUMENTS_PER_APPLICATION) {
      return reply.conflict(TOO_MANY_DOCUMENTS);
    }

    // Only stub mode accepts an upload without bytes; live extraction rejects it below
    let imageBuffer: Buffer = Buffer.alloc(0);
    let mimeType: ImageMimeType = 'image/jpeg';
    let fingerprint: Fingerprint | undefined;
    if (contentBase64?.trim()) {
      try {
        imageBuffer = decodeDocumentPayload(contentBase64);
      } catch (err) {
        if (err instanceof DocumentContentError) {
          return reply.badRequest(err.message);
        }
        throw err;
      }
      const detected = detectImageType(imageBuffer);
      if (!detected) {
        return reply.badRequest('Upload a photo in JPEG, PNG, WebP or HEIC format');
      }
      mimeType = detected;
      fingerprint = fingerprintImage(imageBuffer, mimeType);
    }

    const docId = createDocumentId();
    const storagePath = buildStoragePath(app.id, docId, fileName);

    let extractedFields: Document['extractedFields'] = [];
    try {
      extractedFields = await extractFields(imageBuffer, type, { mimeType });
    } catch (err) {
      if (!(err instanceof ExtractionError)) throw err;
      req.log.warn({ err, code: err.code }, `Document extraction failed: ${err.message}`);
      if (err.code === 'input') return reply.badRequest(err.message);
    }
    // Mark a failed or empty read clearly, never with invented fields
    const unreadable = extractedFields.length === 0;
    if (unreadable) {
      extractedFields = [
        { name: 'extraction_status', value: 'could not read, please retake', confidence: 0 },
      ];
    }

    if (imageBuffer.length > 0) {
      try {
        await storage.put(storagePath, imageBuffer, mimeType);
      } catch (err) {
        if (!(err instanceof StorageError)) throw err;
        req.log.error({ err }, 'document storage failed');
        return reply.status(502).send({
          statusCode: 502,
          error: 'Bad Gateway',
          message: 'Document could not be stored',
        });
      }
    }

    // Extraction takes a while: the application may have been submitted meanwhile
    if (!editableByApplicant(reply, req.params.id, unauthorized)) return reply;
    if (app.documents.length >= MAX_DOCUMENTS_PER_APPLICATION) {
      return reply.conflict(TOO_MANY_DOCUMENTS);
    }

    const now = new Date().toISOString();
    const newDoc: Document = {
      id: docId,
      type,
      fileName,
      mimeType,
      storagePath,
      perceptualHash: fingerprint?.perceptualHash,
      contentHash: fingerprint?.contentHash,
      uploadedAt: now,
      extractedFields,
    };
    app.documents.push(newDoc);
    app.updatedAt = now;

    if (unreadable) {
      return reply.status(422).send({
        statusCode: 422,
        error: 'Unprocessable Entity',
        message: 'could not read, please retake',
        documentId: docId,
      });
    }

    // A fix request stays visible until the applicant resubmits
    if (app.status === 'draft') app.status = 'submitted';
    addAudit(
      app,
      'DOCUMENT_ATTACHED',
      'applicant',
      { documentId: docId, type, fieldCount: extractedFields.length },
      now,
    );

    return {
      message: 'Document attached and fields extracted',
      document: { id: newDoc.id, type: newDoc.type, fileName: newDoc.fileName },
      application: applicantView(app),
    };
  });

  // POST /applications/:id/submit - run the rules pipeline and route to precheck_passed or staff review (requires applicant token, rate limited)
  fastify.post<{
    Params: { id: string };
  }>('/applications/:id/submit', { preHandler: [submitRateLimiter] }, async (req, reply) => {
    const token = req.params.id;
    const app = findApplicationByToken(token);

    if (!app) {
      return reply.unauthorized('Valid applicant token required to submit application');
    }

    if (isExpired(app)) {
      return reply.status(410).send({
        statusCode: 410,
        error: 'Gone',
        message: 'Application link has expired',
      });
    }

    if (!SUBMITTABLE_STATUSES.includes(app.status)) {
      return reply.conflict(`Application is ${app.status} and cannot be submitted again`);
    }

    if (!requireConsent(reply, app)) return reply;

    let config;
    try {
      config = loadBusinessConfig(app.businessId);
    } catch (err) {
      return reply.unprocessableEntity((err as Error).message);
    }

    const missing = findMissingDocuments(app, config);
    if (missing.length > 0) {
      return reply.status(422).send({
        statusCode: 422,
        error: 'Unprocessable Entity',
        message: `Missing required documents: ${missing.map((d) => d.label).join(', ')}`,
        missingDocuments: missing.map((d) => d.type),
      });
    }

    if (app.status === 'needs_fix') {
      const replaced = replacedDocumentTypes(app);
      const outstanding = (app.requestedDocuments ?? []).filter((t) => !replaced.includes(t));
      if (outstanding.length > 0) {
        return reply.status(422).send({
          statusCode: 422,
          error: 'Unprocessable Entity',
          message: `Please upload new copies of: ${outstanding.map((t) => DOCUMENT_TYPE_LABELS[t]).join(', ')}`,
          missingDocuments: outstanding,
        });
      }
    }

    const submittedAt = new Date().toISOString();
    const statusBefore = app.status;
    const documentCount = app.documents.length;

    const outcome = await runVerification(app, {
      config,
      kycProvider,
      priorHashes: collectPriorHashes(app.id),
    });

    // Another request may have submitted, decided or added to it while the checks ran
    if (app.status !== statusBefore || app.documents.length !== documentCount) {
      return reply.conflict('The application changed while it was being checked. Please try again.');
    }
    addAudit(app, 'APPLICATION_SUBMITTED', 'applicant', { documentCount }, submittedAt);

    app.checkResults = outcome.checkResults;
    app.status = outcome.status;
    app.riskLevel = outcome.riskLevel;
    app.requestedDocuments = undefined;
    app.documentIdsAtFixRequest = undefined;

    // Check ids and counts only: reasons can contain names and plate numbers
    const count = (status: string) =>
      outcome.checkResults.filter((r) => r.status === status).length;
    addAudit(
      app,
      outcome.status === 'precheck_passed'
        ? 'APPLICATION_PRECHECK_PASSED'
        : 'APPLICATION_FLAGGED_FOR_REVIEW',
      'system:orb_rules_engine',
      {
        riskLevel: outcome.riskLevel,
        passed: count('pass'),
        warnings: count('warning'),
        failed: count('fail'),
        flaggedChecks: outcome.checkResults.filter((r) => r.status !== 'pass').map((r) => r.id),
      },
    );

    return {
      message:
        outcome.status === 'precheck_passed'
          ? 'All checks passed; pre-check passed: ready to approve'
          : 'Application flagged for staff review',
      application: applicantView(app),
    };
  });

  // Records REVIEW_OPENED the first time a reviewer opens the detail page
  for (const path of ['/applications/:id/review-opened', '/review/applications/:id/open']) {
    fastify.post<{ Params: { id: string } }>(path, async (req, reply) => {
      const session = requireStaff(req, reply);
      if (!session) return reply;
      const app = staffApplication(reply, session, req.params.id);
      if (!app) return reply;

      // A read-only visit leaves no review event and does not start the reviewer timer
      if (
        staffAccess(session.role) !== 'read' &&
        !app.auditLog.some((e) => e.type === 'REVIEW_OPENED')
      ) {
        addAudit(app, 'REVIEW_OPENED', session.name, {
          reviewerId: session.id,
          reviewerEmail: session.email,
        });
      }

      return { message: 'Review opened event recorded', application: app };
    });
  }

  const recordDecision = async (
    req: FastifyRequest<{
      Params: { id: string };
      Body: { decision?: Decision; note?: unknown; requestedDocuments?: unknown };
    }>,
    reply: FastifyReply,
  ) => {
    const session = requireReviewer(req, reply, 'Valid staff session required to record a decision');
    if (!session) return reply;
    const app = staffApplication(reply, session, req.params.id);
    if (!app) return reply;

    const { decision, note, requestedDocuments = [] } = req.body || {};
    if (!decision || !['cleared', 'needs_fix', 'rejected'].includes(decision)) {
      return reply.badRequest('Valid decision (cleared, needs_fix, rejected) is required');
    }
    if (note !== undefined && (typeof note !== 'string' || note.length > MAX_NOTE_LENGTH)) {
      return reply.badRequest(`Note must be text of at most ${MAX_NOTE_LENGTH} characters`);
    }
    if (
      !Array.isArray(requestedDocuments) ||
      !requestedDocuments.every(
        (t) => typeof t === 'string' && app.documents.some((d) => d.type === t),
      )
    ) {
      return reply.badRequest('requestedDocuments must list document types on this application');
    }
    if (!ALLOWED_DECISIONS[app.status]?.includes(decision)) {
      return reply.conflict(`Cannot record "${decision}" while the application is ${app.status}`);
    }
    const noteText = note?.trim() || undefined;
    if (decision === 'rejected' && !noteText) {
      return reply.badRequest('A reason is required when rejecting');
    }
    if (decision === 'needs_fix' && !noteText && requestedDocuments.length === 0) {
      return reply.badRequest('A fix request needs a note or at least one document to re-upload');
    }

    const now = new Date().toISOString();
    const minutesSince = (event: AuditEvent | undefined): number | undefined => {
      if (!event) return undefined;
      const elapsed = new Date(now).getTime() - new Date(event.timestamp).getTime();
      return elapsed >= 0 ? Number((elapsed / 60_000).toFixed(1)) : undefined;
    };
    const reviewerMinutes = minutesSince(app.auditLog.find((e) => e.type === 'REVIEW_OPENED'));
    const turnaroundMinutes = minutesSince(
      [...app.auditLog].reverse().find((e) => e.type === 'APPLICATION_SUBMITTED'),
    );

    // Reviewer name is taken strictly from verified session, never from request body
    app.status = decision;
    app.decisionNote = noteText;
    app.reviewedBy = session.name;
    app.reviewedAt = now;
    app.reviewerMinutes = reviewerMinutes;
    app.turnaroundMinutes = turnaroundMinutes;
    app.reviewDurationMinutes = reviewerMinutes ?? turnaroundMinutes;

    if (decision === 'needs_fix') {
      app.requestedDocuments = [...new Set(requestedDocuments as DocumentType[])];
      app.documentIdsAtFixRequest = app.documents.map((d) => d.id);
      // Give the applicant a full window to respond
      extendLink(app);
    } else {
      app.requestedDocuments = undefined;
      app.documentIdsAtFixRequest = undefined;
    }

    addAudit(
      app,
      'STAFF_DECISION_RECORDED',
      session.name,
      {
        decision,
        note: noteText,
        requestedDocuments: app.requestedDocuments,
        reviewerMinutes,
        turnaroundMinutes,
        reviewDurationMinutes: reviewerMinutes ?? turnaroundMinutes,
      },
      now,
    );

    return { message: `Application marked as ${decision}`, application: app };
  };

  for (const path of ['/applications/:id/decision', '/review/applications/:id/decision']) {
    fastify.post(path, recordDecision);
  }

  // POST /applications/:id/renew-link - give the applicant's link another 7 days
  fastify.post<{ Params: { id: string } }>('/applications/:id/renew-link', async (req, reply) => {
    const session = requireReviewer(req, reply);
    if (!session) return reply;
    const app = staffApplication(reply, session, req.params.id);
    if (!app) return reply;
    if (!SUBMITTABLE_STATUSES.includes(app.status)) {
      return reply.conflict(`The applicant link is not in use while the application is ${app.status}`);
    }
    extendLink(app);
    addAudit(app, 'LINK_RENEWED', session.name, { expiresAt: app.tokenExpiresAt! });
    return { message: 'Applicant link renewed', application: app };
  });

  // POST /applications/:id/documents/:docId/fields - reviewer corrects misread fields; checks re-run
  fastify.post<{
    Params: { id: string; docId: string };
    Body: { fields?: unknown };
  }>('/applications/:id/documents/:docId/fields', async (req, reply) => {
    const session = requireReviewer(req, reply);
    if (!session) return reply;
    const app = staffApplication(reply, session, req.params.id);
    if (!app) return reply;
    const doc = app.documents.find((d) => d.id === req.params.docId);
    if (!doc) return reply.notFound(`Document "${req.params.docId}" not found`);
    if (app.status !== 'in_review' && app.status !== 'precheck_passed') {
      return reply.conflict(`Fields cannot be edited while the application is ${app.status}`);
    }

    const fields = req.body?.fields;
    const isEdit = (e: unknown): e is { name: string; value: string } => {
      const edit = e as { name?: unknown; value?: unknown } | null;
      return (
        typeof edit?.name === 'string' &&
        typeof edit.value === 'string' &&
        edit.value.trim().length > 0 &&
        edit.value.length <= MAX_FIELD_LENGTH &&
        doc.extractedFields.some((f) => f.name === edit.name)
      );
    };
    if (!Array.isArray(fields) || fields.length === 0 || !fields.every(isEdit)) {
      return reply.badRequest('fields must list existing field names with non-empty values');
    }

    const edits = new Map(
      fields.map(({ name, value }) => {
        let clean = value.trim();
        if (/date|expiry|birth/.test(name)) clean = normalizeDateValue(clean);
        if (name === 'plate_number') clean = clean.toUpperCase().replace(/\s+/g, '');
        return [name, clean] as const;
      }),
    );
    const updated: Document = {
      ...doc,
      extractedFields: doc.extractedFields.map((f) => {
        const value = edits.get(f.name);
        return value === undefined ? f : { name: f.name, value, confidence: 1, editedByStaff: true };
      }),
    };
    const config = loadBusinessConfig(app.businessId);
    const documentsBefore = app.documents;
    const draft = { ...app, documents: app.documents.map((d) => (d.id === doc.id ? updated : d)) };

    // Image reuse is judged against what existed at submission, so keep those results:
    // re-running it now would blame this application for later copies of its images
    const outcome = await runVerification(draft, {
      config: { ...config, rules: { ...config.rules, detectReusedImage: false } },
      kycProvider,
      priorHashes: [],
    });
    const checkResults = [
      ...outcome.checkResults,
      ...app.checkResults.filter((r) => r.id.startsWith('check-reused-image')),
    ];
    // The application may have been decided or edited again while the checks ran
    if (app.status !== 'in_review' && app.status !== 'precheck_passed') {
      return reply.conflict(`Fields cannot be edited while the application is ${app.status}`);
    }
    if (app.documents !== documentsBefore) {
      return reply.conflict('Another edit was saved at the same time. Reload and try again.');
    }

    app.documents = draft.documents;
    app.checkResults = checkResults;
    Object.assign(app, decideOutcome(checkResults));
    // Field names only: values are personal data
    addAudit(app, 'FIELDS_EDITED', session.name, { documentId: doc.id, fields: [...edits.keys()] });

    return { message: 'Fields saved and checks re-run', application: app };
  });

  // POST /review/applications/:id/draft-fix-message - draft a fix message for driver (staff session required)
  const handleDraftFixMessage = async (
    req: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply,
  ) => {
    const session = requireReviewer(req, reply);
    if (!session) return reply;
    const app = staffApplication(reply, session, req.params.id);
    if (!app) return reply;

    const rawName = app.applicant?.fullName?.trim() || 'Driver';
    const driverFirstName = rawName.split(/\s+/)[0] || 'Driver';

    const issues = (app.checkResults || [])
      .filter((r) => r.status === 'fail' || r.status === 'warning')
      .map((check) => {
        const docId = check.id.split(':')[1];
        const doc = docId ? app.documents.find((d) => d.id === docId) : undefined;
        return {
          documentName: doc ? DOCUMENT_TYPE_LABELS[doc.type] : check.label.split(':')[1]?.trim(),
          reason: driverSafeReason(check),
        };
      });
    // Several checks on one document often share a reason
    const uniqueIssues = [...new Map(issues.map((i) => [`${i.documentName}|${i.reason}`, i])).values()];

    const config = loadBusinessConfig(app.businessId);
    const missingDocuments = findMissingDocuments(app, config).map((r) => r.label);

    const result = await draftFixMessage({
      driverFirstName,
      issues: uniqueIssues,
      missingDocuments,
    });

    addAudit(app, 'DRAFT_FIX_MESSAGE', session.name, { source: result.source });

    return { message: result.message, source: result.source };
  };

  for (const path of [
    '/review/applications/:id/draft-fix-message',
    '/applications/:id/draft-fix-message',
  ]) {
    fastify.post(path, handleDraftFixMessage);
  }
};

function extendLink(app: Application): void {
  const next = Date.now() + LINK_LIFETIME_MS;
  const current = app.tokenExpiresAt ? new Date(app.tokenExpiresAt).getTime() : 0;
  app.tokenExpiresAt = new Date(Math.max(next, current)).toISOString();
}

/** Types with a readable upload made since the current fix request. */
function replacedDocumentTypes(app: Application): DocumentType[] {
  const before = new Set(app.documentIdsAtFixRequest ?? []);
  return [
    ...new Set(
      app.documents
        .filter((d) => !before.has(d.id) && !d.extractedFields.some((f) => f.name === 'extraction_status'))
        .map((d) => d.type),
    ),
  ];
}
