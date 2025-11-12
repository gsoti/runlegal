import { Router, Response } from 'express';
import providerService from '../services/providerService';
import auditService from '../services/auditService';
import { BrokerRequest } from '../types';

const router = Router();

/**
 * GET /v1/admin/health
 * Health check endpoint
 */
router.get('/health', (req: BrokerRequest, res: Response): void => {
  res.status(200).json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    correlation_id: req.correlationId,
  });
});

/**
 * GET /v1/admin/providers
 * List all registered providers
 */
router.get('/providers', (req: BrokerRequest, res: Response): void => {
  const providers = providerService.listProviders();
  res.status(200).json({ providers });
});

/**
 * GET /v1/admin/audit/correlation/:correlationId
 * Get audit logs by correlation ID
 */
router.get(
  '/audit/correlation/:correlationId',
  async (req: BrokerRequest, res: Response): Promise<void> => {
    try {
      const logs = await auditService.getAuditLogsByCorrelation(
        req.params.correlationId
      );
      res.status(200).json({ logs });
    } catch (error) {
      res.status(400).json({
        error: 'Failed to get audit logs',
        message: error instanceof Error ? error.message : 'Unknown error',
        correlation_id: req.correlationId,
      });
    }
  }
);

export default router;
