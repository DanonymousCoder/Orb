import type { FastifyServerOptions } from 'fastify';

/** Applicant link tokens are credentials, and they travel in the URL path. */
export function redactUrl(url: string): string {
  return url
    .replace(/(\/apply\/validate\/)[^/?#]+/, '$1[REDACTED]')
    .replace(/tok_[A-Za-z0-9_-]+/g, 'tok_[REDACTED]');
}

/**
 * Fastify logger configuration with strict redaction paths.
 * Ensures document payloads, base64 data, ID numbers (NIN, licences, plates),
 * and sensitive secrets are NEVER written to logs.
 */
export const loggerConfig: FastifyServerOptions['logger'] = {
  level: process.env.LOG_LEVEL || 'info',
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers["x-api-key"]',
      'req.headers.cookie',
      'req.body.documents[*].extractedFields[*].value',
      'req.body.extractedFields[*].value',
      'req.body.imageBuffer',
      'req.body.file',
      'req.body.content',
      'req.body.contentBase64',
      'req.body.licenceNumber',
      'req.body.nin',
      'req.body.plateNumber',
      'req.body.vin',
      '*.licenceNumber',
      '*.nin',
      '*.plateNumber',
      '*.vin',
      '*.bvn',
    ],
    censor: '[REDACTED_PII]',
  },
  serializers: {
    req(req) {
      return {
        method: req.method,
        url: redactUrl(req.url),
        hostname: req.hostname,
        remoteAddress: req.ip,
      };
    },
    res(res) {
      return {
        statusCode: res.statusCode,
      };
    },
  },
};
