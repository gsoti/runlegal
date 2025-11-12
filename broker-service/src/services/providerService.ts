import { ProviderConfig } from '../types';

/**
 * Provider Service
 * Implements spec section 7.2: Call-Through operations
 *
 * Manages integrations with external systems (e.g., AcmeERP, external APIs).
 * Each provider implements validation, operation execution, and optional revocation.
 */
class ProviderService {
  private providers: Map<string, ProviderConfig> = new Map();

  constructor() {
    this.registerProviders();
  }

  /**
   * Register all supported providers
   * In production, this would include real integrations
   */
  private registerProviders(): void {
    // Dummy provider for demonstration
    this.registerProvider({
      name: 'acme-erp',
      validateCredentials: async (username, credential) => {
        // Simulate validation
        console.log(`[Provider:acme-erp] Validating credentials for ${username}`);

        // Dummy validation: credentials must not be empty
        if (!credential || credential.length < 8) {
          return false;
        }

        // Simulate API call delay
        await new Promise(resolve => setTimeout(resolve, 100));
        return true;
      },
      executeOperation: async (username, credential, operation, params) => {
        console.log(`[Provider:acme-erp] Executing operation: ${operation}`, params);

        // Simulate different operations
        switch (operation) {
          case 'get-user-info':
            return {
              username,
              email: `${username}@acme.com`,
              status: 'active',
            };

          case 'fetch-records':
            return {
              records: [
                { id: '1', name: 'Record 1', date: new Date().toISOString() },
                { id: '2', name: 'Record 2', date: new Date().toISOString() },
              ],
              total: 2,
            };

          case 'create-entry':
            return {
              id: 'new-' + Date.now(),
              ...params,
              created_at: new Date().toISOString(),
            };

          default:
            throw new Error(`Unknown operation: ${operation}`);
        }
      },
      revokeCredentials: async (username, credential) => {
        console.log(`[Provider:acme-erp] Revoking credentials for ${username}`);
        // Simulate revocation
        await new Promise(resolve => setTimeout(resolve, 100));
        return true;
      },
    });

    // Another dummy provider
    this.registerProvider({
      name: 'test-api',
      validateCredentials: async (username, credential) => {
        console.log(`[Provider:test-api] Validating API key`);
        // Simple validation: API key format
        return credential.startsWith('test_') && credential.length > 10;
      },
      executeOperation: async (username, credential, operation, params) => {
        console.log(`[Provider:test-api] Executing operation: ${operation}`, params);

        switch (operation) {
          case 'status':
            return { status: 'ok', timestamp: new Date().toISOString() };

          case 'query':
            return {
              query: params.query || '',
              results: ['result1', 'result2', 'result3'],
            };

          default:
            throw new Error(`Unknown operation: ${operation}`);
        }
      },
    });
  }

  /**
   * Register a new provider
   */
  registerProvider(config: ProviderConfig): void {
    this.providers.set(config.name, config);
    console.log(`[ProviderService] Registered provider: ${config.name}`);
  }

  /**
   * Get a provider by name
   */
  getProvider(name: string): ProviderConfig | undefined {
    return this.providers.get(name);
  }

  /**
   * Validate credentials with the provider
   */
  async validateCredentials(
    provider: string,
    username: string | null,
    credential: string
  ): Promise<boolean> {
    const providerConfig = this.getProvider(provider);

    if (!providerConfig) {
      throw new Error(`Unknown provider: ${provider}`);
    }

    try {
      return await providerConfig.validateCredentials(username, credential);
    } catch (error) {
      console.error(`[ProviderService] Validation error for ${provider}:`, error);
      return false;
    }
  }

  /**
   * Execute an operation using the provider
   * Implements call-through pattern from spec section 7.2
   */
  async executeOperation(
    provider: string,
    username: string | null,
    credential: string,
    operation: string,
    params: any
  ): Promise<any> {
    const providerConfig = this.getProvider(provider);

    if (!providerConfig) {
      throw new Error(`Unknown provider: ${provider}`);
    }

    try {
      return await providerConfig.executeOperation(username, credential, operation, params);
    } catch (error) {
      console.error(`[ProviderService] Operation error for ${provider}:`, error);
      throw error;
    }
  }

  /**
   * Revoke credentials with the provider
   */
  async revokeCredentials(
    provider: string,
    username: string | null,
    credential: string
  ): Promise<boolean> {
    const providerConfig = this.getProvider(provider);

    if (!providerConfig) {
      throw new Error(`Unknown provider: ${provider}`);
    }

    if (!providerConfig.revokeCredentials) {
      console.log(`[ProviderService] Provider ${provider} does not support revocation`);
      return true; // No-op if provider doesn't support revocation
    }

    try {
      return await providerConfig.revokeCredentials(username, credential);
    } catch (error) {
      console.error(`[ProviderService] Revocation error for ${provider}:`, error);
      return false;
    }
  }

  /**
   * List all registered providers
   */
  listProviders(): string[] {
    return Array.from(this.providers.keys());
  }
}

// Singleton instance
export default new ProviderService();
