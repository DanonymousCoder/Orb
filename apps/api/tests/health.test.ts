import { describe, it, expect } from 'vitest';
import { buildApp } from '../src/app.js';

describe('apps/api GET /health', () => {
  it('returns ok status and service information', async () => {
    const app = buildApp();
    const response = await app.inject({
      method: 'GET',
      url: '/health',
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.status).toBe('ok');
    expect(body.service).toBe('orb-api');
    expect(body.apiMode).toBeDefined();
    await app.close();
  });

  it('retrieves sample applications in stub mode', async () => {
    const app = buildApp();
    const response = await app.inject({
      method: 'GET',
      url: '/applications',
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.total).toBe(6);
    expect(body.applications.length).toBe(6);
    expect(
      body.applications.map((a: { applicant: { fullName: string } }) => a.applicant.fullName),
    ).toContain('Adaeze Okafor');
    expect(
      body.applications.map((a: { applicant: { fullName: string } }) => a.applicant.fullName),
    ).toContain('Musa Bello');
    await app.close();
  });
});
