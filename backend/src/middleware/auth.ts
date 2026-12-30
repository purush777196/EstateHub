import type { UserRole } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import type { RequestWithMeta } from '../types/index.js';
import { ApiError } from '../utils/apiError.js';
import { verifyAuthToken } from '../utils/security.js';

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const authHeader = req.header('authorization');
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

  if (!bearerToken) {
    return next(new ApiError(401, 'Authentication required'));
  }

  const payload = verifyAuthToken(bearerToken);
  if (!payload) {
    return next(new ApiError(401, 'Invalid or expired authentication token'));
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
      return next(new ApiError(401, 'Authentication required'));
    }
    if (!allowedRoles.includes(user.role)) {
      return next(new ApiError(403, 'Insufficient role permissions for this resource'));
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
        return next(new ApiError(401, 'Authentication required'));
      }
      if (user.role === 'SUPER_ADMIN') {
        return next();
      }
      const ownerId = await resolveOwnerId(req);
      if (!ownerId) {
        return next(ApiError.notFound('Requested resource was not found'));
      }
      if (ownerId !== user.id) {
        return next(new ApiError(403, 'You do not have ownership access to this resource'));
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}
