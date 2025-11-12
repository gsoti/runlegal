import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';

/**
 * Validation Middleware
 * Uses Zod for request validation
 */

// Request schemas
export const createAccountSchema = z.object({
  user_id: z.string().uuid(),
  provider: z.string().min(1),
  username: z.string().optional(),
  credential: z.string().min(1),
  reason_code: z.string().min(1),
});

export const executeOperationSchema = z.object({
  operation: z.string().min(1),
  params: z.record(z.any()),
  reason_code: z.string().min(1),
});

export const rotateSecretSchema = z.object({
  credential: z.string().min(1),
  reason_code: z.string().min(1),
});

export const revokeSchema = z.object({
  reason_code: z.string().min(1),
});

export const validateSchema = z.object({
  reason_code: z.string().min(1),
});

/**
 * Generic validation middleware factory
 */
export const validate = (schema: z.ZodSchema) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    try {
      schema.parse(req.body);
      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({
          error: 'Validation error',
          details: error.errors,
        });
      } else {
        next(error);
      }
    }
  };
};
