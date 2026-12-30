import type { NextFunction, Request, Response } from 'express';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import type { UpdateBuyerProfileInput } from './buyer.schema.js';
import { buyerProfileService } from './buyer.service.js';

export const buyerProfileController = {
  async getProfile(req: Request, res: Response, next: NextFunction) {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const profile = await buyerProfileService.getBuyerProfile(authUser.id);
      return sendSuccess(res, profile, 'Buyer profile retrieved successfully');
    } catch (err) {
      next(err);
    }
  },

  async updateProfile(req: Request, res: Response, next: NextFunction) {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const input = req.body as UpdateBuyerProfileInput;
      const profile = await buyerProfileService.updateBuyerProfile(
        authUser.id,
        authUser.role,
        input,
        reqMeta.requestId,
      );
      return sendSuccess(res, profile, 'Buyer profile and preferences updated successfully');
    } catch (err) {
      next(err);
    }
  },
};
