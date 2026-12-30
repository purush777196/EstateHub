import type { UserRole } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import type { RequestWithMeta } from '../types/index.js';
import { ApiError } from '../utils/apiError.js';
import { verifyAuthToken } from '../utils/security.js';

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const authHeader = req.header('authorization');
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

  if (!bearerToken) {
    return next(ApiError.unauthorized('Authentication required'));
  }

  const payload = verifyAuthToken(bearerToken);
  if (!payload) {
    return next(ApiError.unauthorized('Invalid or expired authentication token'));
  }

  (req as RequestWithMeta).user = {
    id: payload.sub,
    email: payload.email,
    role: payload.role,
  };
  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const user = (req as RequestWithMeta).user;
    if (!user) {
      return next(ApiError.unauthorized('Authentication required'));
    }
    if (!allowedRoles.includes(user.role)) {
      return next(ApiError.forbidden('Insufficient role permissions for this resource'));
    }
    next();
  };
}

export function requireOwnership(
  resolveOwnerId: (req: Request) => Promise<string | null>,
) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const user = (req as RequestWithMeta).user;
      if (!user) {
        return next(ApiError.unauthorized('Authentication required'));
      }
      if (user.role === 'SUPER_ADMIN') {
        return next();
      }
      const ownerId = await resolveOwnerId(req);
      if (!ownerId) {
        return next(ApiError.notFound('Requested resource was not found'));
      }
      if (ownerId !== user.id) {
        return next(ApiError.forbidden('You do not have ownership access to this resource'));
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

export const requireBuyerProfileOwnership = requireOwnership;
