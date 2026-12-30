import type { NextFunction, Request, Response } from 'express';
import { healthService } from '../services/health.service.js';
import { sendError, sendSuccess } from '../utils/apiResponse.js';

export const healthController = {
  getHealth(_req: Request, res: Response) {
    const data = healthService.getHealthStatus();
    return sendSuccess(res, data, 'EstateHub API is running', 200);
  },

  async getReady(_req: Request, res: Response, next: NextFunction) {
    try {
      const readiness = await healthService.getReadinessStatus();
      if (!readiness.ready) {
        return sendError(res, 503, 'Database connection unavailable');
      }
      return sendSuccess(res, readiness.payload, 'Database connection is ready', 200);
    } catch (err) {
      next(err);
    }
  },
};
