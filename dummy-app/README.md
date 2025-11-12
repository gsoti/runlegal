# Dummy Application - Credential Broker Service Demo

A demonstration application that showcases all features of the Credential Broker Service.

## Overview

This dummy application demonstrates how to integrate with the Credential Broker Service to:
- Store external credentials securely
- Execute operations using stored credentials
- Rotate and revoke credentials
- View audit trails

## Features Demonstrated

1. **Create External Accounts**: Store credentials for multiple providers
2. **Call-Through Operations**: Execute operations without handling credentials
3. **Credential Validation**: Verify credentials are still valid
4. **Secret Rotation**: Update credentials with versioning
5. **Account Revocation**: Disconnect and delete credentials
6. **Audit Log Retrieval**: View complete operation history

## Prerequisites

- Node.js 18+
- Running Broker Service (see `../broker-service/README.md`)

## Installation

```bash
# Install dependencies
npm install

# Copy environment configuration
cp .env.example .env

# Edit .env if needed
nano .env
```

## Configuration

### Environment Variables

```env
# Broker Service Configuration
BROKER_SERVICE_URL=http://localhost:3000

# Demo User Configuration
DEMO_USER_ID=550e8400-e29b-41d4-a716-446655440001
```

## Usage

### Run the Demo

```bash
npm run demo
```

### Expected Output

```
=======================================================================
🎭 Credential Broker Service - Demo Application
=======================================================================
Broker Service: http://localhost:3000
Demo User ID: 550e8400-e29b-41d4-a716-446655440001
=======================================================================

📝 Scenario 1: Creating external account for AcmeERP...
----------------------------------------------------------------------
✓ POST /v1/external-accounts - 201
Account created: a1b2c3d4-...

📝 Scenario 2: Creating external account for Test API...
----------------------------------------------------------------------
✓ POST /v1/external-accounts - 201
Account created: e5f6g7h8-...

🔄 Scenario 3: Executing operations via call-through...
----------------------------------------------------------------------
Operation: get-user-info
✓ POST /v1/external-accounts/a1b2c3d4-.../execute - 200
Result: {
  "success": true,
  "result": {
    "username": "john.doe",
    "email": "john.doe@acme.com",
    "status": "active"
  }
}

... (more scenarios)

=======================================================================
✓ Demo completed successfully!
=======================================================================

Demonstrated operations:
  ✓ Create external accounts
  ✓ Execute operations (call-through)
  ✓ Validate credentials
  ✓ Rotate secrets
  ✓ View audit logs
  ✓ Revoke access

All operations are logged in the audit trail.
Credentials are never stored in plaintext in the database.
All secrets are stored securely in Azure Key Vault.
=======================================================================
```

## Demo Scenarios

### Scenario 1: Create AcmeERP Account
Creates an external account with username/password for the AcmeERP system.

### Scenario 2: Create Test API Account
Creates an external account with API key for a test API.

### Scenario 3: Execute Operations
Demonstrates call-through pattern:
- Get user info from AcmeERP
- Fetch records from AcmeERP
- Check status of Test API

### Scenario 4: Validate Credentials
Tests that stored credentials are still valid with the provider.

### Scenario 5: View Account Details
Retrieves account metadata (without credentials).

### Scenario 6: Rotate Credentials
Updates credentials and verifies the new credentials work.

### Scenario 7: View Audit Logs
Shows complete audit trail for all operations.

### Scenario 8: Revoke Account
Disconnects and revokes access to external system.

## Using the Client Library

```typescript
import { BrokerServiceClient } from './src/index';

const client = new BrokerServiceClient('http://localhost:3000');

// Create account
const accountId = await client.createAccount(
  userId,
  'acme-erp',
  'password123',
  'john.doe'
);

// Execute operation
const result = await client.executeOperation(
  accountId,
  'get-user-info',
  {}
);

// Rotate credentials
const newVersion = await client.rotateSecret(
  accountId,
  'new-password456'
);

// Revoke access
await client.revokeAccount(accountId);
```

## Integration Guide

### Step 1: Initialize Client

```typescript
const client = new BrokerServiceClient(process.env.BROKER_SERVICE_URL);
```

### Step 2: Store Credentials

When a user connects an external account:

```typescript
try {
  const accountId = await client.createAccount(
    user.id,
    'external-system',
    userProvidedCredential,
    userProvidedUsername
  );

  // Store accountId in your database
  await db.userConnections.create({
    userId: user.id,
    externalAccountId: accountId,
    provider: 'external-system'
  });
} catch (error) {
  // Handle validation failure
  console.error('Invalid credentials');
}
```

### Step 3: Use Credentials

When you need to perform an operation:

```typescript
try {
  const result = await client.executeOperation(
    accountId,
    'fetch-data',
    { startDate: '2025-01-01', endDate: '2025-01-31' }
  );

  // Use result
  processData(result.result);
} catch (error) {
  // Handle operation failure
  console.error('Operation failed');
}
```

### Step 4: Handle Rotation

When a user wants to update credentials:

```typescript
try {
  const newVersion = await client.rotateSecret(
    accountId,
    newCredential
  );

  console.log(`Credentials updated to version ${newVersion}`);
} catch (error) {
  console.error('Rotation failed');
}
```

### Step 5: Handle Disconnection

When a user disconnects:

```typescript
try {
  await client.revokeAccount(accountId);

  // Remove from your database
  await db.userConnections.delete({
    externalAccountId: accountId
  });
} catch (error) {
  console.error('Revocation failed');
}
```

## Security Best Practices

### Do's
✅ Always use correlation IDs for tracing
✅ Handle errors gracefully
✅ Log operations for debugging
✅ Validate user input before sending to broker
✅ Use reason codes that describe the business context

### Don'ts
❌ Never log credentials or API responses containing secrets
❌ Don't store credentials in your application
❌ Don't bypass the broker to access Key Vault directly
❌ Don't cache credentials long-term

## Troubleshooting

### Connection Refused
Ensure the broker service is running:
```bash
cd ../broker-service
npm run dev
```

### Invalid Credentials
The dummy providers have basic validation:
- AcmeERP: Password must be at least 8 characters
- Test API: API key must start with "test_" and be > 10 characters

### Database Errors
Ensure PostgreSQL is running and migrations are applied:
```bash
cd ../broker-service
npm run prisma:migrate
```

## Development

### Project Structure

```
dummy-app/
├── src/
│   └── index.ts          # Demo application and client library
├── package.json
├── tsconfig.json
└── .env.example
```

### Extending the Demo

Add new scenarios by adding functions to `src/index.ts`:

```typescript
async function customScenario(client: BrokerServiceClient) {
  console.log('\n🎯 Custom Scenario...');
  // Your code here
}

// Add to runDemo()
await customScenario(client);
```

## License

MIT
