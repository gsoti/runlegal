import { PrismaClient } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import keyVaultService from './keyVaultService';
import auditService from './auditService';
import providerService from './providerService';
import config from '../config';
import {
  CreateExternalAccountRequest,
  CreateExternalAccountResponse,
  ExecuteOperationRequest,
  ExecuteOperationResponse,
  RotateSecretRequest,
  RotateSecretResponse,
  RevokeResponse,
  ValidateResponse,
} from '../types';

/**
 * Broker Service
 * Implements spec section 7: Broker API
 *
 * Core service that orchestrates credential management operations:
 * - Creating/updating secrets
 * - Call-through operations
 * - Rotation
 * - Revocation
 * - Validation
 */
class BrokerService {
  private prisma: PrismaClient;

  constructor() {
    this.prisma = new PrismaClient();
  }

  /**
   * Create or update an external account
   * Implements spec section 7.1: Create/Update Secret
   */
  async createExternalAccount(
    request: CreateExternalAccountRequest,
    correlationId: string
  ): Promise<CreateExternalAccountResponse> {
    const accountId = uuidv4();

    try {
      // Step 1: Validate credentials with the provider (optional but recommended)
      console.log(`[Broker] Validating credentials for provider: ${request.provider}`);
      const isValid = await providerService.validateCredentials(
        request.provider,
        request.username || null,
        request.credential
      );

      if (!isValid) {
        await auditService.logAction({
          externalAccountId: accountId,
          action: 'requested',
          actor: 'user',
          reasonCode: request.reason_code,
          correlationId,
          result: 'failure',
          errorMessage: 'Invalid credentials',
        });

        throw new Error('Credential validation failed');
      }

      // Step 2: Store secret in Azure Key Vault
      console.log(`[Broker] Storing secret in Key Vault`);
      const { secretId, version } = await keyVaultService.setSecret(
        config.tenantId,
        request.user_id,
        request.provider,
        request.credential,
        request.username
      );

      // Step 3: Store metadata in database
      console.log(`[Broker] Storing metadata in database`);
      const account = await this.prisma.externalAccount.create({
        data: {
          id: accountId,
          userId: request.user_id,
          provider: request.provider,
          username: request.username,
          kvSecretId: secretId,
          kvVersion: version,
          status: 'active',
          lastValidatedAt: new Date(),
        },
      });

      // Step 4: Log audit event
      await auditService.logAction({
        externalAccountId: account.id,
        action: 'connected',
        actor: 'user',
        reasonCode: request.reason_code,
        correlationId,
        result: 'success',
      });

      return {
        external_account_id: account.id,
      };
    } catch (error) {
      console.error('[Broker] Error creating external account:', error);

      await auditService.logAction({
        externalAccountId: accountId,
        action: 'requested',
        actor: 'user',
        reasonCode: request.reason_code,
        correlationId,
        result: 'failure',
        errorMessage: error instanceof Error ? error.message : 'Unknown error',
      });

      throw error;
    }
  }

  /**
   * Execute an operation using stored credentials (call-through)
   * Implements spec section 7.2: Call-Through
   */
  async executeOperation(
    accountId: string,
    request: ExecuteOperationRequest,
    correlationId: string
  ): Promise<ExecuteOperationResponse> {
    try {
      // Step 1: Fetch account metadata
      const account = await this.prisma.externalAccount.findUnique({
        where: { id: accountId },
      });

      if (!account) {
        throw new Error('External account not found');
      }

      if (account.status !== 'active') {
        throw new Error(`Account is ${account.status}`);
      }

      // Step 2: Retrieve secret from Key Vault
      console.log(`[Broker] Retrieving secret from Key Vault`);
      const credential = await keyVaultService.getSecret(account.kvSecretId);

      // Step 3: Execute operation with provider
      console.log(`[Broker] Executing operation: ${request.operation}`);
      const result = await providerService.executeOperation(
        account.provider,
        account.username,
        credential,
        request.operation,
        request.params
      );

      // Step 4: Log successful use
      await auditService.logAction({
        externalAccountId: accountId,
        action: 'used',
        actor: 'user',
        reasonCode: request.reason_code,
        reasonDetail: `Operation: ${request.operation}`,
        correlationId,
        result: 'success',
      });

      return {
        success: true,
        result,
      };
    } catch (error) {
      console.error('[Broker] Error executing operation:', error);

      await auditService.logAction({
        externalAccountId: accountId,
        action: 'failed_use',
        actor: 'user',
        reasonCode: request.reason_code,
        reasonDetail: `Operation: ${request.operation}`,
        correlationId,
        result: 'failure',
        errorMessage: error instanceof Error ? error.message : 'Unknown error',
      });

      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Rotate secret (create new version)
   * Implements spec section 7.3: Rotate Secret
   */
  async rotateSecret(
    accountId: string,
    request: RotateSecretRequest,
    correlationId: string
  ): Promise<RotateSecretResponse> {
    try {
      // Step 1: Fetch account metadata
      const account = await this.prisma.externalAccount.findUnique({
        where: { id: accountId },
      });

      if (!account) {
        throw new Error('External account not found');
      }

      // Step 2: Validate new credentials
      const isValid = await providerService.validateCredentials(
        account.provider,
        account.username,
        request.credential
      );

      if (!isValid) {
        throw new Error('New credential validation failed');
      }

      // Step 3: Store old version for reference
      const oldVersion = account.kvVersion;

      // Step 4: Create new secret version in Key Vault
      console.log(`[Broker] Creating new secret version`);
      const { version: newVersion } = await keyVaultService.setSecret(
        config.tenantId,
        account.userId,
        account.provider,
        request.credential,
        account.username
      );

      // Step 5: Update database with new version
      await this.prisma.externalAccount.update({
        where: { id: accountId },
        data: {
          kvVersion: newVersion,
          lastValidatedAt: new Date(),
        },
      });

      // Step 6: Disable old version (after grace period in production)
      // For demo, we disable immediately
      try {
        await keyVaultService.disableSecretVersion(account.kvSecretId, oldVersion);
      } catch (error) {
        console.warn('[Broker] Failed to disable old version:', error);
      }

      // Step 7: Log rotation
      await auditService.logAction({
        externalAccountId: accountId,
        action: 'rotated',
        actor: 'user',
        reasonCode: request.reason_code,
        reasonDetail: `Old version: ${oldVersion}, New version: ${newVersion}`,
        correlationId,
        result: 'success',
      });

      return {
        success: true,
        new_version: newVersion,
      };
    } catch (error) {
      console.error('[Broker] Error rotating secret:', error);

      await auditService.logAction({
        externalAccountId: accountId,
        action: 'rotated',
        actor: 'user',
        reasonCode: request.reason_code,
        correlationId,
        result: 'failure',
        errorMessage: error instanceof Error ? error.message : 'Unknown error',
      });

      throw error;
    }
  }

  /**
   * Revoke/disconnect external account
   * Implements spec section 7.4: Revoke / Disconnect
   */
  async revokeAccount(
    accountId: string,
    reasonCode: string,
    correlationId: string
  ): Promise<RevokeResponse> {
    try {
      // Step 1: Fetch account metadata
      const account = await this.prisma.externalAccount.findUnique({
        where: { id: accountId },
      });

      if (!account) {
        throw new Error('External account not found');
      }

      // Step 2: Retrieve secret for revocation with provider
      const credential = await keyVaultService.getSecret(account.kvSecretId);

      // Step 3: Revoke with provider (if supported)
      try {
        await providerService.revokeCredentials(
          account.provider,
          account.username,
          credential
        );
      } catch (error) {
        console.warn('[Broker] Provider revocation failed:', error);
      }

      // Step 4: Delete secret from Key Vault (soft-delete)
      await keyVaultService.deleteSecret(account.kvSecretId);

      // Step 5: Update status in database
      await this.prisma.externalAccount.update({
        where: { id: accountId },
        data: {
          status: 'revoked',
        },
      });

      // Step 6: Log revocation
      await auditService.logAction({
        externalAccountId: accountId,
        action: 'revoked',
        actor: 'user',
        reasonCode,
        correlationId,
        result: 'success',
      });

      return {
        success: true,
      };
    } catch (error) {
      console.error('[Broker] Error revoking account:', error);

      await auditService.logAction({
        externalAccountId: accountId,
        action: 'revoked',
        actor: 'user',
        reasonCode,
        correlationId,
        result: 'failure',
        errorMessage: error instanceof Error ? error.message : 'Unknown error',
      });

      throw error;
    }
  }

  /**
   * Validate credentials with provider
   * Implements spec section 7.5: Validate
   */
  async validateAccount(
    accountId: string,
    reasonCode: string,
    correlationId: string
  ): Promise<ValidateResponse> {
    try {
      // Step 1: Fetch account metadata
      const account = await this.prisma.externalAccount.findUnique({
        where: { id: accountId },
      });

      if (!account) {
        throw new Error('External account not found');
      }

      // Step 2: Retrieve secret
      const credential = await keyVaultService.getSecret(account.kvSecretId);

      // Step 3: Validate with provider
      const isValid = await providerService.validateCredentials(
        account.provider,
        account.username,
        credential
      );

      if (!isValid) {
        throw new Error('Validation failed');
      }

      // Step 4: Update last validated timestamp
      const updatedAccount = await this.prisma.externalAccount.update({
        where: { id: accountId },
        data: {
          lastValidatedAt: new Date(),
        },
      });

      // Step 5: Log validation
      await auditService.logAction({
        externalAccountId: accountId,
        action: 'used',
        actor: 'system',
        reasonCode,
        reasonDetail: 'Validation check',
        correlationId,
        result: 'success',
      });

      return {
        success: true,
        last_validated_at: updatedAccount.lastValidatedAt?.toISOString() || '',
      };
    } catch (error) {
      console.error('[Broker] Error validating account:', error);

      await auditService.logAction({
        externalAccountId: accountId,
        action: 'failed_use',
        actor: 'system',
        reasonCode,
        reasonDetail: 'Validation check',
        correlationId,
        result: 'failure',
        errorMessage: error instanceof Error ? error.message : 'Unknown error',
      });

      throw error;
    }
  }

  /**
   * Get account details (without credential)
   */
  async getAccount(accountId: string): Promise<any> {
    return await this.prisma.externalAccount.findUnique({
      where: { id: accountId },
    });
  }

  /**
   * List accounts for a user
   */
  async listAccountsForUser(userId: string): Promise<any[]> {
    return await this.prisma.externalAccount.findMany({
      where: { userId },
      select: {
        id: true,
        provider: true,
        username: true,
        status: true,
        lastValidatedAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  /**
   * Cleanup method for graceful shutdown
   */
  async disconnect(): Promise<void> {
    await this.prisma.$disconnect();
  }
}

// Singleton instance
export default new BrokerService();
