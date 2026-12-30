import { EnquiryStatus } from '@prisma/client';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  requireAuth,
  requireBuyerProfileOwnership,
  requireOwnership,
  requireRole,
} from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { enquiriesService } from './enquiries.service.js';

export const createEnquirySchema = z.object({
  propertyId: z.string().trim().uuid('Valid property ID is required'),
  subject: z
    .string()
    .trim()
    .min(3, 'Subject must be at least 3 characters')
    .max(180, 'Subject cannot exceed 180 characters'),
  message: z
    .string()
    .trim()
    .min(10, 'Message must be at least 10 characters')
    .max(2000, 'Message cannot exceed 2000 characters'),
});

export const listEnquiriesQuerySchema = z.object({
  q: z.string().trim().max(150).optional().default(''),
  status: z
    .preprocess(
      (val) => (val === undefined || val === null || val === '' ? 'ALL' : String(val).trim().toUpperCase()),
      z.enum(['ALL', EnquiryStatus.PENDING, EnquiryStatus.RESPONDED, EnquiryStatus.CLOSED]),
    )
    .default('ALL'),
});

export const enquiryIdParamsSchema = z.object({
  id: z.string().trim().uuid('Invalid enquiry ID'),
});

const enquiriesRouter = Router();

enquiriesRouter.use(requireAuth, requireRole('BUYER', 'SUPER_ADMIN'));

const enforceBuyerAccount = requireBuyerProfileOwnership(async (req) => {
  const reqMeta = req as RequestWithMeta;
  const targetUserId = req.params.userId ? String(req.params.userId) : reqMeta.user?.id;
  if (!targetUserId) return null;
  return enquiriesService.findOwnerUserId(targetUserId);
});

const enforceEnquiryOwner = requireOwnership(async (req) => {
  return enquiriesService.findEnquiryBuyerId(String(req.params.id));
});

enquiriesRouter.post(
  '/',
  enforceBuyerAccount,
  validate({ body: createEnquirySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const body = req.body as z.infer<typeof createEnquirySchema>;
      const created = await enquiriesService.createEnquiry(
        authUser.id,
        authUser.role,
        body,
        reqMeta.requestId,
      );
      return sendSuccess(res, created, 'Property enquiry sent successfully', 201);
    } catch (err) {
      next(err);
    }
  },
);

enquiriesRouter.get(
  '/',
  enforceBuyerAccount,
  validate({ query: listEnquiriesQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const query = req.query as unknown as z.infer<typeof listEnquiriesQuerySchema>;
      const result = await enquiriesService.listEnquiries(authUser.id, query);
      return sendSuccess(res, result, 'Enquiries retrieved successfully');
    } catch (err) {
      next(err);
    }
  },
);

enquiriesRouter.get(
  '/:id',
  validate({ params: enquiryIdParamsSchema }),
  enforceEnquiryOwner,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const { id } = req.params as z.infer<typeof enquiryIdParamsSchema>;
      const enquiry = await enquiriesService.getEnquiryById(id, authUser.id, authUser.role);
      return sendSuccess(res, enquiry, 'Enquiry details retrieved successfully');
    } catch (err) {
      next(err);
    }
  },
);

export default enquiriesRouter;
