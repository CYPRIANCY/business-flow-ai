import { Router, type RequestHandler } from 'express';
import { requireAuth, requireWorkspace } from '../../middleware/auth.js';
import { requireSameOrigin } from '../../middleware/csrfOrigin.js';
import { validateRequest } from '../../middleware/validateRequest.js';
import { createTasksController } from './tasks.controller.js';
import { defaultTasksService, type TasksService } from './tasks.service.js';
import {
  createTaskBodySchema,
  taskIdParamSchema,
  taskListQuerySchema,
  updateTaskBodySchema,
} from './tasks.validation.js';

export interface TasksRouterDeps {
  tasksService?: TasksService;
  requireAuthMiddleware?: RequestHandler;
  requireWorkspaceMiddleware?: RequestHandler;
}

export function createTasksRouter(deps: TasksRouterDeps = {}) {
  const router = Router();
  const controller = createTasksController(deps.tasksService ?? defaultTasksService);
  const authGuard = deps.requireAuthMiddleware ?? requireAuth;
  const workspaceGuard = deps.requireWorkspaceMiddleware ?? requireWorkspace;

  router.use(authGuard, workspaceGuard);

  router.post(
    '/',
    requireSameOrigin,
    validateRequest({ body: createTaskBodySchema }),
    controller.create
  );

  router.get(
    '/',
    validateRequest({ query: taskListQuerySchema }),
    controller.list
  );

  router.get(
    '/:id',
    validateRequest({ params: taskIdParamSchema }),
    controller.getById
  );

  router.patch(
    '/:id',
    requireSameOrigin,
    validateRequest({
      params: taskIdParamSchema,
      body: updateTaskBodySchema,
    }),
    controller.update
  );

  return router;
}
