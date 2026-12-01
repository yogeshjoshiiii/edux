import type { Request } from 'express';

export interface SuperAdminClaims {
  sub: string;
  scope: 'super-admin';
  jti: string;
  iat?: number;
  exp?: number;
}

export interface SuperAdminRequest extends Request {
  superAdmin?: {
    id: string;
    email: string;
    displayName: string;
    mustChangePassword: boolean;
    tokenHash: string;
  };
}
