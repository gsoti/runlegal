import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

interface Config {
  port: number;
  nodeEnv: string;
  azure: {
    keyVaultUrl: string;
    tenantId?: string;
    clientId?: string;
    clientSecret?: string;
  };
  database: {
    url: string;
  };
  environment: string;
  tenantId: string;
  correlationIdHeader: string;
  logLevel: string;
}

const config: Config = {
  port: parseInt(process.env.PORT || '3000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  azure: {
    keyVaultUrl: process.env.AZURE_KEY_VAULT_URL || '',
    tenantId: process.env.AZURE_TENANT_ID,
    clientId: process.env.AZURE_CLIENT_ID,
    clientSecret: process.env.AZURE_CLIENT_SECRET,
  },
  database: {
    url: process.env.DATABASE_URL || '',
  },
  environment: process.env.ENVIRONMENT || 'dev',
  tenantId: process.env.TENANT_ID || 'default-tenant',
  correlationIdHeader: process.env.CORRELATION_ID_HEADER || 'x-correlation-id',
  logLevel: process.env.LOG_LEVEL || 'info',
};

export default config;
