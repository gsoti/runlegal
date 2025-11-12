import { Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';
import config from '../config';
import { BrokerRequest } from '../types';

/**
 * Correlation ID Middleware
 * Implements spec requirement for correlation ID in every request
 *
 * Extracts or generates a correlation ID for request tracing
 */
export const correlationIdMiddleware = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const brokerReq = req as BrokerRequest;

  // Extract from header or generate new one
  brokerReq.correlationId =
    (req.get(config.correlationIdHeader) as string) || uuidv4();

  // Add to response headers for tracing
  res.setHeader(config.correlationIdHeader, brokerReq.correlationId);

  next();
};
