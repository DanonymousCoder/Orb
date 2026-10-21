import type { FastifyServerOptions } from 'fastify';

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
        url: req.url,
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
