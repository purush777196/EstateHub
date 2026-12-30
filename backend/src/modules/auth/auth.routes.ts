import { UserRole } from '@prisma/client';
import { Router, type Request } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { ApiError } from '../../utils/apiError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { hashPassword, signAuthToken, verifyPassword } from '../../utils/security.js';

const authRouter = Router();

const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(150),
  email: z.string().trim().email(),
  phone: z.string().trim().min(7).max(20).optional(),
  password: z.string().min(8).max(128),
  role: z.nativeEnum(UserRole).default(UserRole.BUYER),
  city: z.string().trim().max(100).optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

authRouter.post('/register', validate({ body: registerSchema }), async (req, res, next) => {
  try {
    const { fullName, email, phone, password, role, city } = req.body as z.infer<typeof registerSchema>;
    if (role === UserRole.SUPER_ADMIN) {
      throw new ApiError(403, 'Self-registration as SUPER_ADMIN is not allowed');
    }

    const passwordHash = hashPassword(password);
    const created = await prisma.user.create({
      data: {
        email: email.toLowerCase(),
        phone,
        passwordHash,
        role,
        status: 'ACTIVE',
        profile: {
          create: {
            fullName,
            city,
          },
        },
      },
      select: {
        id: true,
        email: true,
        phone: true,
        role: true,
        status: true,
        profile: true,
      },
    });

    const token = signAuthToken({ sub: created.id, email: created.email, role: created.role });
    return sendSuccess(res, { token, user: created }, 'Account registered successfully', 201);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', validate({ body: loginSchema }), async (req, res, next) => {
  try {
    const { email, password } = req.body as z.infer<typeof loginSchema>;
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      include: { profile: true },
    });

    if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
      throw new ApiError(401, 'Invalid email or password');
    }
    if (user.status === 'SUSPENDED') {
      throw new ApiError(403, 'Account is suspended');
    }

    const token = signAuthToken({ sub: user.id, email: user.email, role: user.role });
    return sendSuccess(
      res,
      {
        token,
        user: {
          id: user.id,
          email: user.email,
          phone: user.phone,
          role: user.role,
          status: user.status,
          profile: user.profile,
        },
      },
      'Authenticated successfully',
    );
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', requireAuth, async (req: Request, res, next) => {
  try {
    const authUser = (req as RequestWithMeta).user!;
    const user = await prisma.user.findUnique({
      where: { id: authUser.id },
      select: {
        id: true,
        email: true,
        phone: true,
        role: true,
        status: true,
        emailVerified: true,
        profile: true,
      },
    });
    if (!user) throw ApiError.notFound('User not found');
    return sendSuccess(res, user, 'Authenticated user fetched');
  } catch (err) {
    next(err);
  }
});

export default authRouter;
