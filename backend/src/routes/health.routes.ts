import { Router } from 'express';
import { healthController } from '../controllers/health.controller.js';

const healthRouter = Router();

healthRouter.get('/health', healthController.getHealth);
healthRouter.get('/ready', healthController.getReady);

export default healthRouter;
