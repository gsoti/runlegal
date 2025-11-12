import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import config from './config';
import { correlationIdMiddleware } from './middleware/correlationId';
import { errorHandler } from './middleware/errorHandler';
import externalAccountsRouter from './routes/externalAccounts';
import adminRouter from './routes/admin';
import brokerService from './services/brokerService';
import auditService from './services/auditService';

/**
 * Credential Broker Service
 * Main application entry point
 *
 * Implements Azure Key Vault Credential Broker as per specification
 */

const app = express();

// Security middleware
app.use(helmet());
app.use(cors());

// Request parsing
app.use(express.json({ limit: '10kb' })); // Limit payload size for security

// Logging middleware (redacted)
if (config.nodeEnv !== 'test') {
  app.use(
    morgan('combined', {
      skip: (req) => {
        // Skip logging request bodies that might contain secrets
        return req.path.includes('/external-accounts') && req.method === 'POST';
      },
    })
  );
}

// Correlation ID middleware
app.use(correlationIdMiddleware);

// Routes
app.use('/v1/external-accounts', externalAccountsRouter);
app.use('/v1/admin', adminRouter);

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    service: 'Credential Broker Service',
    version: '1.0.0',
    status: 'running',
    timestamp: new Date().toISOString(),
  });
});

// Error handling middleware (must be last)
app.use(errorHandler);

// Graceful shutdown handler
const gracefulShutdown = async () => {
  console.log('\n[Server] Shutting down gracefully...');

  // Close database connections
  await brokerService.disconnect();
  await auditService.disconnect();

  console.log('[Server] Cleanup complete. Exiting.');
  process.exit(0);
};

process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);

// Start server
const server = app.listen(config.port, () => {
  console.log('='.repeat(60));
  console.log('🔐 Credential Broker Service');
  console.log('='.repeat(60));
  console.log(`Environment: ${config.nodeEnv}`);
  console.log(`Port: ${config.port}`);
  console.log(`Key Vault: ${config.azure.keyVaultUrl}`);
  console.log(`Tenant ID: ${config.tenantId}`);
  console.log('='.repeat(60));
  console.log(`Server is running at http://localhost:${config.port}`);
  console.log('='.repeat(60));
});

export default app;
