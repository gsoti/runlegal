# Azure Key Vault Credential Broker - Implementation

This repository contains a complete implementation of the Azure Key Vault Credential Broker Service as specified in the "Store & Use User Credentials for External Systems with Azure Key Vault (Secrets)" specification.

## Overview

This implementation provides a secure, production-ready system for managing user credentials for external systems using Azure Key Vault as the system of record.

### Key Features

- **Zero Plaintext Storage**: Credentials never touch the application database
- **Azure Key Vault Integration**: All secrets stored in Azure Key Vault with soft-delete and purge protection
- **Managed Identity**: Secure authentication using Azure Managed Identity
- **Call-Through Pattern**: Execute operations without exposing credentials to application services
- **Comprehensive Audit Trail**: Every operation logged with correlation IDs
- **Secret Redaction**: Automatic prevention of secret leakage in logs
- **Provider Abstraction**: Easy integration with multiple external systems

## Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│                         Application Layer                         │
│  (Your services, background jobs, API endpoints)                 │
└────────────────────────────┬─────────────────────────────────────┘
                             │ API Calls
                             ▼
┌──────────────────────────────────────────────────────────────────┐
│                    Credential Broker Service                      │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │   Routes &   │  │   Business   │  │    Audit     │          │
│  │  Validation  │─▶│    Logic     │─▶│   Logging    │          │
│  └──────────────┘  └──────────────┘  └──────────────┘          │
│                             │                                     │
│                    ┌────────┴────────┐                           │
│                    ▼                 ▼                           │
│          ┌──────────────┐  ┌──────────────┐                     │
│          │  Key Vault   │  │   Provider   │                     │
│          │   Service    │  │   Service    │                     │
│          └──────────────┘  └──────────────┘                     │
└──────────────┬────────────────────┬────────────────┬────────────┘
               │                    │                │
               ▼                    ▼                ▼
    ┌──────────────────┐  ┌─────────────┐  ┌─────────────┐
    │  Azure Key Vault │  │ PostgreSQL  │  │  External   │
    │    (Secrets)     │  │  Database   │  │  Providers  │
    │                  │  │  (Metadata) │  │  (AcmeERP)  │
    └──────────────────┘  └─────────────┘  └─────────────┘
```

## Repository Structure

```
.
├── broker-service/          # Main credential broker service
│   ├── src/
│   │   ├── config/          # Configuration management
│   │   ├── middleware/      # Express middleware
│   │   ├── routes/          # API route handlers
│   │   ├── services/        # Core business logic
│   │   │   ├── brokerService.ts      # Main orchestration
│   │   │   ├── keyVaultService.ts    # Azure Key Vault integration
│   │   │   ├── auditService.ts       # Audit logging
│   │   │   └── providerService.ts    # External provider integrations
│   │   ├── types/           # TypeScript type definitions
│   │   └── index.ts         # Application entry point
│   ├── prisma/
│   │   └── schema.prisma    # Database schema
│   └── README.md            # Broker service documentation
│
├── dummy-app/               # Demo application
│   ├── src/
│   │   └── index.ts         # Demo scenarios and client library
│   └── README.md            # Demo app documentation
│
└── README.md                # This file
```

## Quick Start

### Prerequisites

- Node.js 18 or higher
- PostgreSQL 14 or higher
- Azure account with Key Vault access (or Azure CLI for local dev)
- Git

### 1. Clone and Setup

```bash
# Clone the repository
git clone <repository-url>
cd runlegal

# Setup broker service
cd broker-service
npm install
cp .env.example .env
# Edit .env with your configuration

# Setup database
docker run --name broker-postgres \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=broker_db \
  -p 5432:5432 \
  -d postgres:14

# Run migrations
npm run prisma:migrate

# Start the broker service
npm run dev
```

### 2. Setup Azure (Local Development)

```bash
# Login to Azure
az login

# Set your subscription
az account set --subscription <your-subscription-id>

# Create a Key Vault (if you don't have one)
az keyvault create \
  --name kv-dev-external-accounts \
  --resource-group <your-resource-group> \
  --location <your-region>

# The broker service will use your Azure CLI credentials
```

### 3. Run the Demo

```bash
# In a new terminal
cd dummy-app
npm install
cp .env.example .env

# Run the demo
npm run demo
```

You should see output demonstrating all broker operations:
- Creating external accounts
- Executing operations (call-through)
- Validating credentials
- Rotating secrets
- Viewing audit logs
- Revoking access

## Components

### Broker Service

The core service that manages all credential operations. See [broker-service/README.md](broker-service/README.md) for detailed documentation.

**Key capabilities:**
- Create/update external accounts
- Execute operations using stored credentials
- Rotate secrets with versioning
- Revoke and disconnect accounts
- Validate credentials
- Comprehensive audit logging

### Dummy Application

A demonstration application showing how to integrate with the broker service. See [dummy-app/README.md](dummy-app/README.md) for usage examples.

**Demonstrates:**
- All broker API endpoints
- Error handling
- Correlation ID usage
- Best practices for integration

## API Documentation

### Base URL
```
http://localhost:3000
```

### Core Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/v1/external-accounts` | Create external account |
| POST | `/v1/external-accounts/:id/execute` | Execute operation (call-through) |
| POST | `/v1/external-accounts/:id/rotate` | Rotate credentials |
| POST | `/v1/external-accounts/:id/revoke` | Revoke access |
| POST | `/v1/external-accounts/:id/validate` | Validate credentials |
| GET | `/v1/external-accounts/:id` | Get account details |
| GET | `/v1/external-accounts/:id/audit` | Get audit logs |
| GET | `/v1/admin/health` | Health check |
| GET | `/v1/admin/providers` | List providers |

See [broker-service/README.md](broker-service/README.md#api-endpoints) for detailed API documentation.

## Database Schema

### external_accounts
Stores metadata about external accounts (not credentials).

| Column | Type | Description |
|--------|------|-------------|
| id | UUID | Primary key |
| userId | UUID | User identifier |
| provider | String | Provider name (e.g., "acme-erp") |
| username | String? | Username for the external system |
| kvSecretId | String | Azure Key Vault secret identifier |
| kvVersion | String | Current secret version |
| status | Enum | active, revoked, or errored |
| lastValidatedAt | DateTime? | Last successful validation |
| createdAt | DateTime | Creation timestamp |
| updatedAt | DateTime | Last update timestamp |

### external_account_audit
Append-only audit log for all operations.

| Column | Type | Description |
|--------|------|-------------|
| id | UUID | Primary key |
| externalAccountId | UUID | Foreign key to external_accounts |
| action | Enum | Operation type |
| actor | Enum | user, system, or admin |
| reasonCode | String | Business reason for operation |
| reasonDetail | String? | Additional context |
| correlationId | String | Request correlation ID |
| ts | DateTime | Timestamp |
| result | Enum | success or failure |
| errorMessage | String? | Error details if failed |

## Security

### Threat Mitigation

| Threat | Mitigation |
|--------|-----------|
| DB breach exposes secrets | Secrets stored only in Key Vault, not in DB |
| Compromised app service | Only broker has Key Vault access via RBAC |
| Insider access | PIM for admin roles, audit logging |
| Secret in logs | Automatic redaction, no request/response body logging |
| Replay/overuse | Audit trail with reason codes, correlation IDs |

### Secret Redaction

Automatically redacts in logs:
- Base64 strings > 20 characters
- Hex strings > 20 characters
- Password/key/secret/token patterns

### RBAC Model

```
Key Vault (kv-dev-external-accounts)
├── Broker Service Managed Identity
│   ├── Key Vault Secrets User (get/list)
│   └── Key Vault Secrets Officer (set)
└── Other Services: NO ACCESS
```

## Deployment

### Azure App Service

1. **Create App Service**
   ```bash
   az webapp create \
     --name broker-service-prod \
     --resource-group <rg> \
     --plan <app-service-plan> \
     --runtime "NODE:18-lts"
   ```

2. **Enable Managed Identity**
   ```bash
   az webapp identity assign \
     --name broker-service-prod \
     --resource-group <rg>
   ```

3. **Grant Key Vault Permissions**
   ```bash
   az role assignment create \
     --assignee <managed-identity-principal-id> \
     --role "Key Vault Secrets User" \
     --scope <key-vault-resource-id>
   ```

4. **Configure Environment Variables**
   ```bash
   az webapp config appsettings set \
     --name broker-service-prod \
     --resource-group <rg> \
     --settings \
       AZURE_KEY_VAULT_URL=https://kv-prod-external-accounts.vault.azure.net/ \
       DATABASE_URL=<connection-string> \
       NODE_ENV=production
   ```

5. **Deploy**
   ```bash
   cd broker-service
   npm run build
   az webapp deploy --src-path dist --name broker-service-prod --resource-group <rg>
   ```

### Docker

```bash
cd broker-service
docker build -t broker-service:latest .
docker run -p 3000:3000 \
  -e AZURE_KEY_VAULT_URL=... \
  -e DATABASE_URL=... \
  broker-service:latest
```

## Monitoring & Observability

### Application Logs
- Console output (structured JSON in production)
- Correlation IDs for request tracing
- Automatic secret redaction

### Azure Monitor
- Key Vault diagnostic logs → Log Analytics
- Metrics: SecretGet, SecretSet operations
- Alerts: Anomalous access patterns

### Audit Database
- Complete operation history
- Queryable by account, user, correlation ID
- Retention: Per compliance requirements

### Recommended Alerts
- Spike in SecretGet operations
- Access by non-Broker principal (critical)
- High rate of failed_use events
- Key Vault availability issues

## Adding New Providers

Edit `broker-service/src/services/providerService.ts`:

```typescript
this.registerProvider({
  name: 'my-provider',

  // Required: Validate credentials
  validateCredentials: async (username, credential) => {
    const response = await fetch('https://my-provider.com/auth/verify', {
      headers: { 'Authorization': `Bearer ${credential}` }
    });
    return response.ok;
  },

  // Required: Execute operations
  executeOperation: async (username, credential, operation, params) => {
    switch (operation) {
      case 'get-data':
        return await fetchData(credential, params);
      case 'create-record':
        return await createRecord(credential, params);
      default:
        throw new Error(`Unknown operation: ${operation}`);
    }
  },

  // Optional: Revoke credentials with provider
  revokeCredentials: async (username, credential) => {
    await fetch('https://my-provider.com/auth/revoke', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${credential}` }
    });
    return true;
  }
});
```

## Testing

### Manual Testing with Demo App
```bash
cd dummy-app
npm run demo
```

### Integration Testing
```bash
cd broker-service
npm test  # (tests not included in this demo)
```

### Test with cURL

```bash
# Create account
curl -X POST http://localhost:3000/v1/external-accounts \
  -H "Content-Type: application/json" \
  -d '{
    "user_id": "550e8400-e29b-41d4-a716-446655440001",
    "provider": "acme-erp",
    "username": "john.doe",
    "credential": "password123",
    "reason_code": "user_setup"
  }'

# Execute operation
curl -X POST http://localhost:3000/v1/external-accounts/{id}/execute \
  -H "Content-Type: application/json" \
  -d '{
    "operation": "get-user-info",
    "params": {},
    "reason_code": "user_request"
  }'
```

## Compliance

This implementation follows the specification sections:
- ✅ Section 2: High-Level Architecture
- ✅ Section 4: Data Model (Application DB)
- ✅ Section 5: Azure Resources & Naming
- ✅ Section 6: Identities & Permissions (RBAC)
- ✅ Section 7: Broker API (internal)
- ✅ Section 8: Secret Lifecycle in AKV
- ✅ Section 11: Observability & Auditing
- ✅ Section 12: Secrets Hygiene in Code
- ✅ Section 17: Example Implementations

## Troubleshooting

### Common Issues

**"Failed to authenticate to Azure"**
- Run `az login` for local development
- Verify Managed Identity is assigned in production
- Check RBAC permissions on Key Vault

**"Database connection failed"**
- Verify PostgreSQL is running
- Check DATABASE_URL in .env
- Run migrations: `npm run prisma:migrate`

**"Provider validation failed"**
- Check provider credentials format
- AcmeERP: password ≥ 8 characters
- Test API: key starts with "test_" and > 10 characters

**"Secret not found in Key Vault"**
- Verify Key Vault URL in .env
- Check secret naming convention
- Ensure broker has read permissions

## Contributing

This is a reference implementation. For production use:
1. Add comprehensive error handling
2. Implement rate limiting
3. Add authentication/authorization
4. Configure Azure Monitor alerts
5. Set up CI/CD pipelines
6. Add comprehensive test coverage

## License

MIT

## Support

For questions or issues:
1. Check the [broker-service README](broker-service/README.md)
2. Check the [dummy-app README](dummy-app/README.md)
3. Review the specification document
4. Contact the platform team

---

**Built with ❤️ following Azure security best practices**