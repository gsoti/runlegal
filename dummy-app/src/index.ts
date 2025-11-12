import axios, { AxiosInstance } from 'axios';
import { v4 as uuidv4 } from 'uuid';
import dotenv from 'dotenv';

dotenv.config();

/**
 * Dummy Application demonstrating Credential Broker Service usage
 *
 * This application demonstrates all broker service operations:
 * 1. Create external account (store credentials)
 * 2. Execute operations (call-through)
 * 3. Validate credentials
 * 4. Rotate credentials
 * 5. Revoke access
 */

interface BrokerClient {
  createAccount(
    userId: string,
    provider: string,
    credential: string,
    username?: string
  ): Promise<string>;
  executeOperation(
    accountId: string,
    operation: string,
    params: any
  ): Promise<any>;
  validateAccount(accountId: string): Promise<boolean>;
  rotateSecret(accountId: string, newCredential: string): Promise<string>;
  revokeAccount(accountId: string): Promise<void>;
  getAccount(accountId: string): Promise<any>;
  getAuditLogs(accountId: string): Promise<any[]>;
}

class BrokerServiceClient implements BrokerClient {
  private client: AxiosInstance;

  constructor(baseURL: string) {
    this.client = axios.create({
      baseURL,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    // Add correlation ID to all requests
    this.client.interceptors.request.use((config) => {
      config.headers['x-correlation-id'] = uuidv4();
      return config;
    });

    // Log responses
    this.client.interceptors.response.use(
      (response) => {
        console.log(`✓ ${response.config.method?.toUpperCase()} ${response.config.url} - ${response.status}`);
        return response;
      },
      (error) => {
        console.error(`✗ ${error.config?.method?.toUpperCase()} ${error.config?.url} - ${error.response?.status || 'ERROR'}`);
        return Promise.reject(error);
      }
    );
  }

  async createAccount(
    userId: string,
    provider: string,
    credential: string,
    username?: string
  ): Promise<string> {
    const response = await this.client.post('/v1/external-accounts', {
      user_id: userId,
      provider,
      username,
      credential,
      reason_code: 'user_setup',
    });

    return response.data.external_account_id;
  }

  async executeOperation(
    accountId: string,
    operation: string,
    params: any
  ): Promise<any> {
    const response = await this.client.post(
      `/v1/external-accounts/${accountId}/execute`,
      {
        operation,
        params,
        reason_code: 'user_request',
      }
    );

    return response.data;
  }

  async validateAccount(accountId: string): Promise<boolean> {
    const response = await this.client.post(
      `/v1/external-accounts/${accountId}/validate`,
      {
        reason_code: 'periodic_check',
      }
    );

    return response.data.success;
  }

  async rotateSecret(accountId: string, newCredential: string): Promise<string> {
    const response = await this.client.post(
      `/v1/external-accounts/${accountId}/rotate`,
      {
        credential: newCredential,
        reason_code: 'user_initiated_rotation',
      }
    );

    return response.data.new_version;
  }

  async revokeAccount(accountId: string): Promise<void> {
    await this.client.post(`/v1/external-accounts/${accountId}/revoke`, {
      reason_code: 'user_disconnect',
    });
  }

  async getAccount(accountId: string): Promise<any> {
    const response = await this.client.get(`/v1/external-accounts/${accountId}`);
    return response.data;
  }

  async getAuditLogs(accountId: string): Promise<any[]> {
    const response = await this.client.get(
      `/v1/external-accounts/${accountId}/audit`
    );
    return response.data.logs;
  }
}

/**
 * Demo scenarios
 */
async function runDemo() {
  const brokerUrl = process.env.BROKER_SERVICE_URL || 'http://localhost:3000';
  const userId = process.env.DEMO_USER_ID || uuidv4();

  console.log('\n' + '='.repeat(70));
  console.log('🎭 Credential Broker Service - Demo Application');
  console.log('='.repeat(70));
  console.log(`Broker Service: ${brokerUrl}`);
  console.log(`Demo User ID: ${userId}`);
  console.log('='.repeat(70) + '\n');

  const client = new BrokerServiceClient(brokerUrl);

  try {
    // Scenario 1: Create external account (AcmeERP)
    console.log('\n📝 Scenario 1: Creating external account for AcmeERP...');
    console.log('-'.repeat(70));
    const accountId1 = await client.createAccount(
      userId,
      'acme-erp',
      'super-secret-password-123',
      'john.doe'
    );
    console.log(`Account created: ${accountId1}`);

    // Scenario 2: Create another account (Test API)
    console.log('\n📝 Scenario 2: Creating external account for Test API...');
    console.log('-'.repeat(70));
    const accountId2 = await client.createAccount(
      userId,
      'test-api',
      'test_api_key_abc123456',
      undefined
    );
    console.log(`Account created: ${accountId2}`);

    // Scenario 3: Execute operations (call-through)
    console.log('\n🔄 Scenario 3: Executing operations via call-through...');
    console.log('-'.repeat(70));

    // AcmeERP: Get user info
    console.log('Operation: get-user-info');
    const userInfo = await client.executeOperation(accountId1, 'get-user-info', {});
    console.log('Result:', JSON.stringify(userInfo, null, 2));

    // AcmeERP: Fetch records
    console.log('\nOperation: fetch-records');
    const records = await client.executeOperation(accountId1, 'fetch-records', {
      filter: 'active',
    });
    console.log('Result:', JSON.stringify(records, null, 2));

    // Test API: Status check
    console.log('\nOperation: status');
    const status = await client.executeOperation(accountId2, 'status', {});
    console.log('Result:', JSON.stringify(status, null, 2));

    // Scenario 4: Validate credentials
    console.log('\n✓ Scenario 4: Validating credentials...');
    console.log('-'.repeat(70));
    const isValid = await client.validateAccount(accountId1);
    console.log(`Validation result: ${isValid ? 'VALID' : 'INVALID'}`);

    // Scenario 5: Get account details
    console.log('\n📊 Scenario 5: Retrieving account details...');
    console.log('-'.repeat(70));
    const account = await client.getAccount(accountId1);
    console.log('Account details:');
    console.log(`  Provider: ${account.provider}`);
    console.log(`  Username: ${account.username}`);
    console.log(`  Status: ${account.status}`);
    console.log(`  Last validated: ${account.lastValidatedAt}`);
    console.log(`  Created: ${account.createdAt}`);

    // Scenario 6: Rotate credentials
    console.log('\n🔄 Scenario 6: Rotating credentials...');
    console.log('-'.repeat(70));
    const newVersion = await client.rotateSecret(
      accountId1,
      'new-super-secret-password-456'
    );
    console.log(`Secret rotated to version: ${newVersion}`);

    // Verify rotation worked by executing another operation
    console.log('Verifying rotated credentials work...');
    const verifyResult = await client.executeOperation(
      accountId1,
      'get-user-info',
      {}
    );
    console.log('Verification successful:', JSON.stringify(verifyResult, null, 2));

    // Scenario 7: View audit logs
    console.log('\n📜 Scenario 7: Viewing audit logs...');
    console.log('-'.repeat(70));
    const auditLogs = await client.getAuditLogs(accountId1);
    console.log(`Found ${auditLogs.length} audit log entries:`);
    auditLogs.forEach((log, index) => {
      console.log(`  ${index + 1}. [${log.action}] ${log.result} - ${log.reasonCode} (${new Date(log.ts).toLocaleString()})`);
    });

    // Scenario 8: Revoke account
    console.log('\n🚫 Scenario 8: Revoking account...');
    console.log('-'.repeat(70));
    await client.revokeAccount(accountId2);
    console.log(`Account ${accountId2} revoked successfully`);

    // Verify revocation
    const revokedAccount = await client.getAccount(accountId2);
    console.log(`Account status: ${revokedAccount.status}`);

    // Summary
    console.log('\n' + '='.repeat(70));
    console.log('✓ Demo completed successfully!');
    console.log('='.repeat(70));
    console.log('\nDemonstrated operations:');
    console.log('  ✓ Create external accounts');
    console.log('  ✓ Execute operations (call-through)');
    console.log('  ✓ Validate credentials');
    console.log('  ✓ Rotate secrets');
    console.log('  ✓ View audit logs');
    console.log('  ✓ Revoke access');
    console.log('\nAll operations are logged in the audit trail.');
    console.log('Credentials are never stored in plaintext in the database.');
    console.log('All secrets are stored securely in Azure Key Vault.');
    console.log('='.repeat(70) + '\n');
  } catch (error) {
    console.error('\n❌ Demo failed:', error);
    if (axios.isAxiosError(error)) {
      console.error('Response:', error.response?.data);
    }
    process.exit(1);
  }
}

// Run demo if executed directly
if (require.main === module) {
  runDemo().catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
}

export { BrokerServiceClient };
