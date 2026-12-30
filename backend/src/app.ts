import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import buyerRouter from './modules/buyer/buyer.routes.js';
import { sendError, sendSuccess } from './utils/apiResponse.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(
    cors({
      origin: env.FRONTEND_URL.split(',').map((o) => o.trim()),
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  app.get(`${env.API_PREFIX}/health`, (_req, res) =>
    sendSuccess(res, { status: 'UP', service: 'EstateHub Backend' }, 'EstateHub API is running'),
  );

  app.use(`${env.API_PREFIX}/buyer`, buyerRouter);

  app.use((req, res) => sendError(res, 404, `Route not found: ${req.method} ${req.originalUrl}`));
  app.use(errorHandler);

  return app;
}
