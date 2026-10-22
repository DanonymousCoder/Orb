import type { FastifyPluginAsync } from 'fastify';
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
import { SAMPLE_APPLICATIONS } from '../fixtures/applicants.js';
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

// In-memory application store initialized with stub samples
const applicationStore: Map<string, Application> = new Map(
  SAMPLE_APPLICATIONS.map((app) => [app.id, { ...app }]),
);

// Statuses from which an applicant may (re)submit for verification
const SUBMITTABLE_STATUSES: ApplicationStatus[] = ['draft', 'submitted', 'needs_fix'];

function findApplication(idOrToken: string): Application | undefined {
  return (
    applicationStore.get(idOrToken) ||
    Array.from(applicationStore.values()).find((a) => a.token === idOrToken)
  );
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

  // GET /applications - list all applications with optional filtering
  fastify.get<{
    Querystring: {
      businessId?: string;
      status?: ApplicationStatus;
    };
  }>('/applications', async (req) => {
    let apps = Array.from(applicationStore.values());

    if (req.query.businessId) {
      apps = apps.filter((app) => app.businessId === req.query.businessId);
    }
    if (req.query.status) {
      apps = apps.filter((app) => app.status === req.query.status);
    }

    return {
      total: apps.length,
      applications: apps,
      mode: process.env.API_MODE || 'stub',
    };
  });

  // GET /applications/:id - get application by ID or token
  fastify.get<{
    Params: { id: string };
  }>('/applications/:id', async (req, reply) => {
    const idOrToken = req.params.id;
    const app = findApplication(idOrToken);

    if (!app) {
      return reply.notFound(`Application "${idOrToken}" not found`);
    }

    return app;
  });

  // POST /applications - create a new draft application
  fastify.post<{
    Body: {
      businessId: string;
      fullName: string;
      phoneNumber: string;
      email?: string;
      vehiclePlateNumber?: string;
    };
  }>('/applications', async (req, reply) => {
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
    const token = `tok_${Math.random().toString(36).substring(2, 12)}`;
    const now = new Date().toISOString();

    const auditEvent: AuditEvent = {
      type: 'APPLICATION_CREATED',
      actor: 'applicant',
      timestamp: now,
      detail: { businessId, fullName },
    };

    const newApp: Application = {
      id,
      token,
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

  // POST /applications/:id/documents - upload/attach document to application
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
  }>('/applications/:id/documents', { bodyLimit: 12 * 1024 * 1024 }, async (req, reply) => {
    const id = req.params.id;
    const app = findApplication(id);

    if (!app) {
      return reply.notFound(`Application "${id}" not found`);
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
        const statusCode = err.code === 'config' ? 503 : 502;
        return reply.status(statusCode).send({
          statusCode,
          error: statusCode === 503 ? 'Service Unavailable' : 'Bad Gateway',
          message: err.message,
        });
      }
      throw err;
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

  // POST /applications/:id/submit - run the rules pipeline and route to cleared or staff review
  fastify.post<{
    Params: { id: string };
  }>('/applications/:id/submit', async (req, reply) => {
    const app = findApplication(req.params.id);

    if (!app) {
      return reply.notFound(`Application "${req.params.id}" not found`);
    }

    if (!SUBMITTABLE_STATUSES.includes(app.status)) {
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
        outcome.status === 'cleared'
          ? 'APPLICATION_CLEARED_AUTOMATICALLY'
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
        outcome.status === 'cleared'
          ? 'All checks passed; application cleared'
          : 'Application flagged for staff review',
      application: app,
    };
  });

  // POST /applications/:id/decision - staff review decision
  fastify.post<{
    Params: { id: string };
    Body: {
      decision: 'cleared' | 'needs_fix' | 'rejected';
      note?: string;
      staffId?: string;
    };
  }>('/applications/:id/decision', async (req, reply) => {
    const id = req.params.id;
    const app = applicationStore.get(id);

    if (!app) {
      return reply.notFound(`Application "${id}" not found`);
    }

    const { decision, note, staffId = 'staff:reviewer' } = req.body;
    if (!decision || !['cleared', 'needs_fix', 'rejected'].includes(decision)) {
      return reply.badRequest('Valid decision (cleared, needs_fix, rejected) is required');
    }

    const now = new Date().toISOString();
    app.status = decision;
    app.decisionNote = note;
    app.reviewedBy = staffId;
    app.reviewedAt = now;
    app.updatedAt = now;

    // Compute review duration in minutes from APPLICATION_SUBMITTED to now
    const submitEvent = [...app.auditLog].reverse().find((e) => e.type === 'APPLICATION_SUBMITTED');
    let reviewDurationMinutes: number | undefined;
    if (submitEvent) {
      const startMs = new Date(submitEvent.timestamp).getTime();
      const endMs = new Date(now).getTime();
      if (!isNaN(startMs) && !isNaN(endMs) && endMs >= startMs) {
        reviewDurationMinutes = Number(((endMs - startMs) / (1000 * 60)).toFixed(1));
      }
    }
    app.reviewDurationMinutes = reviewDurationMinutes;

    app.auditLog.push({
      type: 'STAFF_DECISION_RECORDED',
      actor: staffId,
      timestamp: now,
      detail: { decision, note, reviewDurationMinutes },
    });

    return {
      message: `Application marked as ${decision}`,
      application: app,
    };
  });
};
