import type { FastifyInstance } from 'fastify';

/**
 * Accepts the privacy notice for an applicant link as the welcome screen does: reads
 * the notice the API serves, then sends back its version and fingerprint.
 */
export async function acceptNotice(app: FastifyInstance, token: string): Promise<void> {
  const validated = await app.inject({ method: 'GET', url: `/apply/validate/${token}` });
  const { noticeVersion, noticeFingerprint } = validated.json().consent;
  const res = await app.inject({
    method: 'POST',
    url: `/applications/${token}/consent`,
    payload: { noticeVersion, noticeFingerprint },
  });
  if (res.statusCode !== 200) {
    throw new Error(`accepting the privacy notice failed: ${res.statusCode} ${res.body}`);
  }
}
