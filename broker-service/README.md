# Credential Broker Service

A secure credential management service that uses Azure Key Vault as the system of record for storing and managing user credentials for external systems.

## Overview

This service implements the specification for storing and using user credentials for external systems with Azure Key Vault (Secrets). It provides a secure broker pattern where:

- **Credentials are never stored in plaintext** in the application database
- **Azure Key Vault** is the single source of truth for all secrets
- **Audit logging** tracks every credential operation
- **Managed Identity** (or Azure CLI for local dev) handles authentication
- **Provider abstraction** enables integration with multiple external systems

## Architecture

```
┌─────────────────┐
│  Application    │
│   Services      │
└────────┬────────┘
         │ API Calls (no direct Key Vault access)
         ▼
┌─────────────────┐
│ Credential      │
│ Broker Service  │◄──── System-assigned Managed Identity
└────────┬────────┘
         │
         ├──► Azure Key Vault (Secrets)
         │    - Stores encrypted credentials
         │    - Soft-delete enabled
         │    - Purge protection
         │
         ├──► PostgreSQL Database
         │    - Stores metadata only
         │    - Audit logs
         │    - Account references
         │
         └──► External Providers
              - AcmeERP, APIs, etc.
              - Call-through operations
```

## Features

- **Create/Update Credentials**: Validate and store credentials securely
- **Call-Through Operations**: Execute operations without exposing credentials
- **Credential Rotation**: Update secrets with versioning
- **Revocation**: Disconnect and delete credentials
- **Validation**: Test credentials with providers
- **Audit Trail**: Comprehensive logging of all operations
- **Secret Redaction**: Prevents accidental secret leakage in logs

## Prerequisites

- Node.js 18+
- PostgreSQL 14+
- Azure Key Vault (or Azure CLI for local development)
- Azure account with appropriate permissions

## Installation

```bash
# Install dependencies
npm install

# Copy environment configuration
cp .env.example .env

# Edit .env with your configuration
nano .env

# Generate Prisma client
npm run prisma:generate

# Run database migrations
npm run prisma:migrate
```

## Configuration

### Environment Variables

```env
# Server Configuration
PORT=3000
NODE_ENV=development

# Azure Key Vault Configuration
AZURE_KEY_VAULT_URL=https://kv-dev-external-accounts.vault.azure.net/

# For local development with Azure CLI
# Just run: az login

# For production with Service Principal
# AZURE_TENANT_ID=your-tenant-id
# AZURE_CLIENT_ID=your-client-id
# AZURE_CLIENT_SECRET=your-client-secret

# Database Configuration
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/broker_db?schema=public

# Environment Settings
ENVIRONMENT=dev
TENANT_ID=default-tenant
```

### Azure Authentication

The service uses `DefaultAzureCredential` which automatically tries:

1. **Environment Variables** (Service Principal)
2. **Managed Identity** (in Azure)
3. **Azure CLI** (local development)

For local development:
```bash
az login
az account set --subscription <your-subscription-id>
```

## Database Setup

```bash
# Start PostgreSQL (using Docker)
docker run --name broker-postgres \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=broker_db \
  -p 5432:5432 \
  -d postgres:14

# Run migrations
npm run prisma:migrate

# (Optional) Open Prisma Studio to view data
npm run prisma:studio
```

## Usage

### Development Mode

```bash
npm run dev
```

### Production Build

```bash
npm run build
npm start
```

## API Endpoints

### Base URL: `http://localhost:3000`

### External Accounts

#### Create External Account
```http
POST /v1/external-accounts
Content-Type: application/json

{
  "user_id": "550e8400-e29b-41d4-a716-446655440001",
  "provider": "acme-erp",
  "username": "john.doe",
  "credential": "super-secret-password",
  "reason_code": "user_setup"
}

Response: 201 Created
{
  "external_account_id": "a1b2c3d4-..."
}
```

#### Execute Operation (Call-Through)
```http
POST /v1/external-accounts/:id/execute
Content-Type: application/json

{
  "operation": "get-user-info",
  "params": {},
  "reason_code": "user_request"
}

Response: 200 OK
{
  "success": true,
  "result": { ... }
}
```

#### Rotate Secret
```http
POST /v1/external-accounts/:id/rotate
Content-Type: application/json

{
  "credential": "new-secret-password",
  "reason_code": "user_initiated_rotation"
}

Response: 200 OK
{
  "success": true,
  "new_version": "abc123..."
}
```

#### Revoke Account
```http
POST /v1/external-accounts/:id/revoke
Content-Type: application/json

{
  "reason_code": "user_disconnect"
}

Response: 200 OK
{
  "success": true
}
```

#### Validate Account
```http
POST /v1/external-accounts/:id/validate
Content-Type: application/json

{
  "reason_code": "periodic_check"
}

Response: 200 OK
{
  "success": true,
  "last_validated_at": "2025-01-15T10:30:00Z"
}
```

#### Get Account Details
```http
GET /v1/external-accounts/:id

Response: 200 OK
{
  "id": "...",
  "userId": "...",
  "provider": "acme-erp",
  "username": "john.doe",
  "status": "active",
  "lastValidatedAt": "...",
  ...
}
```

#### Get Audit Logs
```http
GET /v1/external-accounts/:id/audit?limit=50

Response: 200 OK
{
  "logs": [
    {
      "action": "connected",
      "result": "success",
      "ts": "...",
      ...
    }
  ]
}
```

### Admin Endpoints

#### Health Check
```http
GET /v1/admin/health

Response: 200 OK
{
  "status": "healthy",
  "timestamp": "..."
}
```

#### List Providers
```http
GET /v1/admin/providers

Response: 200 OK
{
  "providers": ["acme-erp", "test-api"]
}
```

## Security Features

### Threat Mitigation

| Threat | Control |
|--------|---------|
| DB breach exposes secrets | Secrets not in DB; only in Azure Key Vault |
| Compromised app service | Only Broker has Key Vault permissions |
| Secret in logs | Automatic redaction of secret-like patterns |
| Replay/overuse | Audit logging with reason codes |

### Secret Redaction

The service automatically redacts:
- Base64 strings > 20 characters
- Hex strings > 20 characters
- Password/key/secret/token patterns

### Audit Logging

Every operation is logged with:
- Action type
- Actor (user/system/admin)
- Reason code
- Correlation ID
- Result (success/failure)
- Timestamp

## Adding New Providers

Edit `src/services/providerService.ts`:

```typescript
this.registerProvider({
  name: 'my-provider',
  validateCredentials: async (username, credential) => {
    // Validate with provider API
    return true;
  },
  executeOperation: async (username, credential, operation, params) => {
    // Execute operation
    return result;
  },
  revokeCredentials: async (username, credential) => {
    // Optional: revoke with provider
    return true;
  },
});
```

## Deployment

### Azure App Service

1. Create App Service with System-assigned Managed Identity
2. Grant Key Vault permissions to the Managed Identity:
   ```bash
   az role assignment create \
     --assignee <managed-identity-principal-id> \
     --role "Key Vault Secrets User" \
     --scope <key-vault-resource-id>
   ```
3. Configure environment variables
4. Deploy application

### Docker

```bash
docker build -t broker-service .
docker run -p 3000:3000 \
  -e AZURE_KEY_VAULT_URL=... \
  -e DATABASE_URL=... \
  broker-service
```

## Monitoring

### Logs

- Application logs: Console output (JSON in production)
- Key Vault logs: Azure Monitor / Log Analytics
- Audit logs: Database table `external_account_audit`

### Alerts (to be configured in Azure)

- Spike in `SecretGet` operations
- Access by non-Broker principal
- Frequent `failed_use` events

## Development

### Project Structure

```
broker-service/
├── src/
│   ├── config/          # Configuration management
│   ├── middleware/      # Express middleware
│   ├── routes/          # API routes
│   ├── services/        # Business logic
│   │   ├── brokerService.ts      # Main orchestration
│   │   ├── keyVaultService.ts    # Azure Key Vault
│   │   ├── auditService.ts       # Audit logging
│   │   └── providerService.ts    # Provider integrations
│   ├── types/           # TypeScript types
│   └── index.ts         # Application entry
├── prisma/
│   └── schema.prisma    # Database schema
└── package.json
```

### Testing

```bash
# Run the dummy app to test all operations
cd ../dummy-app
npm install
npm run demo
```

## Specification Compliance

This implementation follows the specification document:
- ✅ Section 4: Data Model (Application DB)
- ✅ Section 5: Azure Resources & Naming
- ✅ Section 7: Broker API (internal)
- ✅ Section 8: Secret Lifecycle in AKV
- ✅ Section 11: Observability & Auditing
- ✅ Section 12: Secrets Hygiene in Code
- ✅ Section 17: Example Implementations

## License

MIT

## Support

For issues and questions, please refer to the specification document or contact the platform team.
