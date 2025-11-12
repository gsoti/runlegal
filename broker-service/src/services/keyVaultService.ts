import { SecretClient } from '@azure/keyvault-secrets';
import { DefaultAzureCredential } from '@azure/identity';
import config from '../config';

/**
 * Azure Key Vault Service
 * Implements spec sections 5, 8, and 17
 *
 * Handles all interactions with Azure Key Vault for storing and retrieving secrets.
 * Uses managed identity authentication via DefaultAzureCredential.
 */
class KeyVaultService {
  private client: SecretClient;

  constructor() {
    // DefaultAzureCredential automatically uses:
    // 1. Environment variables (for service principal)
    // 2. Managed Identity (in Azure)
    // 3. Azure CLI credentials (for local development)
    const credential = new DefaultAzureCredential();
    this.client = new SecretClient(config.azure.keyVaultUrl, credential);
  }

  /**
   * Generates a secret name following the naming convention from spec section 5
   * Format: <env>/<tenantId>/<userId>/<provider>/<purpose>
   */
  private generateSecretName(
    tenantId: string,
    userId: string,
    provider: string,
    purpose: string = 'login'
  ): string {
    const sanitize = (str: string) => str.replace(/[^a-zA-Z0-9-]/g, '-');
    return `${config.environment}/${sanitize(tenantId)}/${sanitize(userId)}/${sanitize(provider)}/${purpose}`;
  }

  /**
   * Creates or updates a secret in Azure Key Vault
   * Implements spec section 8: Secret Lifecycle in AKV
   *
   * @returns Object containing secret ID and version
   */
  async setSecret(
    tenantId: string,
    userId: string,
    provider: string,
    secretValue: string,
    username?: string
  ): Promise<{ secretId: string; version: string }> {
    const secretName = this.generateSecretName(tenantId, userId, provider);

    // Tags for metadata as per spec section 8
    const tags = {
      app: 'cred-broker',
      tenantId,
      userId,
      provider,
      purpose: 'login',
      createdBy: 'broker-service',
      ...(username && { username }),
    };

    try {
      const result = await this.client.setSecret(secretName, secretValue, {
        tags,
        contentType: 'application/credential',
      });

      return {
        secretId: result.name,
        version: result.properties.version || '',
      };
    } catch (error) {
      console.error('[KeyVault] Error setting secret:', error);
      throw new Error(`Failed to store secret in Key Vault: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Retrieves the latest version of a secret from Azure Key Vault
   * Implements spec section 17: Get for call-through
   *
   * @returns The secret value
   */
  async getSecret(secretName: string): Promise<string> {
    try {
      const secret = await this.client.getSecret(secretName);

      if (!secret.value) {
        throw new Error('Secret value is empty');
      }

      return secret.value;
    } catch (error) {
      console.error('[KeyVault] Error getting secret:', error);
      throw new Error(`Failed to retrieve secret from Key Vault: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Retrieves a specific version of a secret
   */
  async getSecretVersion(secretName: string, version: string): Promise<string> {
    try {
      const secret = await this.client.getSecret(secretName, { version });

      if (!secret.value) {
        throw new Error('Secret value is empty');
      }

      return secret.value;
    } catch (error) {
      console.error('[KeyVault] Error getting secret version:', error);
      throw new Error(`Failed to retrieve secret version from Key Vault: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Disables a specific version of a secret
   * Implements spec section 8: Disable/Retire
   */
  async disableSecretVersion(secretName: string, version: string): Promise<void> {
    try {
      const properties = await this.client.getSecret(secretName, { version });
      properties.properties.enabled = false;
      await this.client.updateSecretProperties(secretName, version, properties.properties);
      console.log(`[KeyVault] Disabled secret version: ${secretName}/${version}`);
    } catch (error) {
      console.error('[KeyVault] Error disabling secret version:', error);
      throw new Error(`Failed to disable secret version: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Deletes a secret (soft-delete enabled in Key Vault)
   * Implements spec section 8: Soft-delete & Purge
   */
  async deleteSecret(secretName: string): Promise<void> {
    try {
      await this.client.beginDeleteSecret(secretName);
      console.log(`[KeyVault] Deleted secret: ${secretName} (soft-delete enabled)`);
    } catch (error) {
      console.error('[KeyVault] Error deleting secret:', error);
      throw new Error(`Failed to delete secret: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Lists properties of all secrets (for admin/debugging purposes)
   * Note: This does NOT return secret values, only metadata
   */
  async listSecrets(): Promise<Array<{ name: string; enabled: boolean }>> {
    try {
      const secrets: Array<{ name: string; enabled: boolean }> = [];

      for await (const properties of this.client.listPropertiesOfSecrets()) {
        secrets.push({
          name: properties.name,
          enabled: properties.enabled || false,
        });
      }

      return secrets;
    } catch (error) {
      console.error('[KeyVault] Error listing secrets:', error);
      throw new Error(`Failed to list secrets: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }
}

// Singleton instance
export default new KeyVaultService();
