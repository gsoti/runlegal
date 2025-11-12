import { Request, Response, NextFunction } from 'express';
import { BrokerRequest } from '../types';

/**
 * Error Handler Middleware
 * Centralized error handling with secret redaction
 * Implements spec section 12: Secrets Hygiene in Code
 */
export const errorHandler = (
  err: Error,
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const brokerReq = req as BrokerRequest;

  console.error('[Error]', {
    correlationId: brokerReq.correlationId,
    path: req.path,
    method: req.method,
    error: err.message,
  });

  // Redact any potential secrets in error messages
  const sanitizedMessage = redactSecrets(err.message);

  res.status(500).json({
    error: 'Internal server error',
    message: sanitizedMessage,
    correlation_id: brokerReq.correlationId,
  });
};

/**
 * Redacts potential secrets from strings
 * Implements spec section 12: Secrets Hygiene
 */
function redactSecrets(text: string): string {
  // Redact base64-like strings longer than 20 chars
  let sanitized = text.replace(/[A-Za-z0-9+/=]{20,}/g, '[REDACTED]');

  // Redact hex strings longer than 20 chars
  sanitized = sanitized.replace(/[0-9a-fA-F]{20,}/g, '[REDACTED]');

  // Redact anything that looks like a password or key
  sanitized = sanitized.replace(/(password|key|secret|token|credential)[:\s]*[^\s]+/gi, '$1: [REDACTED]');

  return sanitized;
}
