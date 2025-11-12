import { PrismaClient } from '@prisma/client';
import { AuditLogEntry } from '../types';

/**
 * Audit Service
 * Implements spec section 4: external_account_audit table
 * and section 11: Observability & Auditing
 *
 * Provides centralized audit logging for all credential operations.
 * All logs are append-only and immutable.
 */
class AuditService {
  private prisma: PrismaClient;

  constructor() {
    this.prisma = new PrismaClient();
  }

  /**
   * Creates an audit log entry
   * Implements append-only logging as per spec
   */
  async logAction(entry: AuditLogEntry): Promise<void> {
    try {
      await this.prisma.externalAccountAudit.create({
        data: {
          externalAccountId: entry.externalAccountId,
          action: entry.action,
          actor: entry.actor,
          reasonCode: entry.reasonCode,
          reasonDetail: entry.reasonDetail,
          correlationId: entry.correlationId,
          result: entry.result,
          errorMessage: entry.errorMessage,
        },
      });

      // Also log to console for monitoring (would go to Azure Monitor in production)
      console.log('[Audit]', {
        action: entry.action,
        accountId: entry.externalAccountId,
        result: entry.result,
        correlationId: entry.correlationId,
        reasonCode: entry.reasonCode,
      });
    } catch (error) {
      // Audit logging failures should not break the main flow
      // but should be logged for monitoring
      console.error('[Audit] Failed to create audit log:', error);
    }
  }

  /**
   * Retrieves audit logs for a specific external account
   */
  async getAccountAuditLogs(
    externalAccountId: string,
    limit: number = 50
  ): Promise<any[]> {
    try {
      return await this.prisma.externalAccountAudit.findMany({
        where: {
          externalAccountId,
        },
        orderBy: {
          ts: 'desc',
        },
        take: limit,
      });
    } catch (error) {
      console.error('[Audit] Error retrieving audit logs:', error);
      throw new Error('Failed to retrieve audit logs');
    }
  }

  /**
   * Retrieves audit logs by correlation ID
   * Useful for tracing a complete operation across multiple actions
   */
  async getAuditLogsByCorrelation(
    correlationId: string
  ): Promise<any[]> {
    try {
      return await this.prisma.externalAccountAudit.findMany({
        where: {
          correlationId,
        },
        orderBy: {
          ts: 'asc',
        },
      });
    } catch (error) {
      console.error('[Audit] Error retrieving audit logs by correlation:', error);
      throw new Error('Failed to retrieve audit logs by correlation ID');
    }
  }

  /**
   * Gets recent failed use attempts for alerting
   * Implements spec section 11: Alert on frequent failed_use
   */
  async getRecentFailures(
    userId: string,
    hoursAgo: number = 24
  ): Promise<number> {
    try {
      const since = new Date();
      since.setHours(since.getHours() - hoursAgo);

      const count = await this.prisma.externalAccountAudit.count({
        where: {
          action: 'failed_use',
          result: 'failure',
          ts: {
            gte: since,
          },
          externalAccount: {
            userId,
          },
        },
      });

      return count;
    } catch (error) {
      console.error('[Audit] Error counting recent failures:', error);
      return 0;
    }
  }

  /**
   * Cleanup method for graceful shutdown
   */
  async disconnect(): Promise<void> {
    await this.prisma.$disconnect();
  }
}

// Singleton instance
export default new AuditService();
