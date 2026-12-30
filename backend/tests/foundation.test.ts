import { Prisma } from '@prisma/client';
import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { validate } from '../src/middleware/validate.js';
import { healthRepository } from '../src/repositories/health.repository.js';
import { ApiError } from '../src/utils/apiError.js';
import { buildPaginationMeta, parsePagination } from '../src/utils/pagination.js';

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
});
