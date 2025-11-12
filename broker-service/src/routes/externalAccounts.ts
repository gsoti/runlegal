import { Router, Response } from 'express';
import brokerService from '../services/brokerService';
import auditService from '../services/auditService';
import providerService from '../services/providerService';
import { BrokerRequest } from '../types';
import {
  validate,
  createAccountSchema,
  executeOperationSchema,
  rotateSecretSchema,
  revokeSchema,
  validateSchema,
} from '../middleware/validation';

const router = Router();

/**
 * POST /v1/external-accounts
 * Create/Update Secret
 * Implements spec section 7.1
 */
router.post(
  '/',
  validate(createAccountSchema),
  async (req: BrokerRequest, res: Response): Promise<void> => {
    try {
      const result = await brokerService.createExternalAccount(
        req.body,
        req.correlationId
      );

      res.status(201).json(result);
    } catch (error) {
      res.status(400).json({
        error: 'Failed to create external account',
        message: error instanceof Error ? error.message : 'Unknown error',
        correlation_id: req.correlationId,
      });
    }
  }
);

/**
 * POST /v1/external-accounts/:id/execute
 * Call-Through
 * Implements spec section 7.2
 */
router.post(
  '/:id/execute',
  validate(executeOperationSchema),
  async (req: BrokerRequest, res: Response): Promise<void> => {
    try {
      const result = await brokerService.executeOperation(
        req.params.id,
        req.body,
        req.correlationId
      );

      res.status(200).json(result);
    } catch (error) {
      res.status(400).json({
        error: 'Failed to execute operation',
        message: error instanceof Error ? error.message : 'Unknown error',
        correlation_id: req.correlationId,
      });
    }
  }
);

/**
 * POST /v1/external-accounts/:id/rotate
 * Rotate Secret
 * Implements spec section 7.3
 */
router.post(
  '/:id/rotate',
  validate(rotateSecretSchema),
  async (req: BrokerRequest, res: Response): Promise<void> => {
    try {
      const result = await brokerService.rotateSecret(
        req.params.id,
        req.body,
        req.correlationId
      );

      res.status(200).json(result);
    } catch (error) {
      res.status(400).json({
        error: 'Failed to rotate secret',
        message: error instanceof Error ? error.message : 'Unknown error',
        correlation_id: req.correlationId,
      });
    }
  }
);

/**
 * POST /v1/external-accounts/:id/revoke
 * Revoke / Disconnect
 * Implements spec section 7.4
 */
router.post(
  '/:id/revoke',
  validate(revokeSchema),
  async (req: BrokerRequest, res: Response): Promise<void> => {
    try {
      const result = await brokerService.revokeAccount(
        req.params.id,
        req.body.reason_code,
        req.correlationId
      );

      res.status(200).json(result);
    } catch (error) {
      res.status(400).json({
        error: 'Failed to revoke account',
        message: error instanceof Error ? error.message : 'Unknown error',
        correlation_id: req.correlationId,
      });
    }
  }
);

/**
 * POST /v1/external-accounts/:id/validate
 * Validate
 * Implements spec section 7.5
 */
router.post(
  '/:id/validate',
  validate(validateSchema),
  async (req: BrokerRequest, res: Response): Promise<void> => {
    try {
      const result = await brokerService.validateAccount(
        req.params.id,
        req.body.reason_code,
        req.correlationId
      );

      res.status(200).json(result);
    } catch (error) {
      res.status(400).json({
        error: 'Failed to validate account',
        message: error instanceof Error ? error.message : 'Unknown error',
        correlation_id: req.correlationId,
      });
    }
  }
);

/**
 * GET /v1/external-accounts/:id
 * Get account details (without credential)
 */
router.get('/:id', async (req: BrokerRequest, res: Response): Promise<void> => {
  try {
    const account = await brokerService.getAccount(req.params.id);

    if (!account) {
      res.status(404).json({
        error: 'Account not found',
        correlation_id: req.correlationId,
      });
      return;
    }

    res.status(200).json(account);
  } catch (error) {
    res.status(400).json({
      error: 'Failed to get account',
      message: error instanceof Error ? error.message : 'Unknown error',
      correlation_id: req.correlationId,
    });
  }
});

/**
 * GET /v1/external-accounts/:id/audit
 * Get audit logs for an account
 */
router.get('/:id/audit', async (req: BrokerRequest, res: Response): Promise<void> => {
  try {
    const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 50;
    const logs = await auditService.getAccountAuditLogs(req.params.id, limit);

    res.status(200).json({ logs });
  } catch (error) {
    res.status(400).json({
      error: 'Failed to get audit logs',
      message: error instanceof Error ? error.message : 'Unknown error',
      correlation_id: req.correlationId,
    });
  }
});

/**
 * GET /v1/external-accounts/user/:userId
 * List accounts for a user
 */
router.get('/user/:userId', async (req: BrokerRequest, res: Response): Promise<void> => {
  try {
    const accounts = await brokerService.listAccountsForUser(req.params.userId);
    res.status(200).json({ accounts });
  } catch (error) {
    res.status(400).json({
      error: 'Failed to list accounts',
      message: error instanceof Error ? error.message : 'Unknown error',
      correlation_id: req.correlationId,
    });
  }
});

export default router;
