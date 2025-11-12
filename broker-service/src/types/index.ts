import { Request } from 'express';

// Extended Express Request with correlation ID
export interface BrokerRequest extends Request {
  correlationId: string;
}

// API Request/Response Types
export interface CreateExternalAccountRequest {
  user_id: string;
  provider: string;
  username?: string;
  credential: string;
  reason_code: string;
}

export interface CreateExternalAccountResponse {
  external_account_id: string;
}

export interface ExecuteOperationRequest {
  operation: string;
  params: Record<string, any>;
  reason_code: string;
}

export interface ExecuteOperationResponse {
  success: boolean;
  result?: any;
  error?: string;
}

export interface RotateSecretRequest {
  credential: string;
  reason_code: string;
}

export interface RotateSecretResponse {
  success: boolean;
  new_version: string;
}

export interface RevokeRequest {
  reason_code: string;
}

export interface RevokeResponse {
  success: boolean;
}

export interface ValidateRequest {
  reason_code: string;
}

export interface ValidateResponse {
  success: boolean;
  last_validated_at: string;
}

// Provider Configuration
export interface ProviderConfig {
  name: string;
  validateCredentials: (username: string | null, credential: string) => Promise<boolean>;
  executeOperation: (username: string | null, credential: string, operation: string, params: any) => Promise<any>;
  revokeCredentials?: (username: string | null, credential: string) => Promise<boolean>;
}

// Audit Log Entry
export interface AuditLogEntry {
  externalAccountId: string;
  action: 'requested' | 'connected' | 'used' | 'rotated' | 'revoked' | 'failed_use';
  actor: 'user' | 'system' | 'admin';
  reasonCode: string;
  reasonDetail?: string;
  correlationId: string;
  result: 'success' | 'failure';
  errorMessage?: string;
}
