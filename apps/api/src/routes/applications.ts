import type { FastifyPluginAsync } from 'fastify';
import type {
  Application,
  ApplicationStatus,
  DocumentType,
  Document,
  AuditEvent,
} from '@orb/shared';
import { SAMPLE_APPLICATIONS } from '../fixtures/applicants.js';
import { extractFields } from '../extraction/gemini.js';

// In-memory application store initialized with stub samples
const applicationStore: Map<string, Application> = new Map(
  SAMPLE_APPLICATIONS.map((app) => [app.id, { ...app }]),
);

export const applicationRoutes: FastifyPluginAsync = async (fastify) => {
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
    };
  });

  // GET /applications/:id - get application by ID or token
  fastify.get<{
    Params: { id: string };
  }>('/applications/:id', async (req, reply) => {
    const idOrToken = req.params.id;
    const app =
      applicationStore.get(idOrToken) ||
      Array.from(applicationStore.values()).find((a) => a.token === idOrToken);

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
    };
  }>('/applications/:id/documents', async (req, reply) => {
    const id = req.params.id;
    const app =
      applicationStore.get(id) || Array.from(applicationStore.values()).find((a) => a.token === id);

    if (!app) {
      return reply.notFound(`Application "${id}" not found`);
    }

    const { type, fileName, mimeType, perceptualHash } = req.body;
    if (!type || !fileName) {
      return reply.badRequest('Document type and fileName are required');
    }

    // Extract fields (using Gemini extraction stub)
    const dummyBuffer = Buffer.from('placeholder');
    const extractedFields = await extractFields(dummyBuffer, type);

    const docId = `doc-${Date.now()}`;
    const now = new Date().toISOString();

    const newDoc: Document = {
      id: docId,
      type,
      fileName,
      mimeType: mimeType || 'image/jpeg',
      storagePath: `documents/${app.id}/${docId}_${fileName}`,
      perceptualHash: perceptualHash || 'a1b2c3d4e5f60718',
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

    app.auditLog.push({
      type: 'STAFF_DECISION_RECORDED',
      actor: staffId,
      timestamp: now,
      detail: { decision, note },
    });

    return {
      message: `Application marked as ${decision}`,
      application: app,
    };
  });
};
