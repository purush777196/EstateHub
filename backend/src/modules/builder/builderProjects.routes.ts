import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  builderProjectSchema,
  builderProjectUpdateSchema,
  createBuilderProject,
  getBuilderProject,
  listBuilderProjects,
  projectIdParamSchema,
  updateBuilderProject,
} from './builderProjects.service.js';

const router = Router();
router.use(requireAuth, requireRole('BUILDER'));

router.get('/', async (req, res, next) => {
  try {
    const projects = await listBuilderProjects((req as RequestWithMeta).user!.id);
    sendSuccess(res, projects, 'Builder projects retrieved');
  } catch (error) {
    next(error);
  }
});

router.post('/', validate({ body: builderProjectSchema }), async (req, res, next) => {
  try {
    const project = await createBuilderProject((req as RequestWithMeta).user!.id, req.body);
    sendSuccess(res, project, 'Construction project created', 201);
  } catch (error) {
    next(error);
  }
});

router.get('/:id', validate({ params: projectIdParamSchema }), async (req, res, next) => {
  try {
    const project = await getBuilderProject(
      (req as RequestWithMeta).user!.id,
      req.params.id as string,
    );
    sendSuccess(res, project, 'Builder project retrieved');
  } catch (error) {
    next(error);
  }
});

router.patch(
  '/:id',
  validate({ params: projectIdParamSchema, body: builderProjectUpdateSchema }),
  async (req, res, next) => {
    try {
      const project = await updateBuilderProject(
        (req as RequestWithMeta).user!.id,
        req.params.id as string,
        req.body,
      );
      sendSuccess(res, project, 'Builder project updated');
    } catch (error) {
      next(error);
    }
  },
);

export default router;
