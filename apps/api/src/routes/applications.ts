import crypto from 'node:crypto';
import type { FastifyPluginAsync, FastifyRequest, FastifyReply } from 'fastify';
import {
  DOCUMENT_TYPES,
  type Application,
  type ApplicationStatus,
  type DocumentType,
  type Document,
  type AuditEvent,
} from '@orb/shared';
import { loadBusinessConfig } from '@orb/config';
import type { PreviouslySeenHashRecord } from '@orb/rules';
import {
  buildStoragePath,
  createDocumentId,
  decodeDocumentPayload,
  DocumentContentError,
} from '../documents/content.js';
import { extractFields, ExtractionError } from '../extraction/gemini.js';
import { getKycProvider } from '../providers/kyc.stub.js';
import { getObjectStorage, StorageError } from '../providers/storage.js';
import { findMissingDocuments, runVerification } from '../orchestration/index.js';
import { extractAndVerifySession } from '../auth/session.js';
import { createRateLimiter } from '../auth/rate-limit.js';
import { SAMPLE_APPLICATIONS } from '../fixtures/applicants.js';
import { draftFixMessage } from '../services/draft-fix.js';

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

const submitRateLimiter = createRateLimiter({
  name: 'applicant-submit',
  envVarMax: 'RATE_LIMIT_SUBMIT_MAX',
  envVarWindowMs: 'RATE_LIMIT_SUBMIT_WINDOW_MS',
  windowMs: 60 * 1000,
  max: 15,
  message: 'Too many submission requests. Please wait a moment and try again.',
});

// In-memory application store initialized with sample mock applications for reviews
const applicationStore: Map<string, Application> = new Map(
  SAMPLE_APPLICATIONS.map((app) => [app.id, { ...app }]),
);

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

function findApplication(idOrToken: string): Application | undefined {
  return (
    applicationStore.get(idOrToken) ||
    Array.from(applicationStore.values()).find((a) => a.token === idOrToken)
  );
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
        d.perceptualHash
          ? [
              {
                hash: d.perceptualHash,
                applicationId: a.id,
                documentId: d.id,
                documentType: d.type,
                applicantName: a.applicant.fullName,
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

  // GET /apply/validate/:token - validate applicant onboarding token (rate limited)
  fastify.get<{
    Params: { token: string };
  }>('/apply/validate/:token', { preHandler: [validateRateLimiter] }, async (req, reply) => {
    const token = req.params.token;
    const app = findApplicationByToken(token);

    if (!app) {
      return reply.status(404).send({
        statusCode: 404,
        error: 'Not Found',
        message: 'Application token is invalid or does not exist',
      });
    }

    if (app.tokenExpiresAt && new Date(app.tokenExpiresAt).getTime() < Date.now()) {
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

    return {
      valid: true,
      applicationId: app.id,
      businessId: app.businessId,
      status: app.status,
      decisionNote: app.decisionNote,
      documents: app.documents.map((d) => ({
        id: d.id,
        type: d.type,
        fileName: d.fileName,
      })),
      applicant: {
        fullName: app.applicant.fullName,
        phoneNumber: app.applicant.phoneNumber,
        vehiclePlateNumber: app.applicant.vehiclePlateNumber,
      },
      expiresAt: app.tokenExpiresAt,
    };
  });

  // POST /admin/reset-data - wipes all applications, documents and audit events in current storage
  fastify.post('/admin/reset-data', async (req, reply) => {
    if (process.env.ENABLE_RESET !== 'true') {
      return reply.notFound();
    }
    const session = extractAndVerifySession(req);
    if (!session) {
      return reply.notFound();
    }
    const result = await resetData();
    return reply.status(200).send({
      success: true,
      message: `Reset complete. Wiped ${result.applicationsCleared} applications and storage documents.`,
      cleared: result.applicationsCleared,
    });
  });

  // GET /applications - list all applications with optional filtering (review queue route)
  fastify.get<{
    Querystring: {
      businessId?: string;
      status?: ApplicationStatus;
    };
  }>('/applications', async (req, reply) => {
    const session = extractAndVerifySession(req);
    if (!session) {
      return reply.unauthorized('Valid staff session required');
    }

    let apps = Array.from(applicationStore.values());

    if (req.query.businessId) {
      apps = apps.filter((app) => app.businessId === req.query.businessId);
    }
    if (req.query.status) {
      apps = apps.filter((app) => app.status === req.query.status);
    }

    const sortedApps = sortApplicationsForReviewQueue(apps);

    return {
      total: sortedApps.length,
      applications: sortedApps,
      mode: process.env.API_MODE || 'stub',
    };
  });

  // GET /applications/:id - get application by ID (staff review route, session required)
  fastify.get<{
    Params: { id: string };
  }>('/applications/:id', async (req, reply) => {
    const session = extractAndVerifySession(req);
    if (!session) {
      return reply.unauthorized('Valid staff session required to view application details');
    }

    const app = findApplication(req.params.id);

    if (!app) {
      return reply.notFound(`Application "${req.params.id}" not found`);
    }

    return app;
  });

  // GET /applications/:id/documents/:docId/file - stream document image (staff session required)
  fastify.get<{
    Params: { id: string; docId: string };
  }>('/applications/:id/documents/:docId/file', async (req, reply) => {
    const session = extractAndVerifySession(req);
    if (!session) {
      return reply.unauthorized('Valid staff session required to view document file');
    }

    const app = findApplication(req.params.id);
    if (!app) {
      return reply.notFound(`Application "${req.params.id}" not found`);
    }

    const doc = app.documents.find((d) => d.id === req.params.docId);
    if (!doc) {
      return reply.notFound(`Document "${req.params.docId}" not found`);
    }

    try {
      const buffer = await storage.get(doc.storagePath);
      reply.header('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      reply.header('Pragma', 'no-cache');
      reply.header('Expires', '0');
      reply.type(doc.mimeType || 'image/jpeg');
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
    const session = extractAndVerifySession(req);
    if (!session) {
      return reply.unauthorized('Valid staff session required to create applications');
    }

    const { businessId, fullName, phoneNumber, email, vehiclePlateNumber } = req.body;

    if (!businessId || !fullName || !phoneNumber) {
      return reply.badRequest('businessId, fullName, and phoneNumber are required');
    }

    try {
      loadBusinessConfig(businessId);
    } catch (err) {
      return reply.badRequest((err as Error).message);
    }

    const id = `app-${Date.now()}`;
    const token = `tok_${crypto.randomBytes(24).toString('base64url')}`;
    const now = new Date().toISOString();
    // 7-day token expiration
    const tokenExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    const auditEvent: AuditEvent = {
      type: 'APPLICATION_CREATED',
      actor: session.name,
      timestamp: now,
      detail: { businessId, fullName, createdBy: session.email },
    };

    const newApp: Application = {
      id,
      token,
      tokenExpiresAt,
      businessId,
      applicant: {
        id: `usr-${Date.now()}`,
        fullName,
        phoneNumber,
        email,
        vehiclePlateNumber,
      },
      status: 'draft',
      riskLevel: 'low',
      documents: [],
      checkResults: [],
      auditLog: [auditEvent],
      createdAt: now,
      updatedAt: now,
    };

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
      mimeType: string;
      perceptualHash?: string;
      /** Raw base64 or a data URL. Required when API_MODE=live. */
      contentBase64?: string;
    };
  }>('/applications/:id/documents', { bodyLimit: 12 * 1024 * 1024, preHandler: [documentsRateLimiter] }, async (req, reply) => {
    const token = req.params.id;
    const app = findApplicationByToken(token);

    if (!app) {
      return reply.unauthorized('Valid applicant token required to attach documents');
    }

    if (app.tokenExpiresAt && new Date(app.tokenExpiresAt).getTime() < Date.now()) {
      return reply.status(410).send({
        statusCode: 410,
        error: 'Gone',
        message: 'Application link has expired',
      });
    }

    if (isSubmittedStatus(app.status)) {
      return reply.status(409).send({
        statusCode: 409,
        error: 'Conflict',
        message: `Application has already been submitted (status: ${app.status}) and cannot accept new documents`,
      });
    }

    const { type, fileName, mimeType, perceptualHash, contentBase64 } = req.body;
    if (!type || !fileName) {
      return reply.badRequest('Document type and fileName are required');
    }
    if (!isDocumentType(type)) {
      return reply.badRequest(`Unknown document type "${type}"`);
    }

    let imageBuffer: Buffer = Buffer.alloc(0);
    if (typeof contentBase64 === 'string' && contentBase64.trim()) {
      try {
        imageBuffer = decodeDocumentPayload(contentBase64);
      } catch (err) {
        if (err instanceof DocumentContentError) {
          return reply.badRequest(err.message);
        }
        throw err;
      }
    } else if (contentBase64 != null && typeof contentBase64 !== 'string') {
      return reply.badRequest('Document content must be a base64 string');
    }

    const docId = createDocumentId();
    const storedMime = mimeType || 'image/jpeg';
    const storagePath = buildStoragePath(app.id, docId, fileName);

    let extractedFields: Document['extractedFields'];
    try {
      extractedFields = await extractFields(imageBuffer, type, { mimeType: storedMime });
    } catch (err) {
      if (err instanceof ExtractionError) {
        if (err.code === 'input') return reply.badRequest(err.message);
        // Live extraction failed: mark document clearly as unreadable, never invented fields
        const unreadableDoc: Document = {
          id: docId,
          type,
          fileName,
          mimeType: storedMime,
          storagePath,
          perceptualHash: perceptualHash || undefined,
          uploadedAt: new Date().toISOString(),
          extractedFields: [
            {
              name: 'extraction_status',
              value: 'could not read, please retake',
              confidence: 0,
            },
          ],
        };
        app.documents.push(unreadableDoc);
        app.updatedAt = new Date().toISOString();
        if (imageBuffer.length > 0) {
          try {
            await storage.put(storagePath, imageBuffer, storedMime);
          } catch {
            // ignore storage failure on unreadable document
          }
        }
        return reply.status(422).send({
          statusCode: 422,
          error: 'Unprocessable Entity',
          message: 'could not read, please retake',
          documentId: docId,
        });
      }
      throw err;
    }

    if (!extractedFields || extractedFields.length === 0) {
      const unreadableDoc: Document = {
        id: docId,
        type,
        fileName,
        mimeType: storedMime,
        storagePath,
        perceptualHash: perceptualHash || undefined,
        uploadedAt: new Date().toISOString(),
        extractedFields: [
          {
            name: 'extraction_status',
            value: 'could not read, please retake',
            confidence: 0,
          },
        ],
      };
      app.documents.push(unreadableDoc);
      app.updatedAt = new Date().toISOString();
      return reply.status(422).send({
        statusCode: 422,
        error: 'Unprocessable Entity',
        message: 'could not read, please retake',
        documentId: docId,
      });
    }

    if (imageBuffer.length > 0) {
      try {
        await storage.put(storagePath, imageBuffer, storedMime);
      } catch (err) {
        if (err instanceof StorageError) {
          req.log.error({ err }, 'document storage failed');
          return reply.status(502).send({
            statusCode: 502,
            error: 'Bad Gateway',
            message: 'Document could not be stored',
          });
        }
        throw err;
      }
    }

    const now = new Date().toISOString();

    const newDoc: Document = {
      id: docId,
      type,
      fileName,
      mimeType: storedMime,
      storagePath,
      perceptualHash: perceptualHash || undefined,
      uploadedAt: now,
      extractedFields,
    };

    app.documents.push(newDoc);
    app.status = 'submitted';
    app.updatedAt = now;
    app.auditLog.push({
      type: 'DOCUMENT_ATTACHED',
      actor: 'applicant',
      timestamp: now,
      detail: { documentId: docId, type, fieldCount: extractedFields.length },
    });

    return {
      message: 'Document attached and fields extracted',
      document: newDoc,
      application: app,
    };
  });

  // POST /applications/:id/submit - run the rules pipeline and route to cleared or staff review (requires applicant token, rate limited)
  fastify.post<{
    Params: { id: string };
  }>('/applications/:id/submit', { preHandler: [submitRateLimiter] }, async (req, reply) => {
    const token = req.params.id;
    const app = findApplicationByToken(token);

    if (!app) {
      return reply.unauthorized('Valid applicant token required to submit application');
    }

    if (app.tokenExpiresAt && new Date(app.tokenExpiresAt).getTime() < Date.now()) {
      return reply.status(410).send({
        statusCode: 410,
        error: 'Gone',
        message: 'Application link has expired',
      });
    }

    if (!SUBMITTABLE_STATUSES.includes(app.status) || isSubmittedStatus(app.status)) {
      return reply.conflict(`Application is ${app.status} and cannot be submitted again`);
    }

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

    app.auditLog.push({
      type: 'APPLICATION_SUBMITTED',
      actor: 'applicant',
      timestamp: new Date().toISOString(),
      detail: { documentCount: app.documents.length },
    });

    const outcome = await runVerification(app, {
      config,
      kycProvider,
      priorHashes: collectPriorHashes(app.id),
    });

    const now = new Date().toISOString();
    app.checkResults = outcome.checkResults;
    app.status = outcome.status;
    app.riskLevel = outcome.riskLevel;
    app.updatedAt = now;

    // Check ids and counts only: reasons can contain names and plate numbers
    const count = (status: string) =>
      outcome.checkResults.filter((r) => r.status === status).length;
    app.auditLog.push({
      type:
        outcome.status === 'precheck_passed'
          ? 'APPLICATION_PRECHECK_PASSED'
          : 'APPLICATION_FLAGGED_FOR_REVIEW',
      actor: 'system:orb_rules_engine',
      timestamp: now,
      detail: {
        riskLevel: outcome.riskLevel,
        passed: count('pass'),
        warnings: count('warning'),
        failed: count('fail'),
        flaggedChecks: outcome.checkResults.filter((r) => r.status !== 'pass').map((r) => r.id),
      },
    });

    return {
      message:
        outcome.status === 'precheck_passed'
          ? 'All checks passed; pre-check passed: ready to approve'
          : 'Application flagged for staff review',
      application: app,
    };
  });

  // POST /applications/:id/review-opened - records REVIEW_OPENED first time reviewer opens detail page
  fastify.post<{
    Params: { id: string };
  }>('/applications/:id/review-opened', async (req, reply) => {
    const session = extractAndVerifySession(req);
    if (!session) {
      return reply.unauthorized('Valid staff session required');
    }

    const id = req.params.id;
    const app = applicationStore.get(id);
    if (!app) {
      return reply.notFound(`Application "${id}" not found`);
    }

    // Only record the first time a signed-in reviewer opens the application
    const alreadyOpened = app.auditLog.some((e) => e.type === 'REVIEW_OPENED');
    if (!alreadyOpened) {
      const now = new Date().toISOString();
      app.auditLog.push({
        type: 'REVIEW_OPENED',
        actor: session.name,
        timestamp: now,
        detail: { reviewerId: session.id, reviewerEmail: session.email },
      });
      app.updatedAt = now;
    }

    return {
      message: 'Review opened event recorded',
      application: app,
    };
  });

  // POST /applications/:id/decision - staff review decision (requires valid session)
  fastify.post<{
    Params: { id: string };
    Body: {
      decision: 'cleared' | 'needs_fix' | 'rejected';
      note?: string;
    };
  }>('/applications/:id/decision', async (req, reply) => {
    const session = extractAndVerifySession(req);
    if (!session) {
      return reply.unauthorized('Valid staff session required to record a decision');
    }

    const id = req.params.id;
    const app = applicationStore.get(id);

    if (!app) {
      return reply.notFound(`Application "${id}" not found`);
    }

    const { decision, note } = req.body || {};
    if (!decision || !['cleared', 'needs_fix', 'rejected'].includes(decision)) {
      return reply.badRequest('Valid decision (cleared, needs_fix, rejected) is required');
    }

    const now = new Date().toISOString();
    const endMs = new Date(now).getTime();

    // 1. reviewerMinutes: time from REVIEW_OPENED to STAFF_DECISION_RECORDED
    const reviewOpenedEvent = app.auditLog.find((e) => e.type === 'REVIEW_OPENED');
    let reviewerMinutes: number | undefined;
    if (reviewOpenedEvent) {
      const startMs = new Date(reviewOpenedEvent.timestamp).getTime();
      if (!isNaN(startMs) && !isNaN(endMs) && endMs >= startMs) {
        reviewerMinutes = Number(((endMs - startMs) / (1000 * 60)).toFixed(1));
      }
    }

    // 2. turnaroundMinutes: time from APPLICATION_SUBMITTED to STAFF_DECISION_RECORDED
    const submitEvent = [...app.auditLog].reverse().find((e) => e.type === 'APPLICATION_SUBMITTED');
    let turnaroundMinutes: number | undefined;
    if (submitEvent) {
      const startMs = new Date(submitEvent.timestamp).getTime();
      if (!isNaN(startMs) && !isNaN(endMs) && endMs >= startMs) {
        turnaroundMinutes = Number(((endMs - startMs) / (1000 * 60)).toFixed(1));
      }
    }

    // Reviewer name is taken strictly from verified session, never from request body
    const reviewerName = session.name;

    app.status = decision;
    app.decisionNote = note;
    app.reviewedBy = reviewerName;
    app.reviewedAt = now;
    app.updatedAt = now;
    app.reviewerMinutes = reviewerMinutes;
    app.turnaroundMinutes = turnaroundMinutes;
    app.reviewDurationMinutes = reviewerMinutes ?? turnaroundMinutes;

    app.auditLog.push({
      type: 'STAFF_DECISION_RECORDED',
      actor: reviewerName,
      timestamp: now,
      detail: {
        decision,
        note,
        reviewerMinutes,
        turnaroundMinutes,
        reviewDurationMinutes: reviewerMinutes ?? turnaroundMinutes,
      },
    });

    return {
      message: `Application marked as ${decision}`,
      application: app,
    };
  });

  // /review namespace data routes
  fastify.get('/review/applications', async (req, reply) => {
    const session = extractAndVerifySession(req);
    if (!session) {
      return reply.unauthorized('Valid staff session required');
    }
    const apps = sortApplicationsForReviewQueue(Array.from(applicationStore.values()));
    return {
      total: apps.length,
      applications: apps,
      mode: process.env.API_MODE || 'stub',
    };
  });

  fastify.get<{ Params: { id: string } }>('/review/applications/:id', async (req, reply) => {
    const session = extractAndVerifySession(req);
    if (!session) {
      return reply.unauthorized('Valid staff session required');
    }
    const app = findApplication(req.params.id);
    if (!app) {
      return reply.notFound(`Application "${req.params.id}" not found`);
    }
    return app;
  });

  fastify.post<{ Params: { id: string } }>('/review/applications/:id/open', async (req, reply) => {
    const session = extractAndVerifySession(req);
    if (!session) {
      return reply.unauthorized('Valid staff session required');
    }
    const app = applicationStore.get(req.params.id);
    if (!app) {
      return reply.notFound(`Application "${req.params.id}" not found`);
    }
    if (!app.auditLog.some((e) => e.type === 'REVIEW_OPENED')) {
      const now = new Date().toISOString();
      app.auditLog.push({
        type: 'REVIEW_OPENED',
        actor: session.name,
        timestamp: now,
        detail: { reviewerId: session.id, reviewerEmail: session.email },
      });
      app.updatedAt = now;
    }
    return { message: 'Review opened event recorded', application: app };
  });

  fastify.post<{
    Params: { id: string };
    Body: { decision: 'cleared' | 'needs_fix' | 'rejected'; note?: string };
  }>('/review/applications/:id/decision', async (req, reply) => {
    const session = extractAndVerifySession(req);
    if (!session) {
      return reply.unauthorized('Valid staff session required to record a decision');
    }
    const id = req.params.id;
    const app = applicationStore.get(id);
    if (!app) return reply.notFound(`Application "${id}" not found`);

    const { decision, note } = req.body || {};
    if (!decision || !['cleared', 'needs_fix', 'rejected'].includes(decision)) {
      return reply.badRequest('Valid decision (cleared, needs_fix, rejected) is required');
    }

    const now = new Date().toISOString();
    const endMs = new Date(now).getTime();

    const reviewOpenedEvent = app.auditLog.find((e) => e.type === 'REVIEW_OPENED');
    let reviewerMinutes: number | undefined;
    if (reviewOpenedEvent) {
      const startMs = new Date(reviewOpenedEvent.timestamp).getTime();
      if (!isNaN(startMs) && !isNaN(endMs) && endMs >= startMs) {
        reviewerMinutes = Number(((endMs - startMs) / (1000 * 60)).toFixed(1));
      }
    }

    const submitEvent = [...app.auditLog].reverse().find((e) => e.type === 'APPLICATION_SUBMITTED');
    let turnaroundMinutes: number | undefined;
    if (submitEvent) {
      const startMs = new Date(submitEvent.timestamp).getTime();
      if (!isNaN(startMs) && !isNaN(endMs) && endMs >= startMs) {
        turnaroundMinutes = Number(((endMs - startMs) / (1000 * 60)).toFixed(1));
      }
    }

    const reviewerName = session.name;
    app.status = decision;
    app.decisionNote = note;
    app.reviewedBy = reviewerName;
    app.reviewedAt = now;
    app.updatedAt = now;
    app.reviewerMinutes = reviewerMinutes;
    app.turnaroundMinutes = turnaroundMinutes;
    app.reviewDurationMinutes = reviewerMinutes ?? turnaroundMinutes;

    app.auditLog.push({
      type: 'STAFF_DECISION_RECORDED',
      actor: reviewerName,
      timestamp: now,
      detail: {
        decision,
        note,
        reviewerMinutes,
        turnaroundMinutes,
        reviewDurationMinutes: reviewerMinutes ?? turnaroundMinutes,
      },
    });

    return {
      message: `Application marked as ${decision}`,
      application: app,
    };
  });

  // POST /review/applications/:id/draft-fix-message - draft a fix message for driver (staff session required)
  const handleDraftFixMessage = async (
    req: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply,
  ) => {
    const session = extractAndVerifySession(req);
    if (!session) {
      return reply.unauthorized('Valid staff session required');
    }
    const { id } = req.params;
    const app = applicationStore.get(id);
    if (!app) {
      return reply.notFound(`Application "${id}" not found`);
    }

    const rawName = app.applicant?.fullName?.trim() || 'Driver';
    const driverFirstName = rawName.split(/\s+/)[0] || 'Driver';

    const failedOrWarningChecks = (app.checkResults || []).filter(
      (r) => r.status === 'fail' || r.status === 'warning',
    );

    const docTypeLabels: Record<string, string> = {
      drivers_licence: "Driver's licence",
      hackney_permit: 'Hackney permit',
      vio_certificate: 'VIO certificate',
      vehicle_papers: 'Vehicle papers',
      proof_of_ownership: 'Proof of ownership',
      receipt: 'Receipt',
      selfie: 'Selfie',
      national_id: 'National ID',
    };

    const issues = failedOrWarningChecks.map((check) => {
      let documentName: string | undefined;
      let fieldNames: string[] | undefined;

      const docId = check.id.includes(':') ? check.id.split(':')[1] : undefined;
      const doc = docId ? app.documents.find((d) => d.id === docId) : undefined;
      if (doc) {
        documentName = docTypeLabels[doc.type] || doc.type.replace(/_/g, ' ');
        if (doc.extractedFields && doc.extractedFields.length > 0) {
          fieldNames = doc.extractedFields.map((f) => f.name);
        }
      } else {
        const labelParts = check.label.split(':');
        if (labelParts.length > 1 && labelParts[1]) {
          documentName = labelParts[1].trim();
        }
      }

      return {
        documentName,
        fieldNames,
        reason: check.reason,
      };
    });

    const config = loadBusinessConfig(app.businessId);
    const missingRules = findMissingDocuments(app, config);
    const missingDocuments = missingRules.map((r) => r.label || r.type.replace(/_/g, ' '));

    const result = await draftFixMessage({
      driverFirstName,
      issues,
      missingDocuments,
    });

    const now = new Date().toISOString();
    app.auditLog.push({
      type: 'DRAFT_FIX_MESSAGE',
      actor: session.name,
      timestamp: now,
      detail: {
        source: result.source,
      },
    });
    app.updatedAt = now;

    return {
      message: result.message,
      source: result.source,
    };
  };

  fastify.post<{ Params: { id: string } }>(
    '/review/applications/:id/draft-fix-message',
    handleDraftFixMessage,
  );
  fastify.post<{ Params: { id: string } }>(
    '/applications/:id/draft-fix-message',
    handleDraftFixMessage,
  );
};
