import { PropertyCategory, type UserRole } from '@prisma/client';
import { Router, type Request } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { ApiError } from '../../utils/apiError.js';
import { sendPaginated, sendSuccess } from '../../utils/apiResponse.js';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination.js';

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

notificationsRouter.get('/', async (req: Request, res, next) => {
  try {
    const user = (req as RequestWithMeta).user!;
    const items = await prisma.notification.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return sendSuccess(res, items, 'Notifications fetched');
  } catch (err) {
    next(err);
  }
});

notificationsRouter.patch('/:id/read', async (req: Request, res, next) => {
  try {
    const user = (req as RequestWithMeta).user!;
    const existing = await prisma.notification.findUnique({ where: { id: String(req.params.id) } });
    if (!existing) throw ApiError.notFound('Notification not found');
    if (existing.userId !== user.id && user.role !== 'SUPER_ADMIN') {
      throw new ApiError(403, 'Cannot modify another user notification');
    }
    const updated = await prisma.notification.update({
      where: { id: existing.id },
      data: { isRead: true, readAt: new Date() },
    });
    return sendSuccess(res, updated, 'Notification marked as read');
  } catch (err) {
    next(err);
  }
});

const valuationSchema = z.object({
  city: z.string().trim().min(2),
  category: z.nativeEnum(PropertyCategory),
  areaSqFt: z.number().positive(),
  bedrooms: z.number().int().min(0).max(10).default(2),
  propertyAgeYears: z.number().int().min(0).max(100).default(1),
  furnishing: z.enum(['UNFURNISHED', 'SEMI_FURNISHED', 'FURNISHED']).default('SEMI_FURNISHED'),
  amenitiesCount: z.number().int().min(0).max(20).default(3),
});

const CITY_PSF: Record<string, number> = {
  Mumbai: 19500,
  Delhi: 14200,
  Bengaluru: 9800,
  Hyderabad: 8400,
  Chennai: 7900,
  Pune: 7600,
  Visakhapatnam: 6200,
  Vijayawada: 5600,
  Amaravati: 5400,
  Guntur: 4500,
};

export const analyticsRouter = Router();
analyticsRouter.use(requireAuth, requireRole('ANALYTICS_MANAGER', 'BUYER', 'AGENT', 'SUPER_ADMIN'));

analyticsRouter.post('/valuation', validate({ body: valuationSchema }), (req, res) => {
  const input = req.body as z.infer<typeof valuationSchema>;
  const basePsf = CITY_PSF[input.city] ?? 6000;
  const furnishingFactor =
    input.furnishing === 'FURNISHED' ? 1.12 : input.furnishing === 'SEMI_FURNISHED' ? 1.05 : 1;
  const ageDiscount = Math.max(0.78, 1 - input.propertyAgeYears * 0.015);
  const pricePerSqFt = Math.round(basePsf * furnishingFactor * ageDiscount);
  const estimatedPrice = Math.round(pricePerSqFt * input.areaSqFt);
  return sendSuccess(
    res,
    {
      estimatedPrice,
      minEstimate: Math.round(estimatedPrice * 0.92),
      maxEstimate: Math.round(estimatedPrice * 1.08),
      pricePerSqFt,
      disclaimer: 'Deterministic server-side demo valuation (FastAPI ML integration planned).',
    },
    'Valuation calculated',
  );
});

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole('SUPER_ADMIN'));

adminRouter.get('/overview', async (_req, res, next) => {
  try {
    const [usersCount, propertiesCount, auditCount] = await Promise.all([
      prisma.user.count(),
      prisma.property.count(),
      prisma.auditLog.count(),
    ]);
    return sendSuccess(
      res,
      { usersCount, propertiesCount, auditCount },
      'Admin platform overview fetched',
    );
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/users', async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const [users, total] = await Promise.all([
      prisma.user.findMany({
        skip,
        take: limit,
        select: { id: true, email: true, role: true, status: true, createdAt: true, profile: true },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.user.count(),
    ]);
    return sendPaginated(res, users, buildPaginationMeta(page, limit, total));
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/audit-logs', async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({ skip, take: limit, orderBy: { createdAt: 'desc' } }),
      prisma.auditLog.count(),
    ]);
    return sendPaginated(res, logs, buildPaginationMeta(page, limit, total));
  } catch (err) {
    next(err);
  }
});

export function createRoleDashboardRouter(role: UserRole, moduleLabel: string) {
  const router = Router();
  router.use(requireAuth, requireRole(role, 'SUPER_ADMIN'));
  router.get('/overview', (req: Request, res) => {
    const user = (req as RequestWithMeta).user!;
    return sendSuccess(
      res,
      {
        module: moduleLabel,
        authenticatedUserId: user.id,
        role: user.role,
        mode: 'BACKEND_FOUNDATION_CONNECTED',
      },
      `${moduleLabel} overview ready`,
    );
  });
  return router;
}
