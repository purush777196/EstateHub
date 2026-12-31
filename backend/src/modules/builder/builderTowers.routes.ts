import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  addTowerFloor,
  createProjectTower,
  deleteProjectTower,
  deleteTowerFloor,
  floorItemParamsSchema,
  floorSchema,
  listProjectTowers,
  towerItemParamsSchema,
  towerParamsSchema,
  towerSchema,
} from './builderTowers.service.js';

const router = Router({ mergeParams: true });
router.use(requireAuth, requireRole('BUILDER'));

router.get('/', validate({ params: towerParamsSchema }), async (req, res, next) => {
  try {
    const towers = await listProjectTowers(
      (req as RequestWithMeta).user!.id,
      req.params.projectId as string,
    );
    sendSuccess(res, towers, 'Project towers retrieved');
  } catch (error) {
    next(error);
  }
});

router.post(
  '/',
  validate({ params: towerParamsSchema, body: towerSchema }),
  async (req, res, next) => {
    try {
      const tower = await createProjectTower(
        (req as RequestWithMeta).user!.id,
        req.params.projectId as string,
        req.body,
      );
      sendSuccess(res, tower, 'Tower created', 201);
    } catch (error) {
      next(error);
    }
  },
);

router.post(
  '/:towerId/floors',
  validate({ params: towerItemParamsSchema, body: floorSchema }),
  async (req, res, next) => {
    try {
      const tower = await addTowerFloor(
        (req as RequestWithMeta).user!.id,
        req.params.projectId as string,
        req.params.towerId as string,
        req.body.floorNumber,
      );
      sendSuccess(res, tower, 'Floor added', 201);
    } catch (error) {
      next(error);
    }
  },
);

router.delete(
  '/:towerId/floors/:floorNumber',
  validate({ params: floorItemParamsSchema }),
  async (req, res, next) => {
    try {
      const tower = await deleteTowerFloor(
        (req as RequestWithMeta).user!.id,
        req.params.projectId as string,
        req.params.towerId as string,
        Number(req.params.floorNumber),
      );
      sendSuccess(res, tower, 'Floor deleted');
    } catch (error) {
      next(error);
    }
  },
);

router.delete(
  '/:towerId',
  validate({ params: towerItemParamsSchema }),
  async (req, res, next) => {
    try {
      const result = await deleteProjectTower(
        (req as RequestWithMeta).user!.id,
        req.params.projectId as string,
        req.params.towerId as string,
      );
      sendSuccess(res, result, 'Tower deleted');
    } catch (error) {
      next(error);
    }
  },
);

export default router;
