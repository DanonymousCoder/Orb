import type { FastifyInstance } from 'fastify';
import { PRIVACY_NOTICE_VERSION } from '@orb/shared';

/** Accepts the current privacy notice for an applicant link, as the welcome screen does. */
export async function acceptNotice(app: FastifyInstance, token: string): Promise<void> {
  const res = await app.inject({
    method: 'POST',
    url: `/applications/${token}/consent`,
    payload: { noticeVersion: PRIVACY_NOTICE_VERSION },
  });
  if (res.statusCode !== 200) {
    throw new Error(`accepting the privacy notice failed: ${res.statusCode} ${res.body}`);
  }
}
