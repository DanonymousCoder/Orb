import { describe, it, expect, afterAll } from 'vitest';
import { buildApp } from '../src/app.js';
import { decodeDocumentPayload, DocumentContentError } from '../src/documents/content.js';
import { getObjectStorage } from '../src/providers/storage.js';
import { signSession } from '../src/auth/session.js';
import { syntheticJpeg } from './helpers/images.js';
import { acceptNotice } from './helpers/consent.js';

describe('decodeDocumentPayload', () => {
  it('decodes a data URL', () => {
    const encoded = Buffer.from('page').toString('base64');
    expect(decodeDocumentPayload(`data:image/jpeg;base64,${encoded}`)).toEqual(Buffer.from('page'));
  });

  it('rejects content that is not base64', () => {
    expect(() => decodeDocumentPayload('not base64 !!!')).toThrow(DocumentContentError);
  });

  it('rejects a document larger than 8 MB', () => {
    const encoded = Buffer.alloc(8 * 1024 * 1024 + 1).toString('base64');
    expect(() => decodeDocumentPayload(encoded)).toThrow(/8 MB/);
  });
});

describe('POST /applications/:id/documents', () => {
  const app = buildApp();
  afterAll(() => app.close());

  const staffToken = signSession({
    id: 'staff:adebayo',
    name: 'Adebayo Ogundipe',
    email: 'adebayo.ogundipe@wheelers.ng',
    role: 'Reviewer',
  });

  async function createDraft() {
    const response = await app.inject({
      method: 'POST',
      url: '/applications',
      headers: {
        authorization: `Bearer ${staffToken}`,
      },
      payload: {
        businessId: 'bux',
        fullName: 'Adaeze Okafor',
        phoneNumber: '+2348000000000',
      },
    });
    expect(response.statusCode).toBe(201);
    const created = response.json() as { id: string; token: string };
    await acceptNotice(app, created.token);
    return created;
  }

  it('rejects document upload when called with application ID instead of token', async () => {
    const created = await createDraft();
    const response = await app.inject({
      method: 'POST',
      url: `/applications/${created.id}/documents`,
      payload: {
        type: 'drivers_licence',
        fileName: 'licence.jpg',
        mimeType: 'image/jpeg',
        contentBase64: Buffer.from('test').toString('base64'),
      },
    });

    expect(response.statusCode).toBe(401);
  });

  it('stores the uploaded bytes and still extracts fields', async () => {
    const created = await createDraft();
    const bytes = syntheticJpeg('stored');
    const response = await app.inject({
      method: 'POST',
      url: `/applications/${created.token}/documents`,
      payload: {
        type: 'drivers_licence',
        fileName: '../Adaeze licence.jpg',
        mimeType: 'image/jpeg',
        contentBase64: bytes.toString('base64'),
      },
    });

    expect(response.statusCode).toBe(200);
    const stored = await app.inject({
      method: 'GET',
      url: `/applications/${created.id}`,
      headers: { authorization: `Bearer ${staffToken}` },
    });
    const body = { document: stored.json().documents[0] };
    expect(body.document.storagePath).toMatch(
      /^documents\/.+\/doc-[a-z0-9]+-[a-z0-9]+_Adaeze_licence\.jpg$/,
    );
    expect(
      body.document.extractedFields.find((field: { name: string }) => field.name === 'full_name')
        ?.value,
    ).toBe('Adaeze Okafor');
    await expect(getObjectStorage().get(body.document.storagePath)).resolves.toEqual(bytes);
  });

  it('rejects a document body that is not base64', async () => {
    const created = await createDraft();
    const response = await app.inject({
      method: 'POST',
      url: `/applications/${created.token}/documents`,
      payload: {
        type: 'drivers_licence',
        fileName: 'licence.jpg',
        mimeType: 'image/jpeg',
        contentBase64: '@@@',
      },
    });

    expect(response.statusCode).toBe(400);
  });

  it('serves stored document file to signed-in staff with correct content type and no-cache', async () => {
    const created = await createDraft();
    const bytes = syntheticJpeg('served');
    const uploadRes = await app.inject({
      method: 'POST',
      url: `/applications/${created.token}/documents`,
      payload: {
        type: 'drivers_licence',
        fileName: 'licence.jpg',
        mimeType: 'image/jpeg',
        contentBase64: bytes.toString('base64'),
      },
    });
    expect(uploadRes.statusCode).toBe(200);
    const docId = uploadRes.json().document.id;

    // 1. Without staff auth -> 401
    const unauthRes = await app.inject({
      method: 'GET',
      url: `/applications/${created.id}/documents/${docId}/file`,
    });
    expect(unauthRes.statusCode).toBe(401);

    // 2. With staff auth -> 200, correct headers & bytes
    const staffRes = await app.inject({
      method: 'GET',
      url: `/applications/${created.id}/documents/${docId}/file`,
      headers: {
        authorization: `Bearer ${staffToken}`,
      },
    });
    expect(staffRes.statusCode).toBe(200);
    expect(staffRes.headers['content-type']).toContain('image/jpeg');
    expect(staffRes.headers['cache-control']).toContain('no-store');
    expect(staffRes.rawPayload).toEqual(bytes);

    // 3. Unknown document -> 404
    const notFoundRes = await app.inject({
      method: 'GET',
      url: `/applications/${created.id}/documents/nonexistent-doc/file`,
      headers: {
        authorization: `Bearer ${staffToken}`,
      },
    });
    expect(notFoundRes.statusCode).toBe(404);
  });
});
