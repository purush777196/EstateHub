import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { buildCorsOptions } from './config/cors.js';
import { env } from './config/env.js';
import { swaggerSpec } from './config/swagger.js';
import { API_CONSTANTS } from './constants/index.js';
import { errorHandler } from './middleware/errorHandler.js';
import { notFoundHandler } from './middleware/notFound.js';
import { apiRateLimiter } from './middleware/rateLimiter.js';
import { attachRequestId, requestLogger } from './middleware/requestLogger.js';
import apiRouter from './routes/index.js';
import { imageDirectory, imagePath } from './modules/seller/propertyMedia.storage.js';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(attachRequestId);
  app.use(helmet());
  app.use(cors(buildCorsOptions(env.FRONTEND_URL)));
  app.use(express.json({ limit: API_CONSTANTS.JSON_BODY_LIMIT }));
  app.use(express.urlencoded({ extended: true, limit: API_CONSTANTS.JSON_BODY_LIMIT }));
  app.use(requestLogger);
  app.get(imagePath + '/:file', (req, res, next) => {
    const file = req.params.file;
    if (typeof file !== 'string' || !/^[a-f0-9-]{36}\.webp$/.test(file)) return next();
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.sendFile(file, { root: imageDirectory }, error => {
      if (error) next('statusCode' in error && error.statusCode === 404 ? undefined : error);
    });
  });

  app.use(env.API_PREFIX, apiRateLimiter);
  app.use(`${env.API_PREFIX}/docs`, swaggerUi.serve, swaggerUi.setup(swaggerSpec));
  app.get(`${env.API_PREFIX}/docs.json`, (_req, res) => res.json(swaggerSpec));
  app.use(env.API_PREFIX, apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
