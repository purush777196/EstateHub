import { Prisma } from '@prisma/client';
import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { parseEnv } from '../src/config/env.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { validate } from '../src/middleware/validate.js';
import { healthRepository } from '../src/repositories/health.repository.js';
import { ApiError } from '../src/utils/apiError.js';
import { buildPaginationMeta, parsePagination } from '../src/utils/pagination.js';
import { hashPassword, signAuthToken, verifyPassword } from '../src/utils/security.js';

describe('EstateHub Backend Foundation', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('returns 200 and service status on GET /api/health', async () => {
    const app = createApp();
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toBe('EstateHub API is running');
    expect(res.body.data.status).toBe('UP');
    expect(res.body.data.service).toBe('EstateHub Backend');
    expect(res.headers['x-request-id']).toBeTruthy();
  });

  it('returns 200 on GET /api/ready when PostgreSQL responds', async () => {
    vi.spyOn(healthRepository, 'pingDatabase').mockResolvedValueOnce(true);
    const app = createApp();
    const res = await request(app).get('/api/ready');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.database).toBe('CONNECTED');
  });

  it('returns 503 on GET /api/ready when PostgreSQL is unavailable without leaking secrets', async () => {
    vi.spyOn(healthRepository, 'pingDatabase').mockResolvedValueOnce(false);
    const app = createApp();
    const res = await request(app).get('/api/ready');

    expect(res.status).toBe(503);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toBe('Database connection unavailable');
    expect(JSON.stringify(res.body)).not.toContain('postgresql://');
  });

  it('returns structured 404 for unknown routes', async () => {
    const app = createApp();
    const res = await request(app).get('/api/non-existent-endpoint');

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toContain('Route not found');
  });

  it('returns 400 for malformed JSON payloads', async () => {
    const app = createApp();
    const res = await request(app)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{"invalidJson": ');

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toBe('Malformed JSON request body');
  });

  it('validates requests with Zod middleware and formats errors consistently', async () => {
    const testApp = express();
    testApp.use(express.json());
    testApp.post(
      '/test-validate',
      validate({
        body: z.object({
          city: z.string().min(2),
          budget: z.number().positive(),
        }),
      }),
      (_req, res) => res.json({ success: true }),
    );
    testApp.use(errorHandler);

    const badRes = await request(testApp)
      .post('/test-validate')
      .send({ city: 'A', budget: -10 });

    expect(badRes.status).toBe(400);
    expect(badRes.body.success).toBe(false);
    expect(badRes.body.message).toBe('Validation failed');
    expect(badRes.body.errors.length).toBe(2);
  });

  it('maps ApiError and Prisma errors in centralized error handler', async () => {
    const testApp = express();
    testApp.get('/err-api', () => {
      throw ApiError.notFound('Property not found');
    });
    testApp.get('/err-prisma-dup', () => {
      throw new Prisma.PrismaClientKnownRequestError('Unique failed', {
        code: 'P2002',
        clientVersion: '6.3.1',
        meta: { target: ['email'] },
      });
    });
    testApp.use(errorHandler);

    const notFoundRes = await request(testApp).get('/err-api');
    expect(notFoundRes.status).toBe(404);
    expect(notFoundRes.body.message).toBe('Property not found');

    const dupRes = await request(testApp).get('/err-prisma-dup');
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.success).toBe(false);
    expect(dupRes.body.message).toContain('Duplicate');
  });

  it('enforces bounded pagination limits and calculates metadata', () => {
    const bounded = parsePagination({ page: '-3', limit: '999' }, { maxLimit: 50 });
    expect(bounded).toEqual({ page: 1, limit: 50, skip: 0 });

    const pageTwo = parsePagination({ page: '2', limit: '10' });
    expect(pageTwo).toEqual({ page: 2, limit: 10, skip: 10 });

    expect(buildPaginationMeta(2, 10, 25)).toEqual({
      page: 2,
      limit: 10,
      total: 25,
      totalPages: 3,
    });
  });

  it('validates environment variables and rejects invalid database URLs', () => {
    const valid = parseEnv({
      NODE_ENV: 'development',
      PORT: '5000',
      DATABASE_URL: 'postgresql://postgres:secret@localhost:5432/estatehub_db',
      FRONTEND_URL: 'http://localhost:5173',
    });
    expect(valid.PORT).toBe(5000);

    expect(() =>
      parseEnv({
        NODE_ENV: 'development',
        PORT: '5000',
        DATABASE_URL: 'mysql://localhost:3306/bad',
      }),
    ).toThrow(/Invalid environment configuration/);
  });

  it('hashes passwords securely and enforces auth + RBAC on protected dashboard routes', async () => {
    const hashed = hashPassword('SecretPass123!');
    expect(verifyPassword('SecretPass123!', hashed)).toBe(true);
    expect(verifyPassword('WrongPass', hashed)).toBe(false);

    const app = createApp();
    const unauth = await request(app).get('/api/buyer/profile');
    expect(unauth.status).toBe(401);

    const sellerToken = signAuthToken({
      sub: '00000000-0000-0000-0000-000000000002',
      email: 'seller@estatehub.demo',
      role: 'SELLER',
    });
    const forbiddenBuyer = await request(app)
      .get('/api/buyer/profile')
      .set('Authorization', `Bearer ${sellerToken}`);
    expect(forbiddenBuyer.status).toBe(403);

    const buyerToken = signAuthToken({
      sub: '00000000-0000-0000-0000-000000000001',
      email: 'buyer@estatehub.demo',
      role: 'BUYER',
    });
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValueOnce({
      id: '00000000-0000-0000-0000-000000000001',
      email: 'buyer@estatehub.demo',
      phone: '+91 98480 12345',
      role: 'BUYER',
      profile: {
        fullName: 'Aarav Reddy',
        city: 'Vijayawada',
        address: 'Benz Circle',
        preferredPropertyType: 'APARTMENT',
        preferredLocation: 'Vijayawada',
        budgetMin: new Prisma.Decimal(4000000),
        budgetMax: new Prisma.Decimal(15000000),
        preferredBedrooms: 3,
        preferredFurnishing: 'SEMI_FURNISHED',
      },
    } as never);

    const buyerProfileRes = await request(app)
      .get('/api/buyer/profile')
      .set('Authorization', `Bearer ${buyerToken}`);
    expect(buyerProfileRes.status).toBe(200);
    expect(buyerProfileRes.body.data.fullName).toBe('Aarav Reddy');
  });

  it('computes deterministic valuation on POST /api/analytics/valuation for authorized roles', async () => {
    const app = createApp();
    const token = signAuthToken({
      sub: '00000000-0000-0000-0000-000000000011',
      email: 'analytics@estatehub.demo',
      role: 'ANALYTICS_MANAGER',
    });

    const res = await request(app)
      .post('/api/analytics/valuation')
      .set('Authorization', `Bearer ${token}`)
      .send({
        city: 'Hyderabad',
        category: 'APARTMENT',
        areaSqFt: 1500,
        bedrooms: 3,
        propertyAgeYears: 2,
        furnishing: 'SEMI_FURNISHED',
        amenitiesCount: 4,
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.estimatedPrice).toBeGreaterThan(0);
  });
});
