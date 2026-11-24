import { Router, type RequestHandler } from 'express';
import { requireAuth, requireWorkspace } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validateRequest.js';
import { createActivityController } from './activity.controller.js';
import { defaultActivityService, type ActivityService } from './activity.service.js';
import { activityListQuerySchema } from './activity.validation.js';

export interface ActivityRouterDeps {
  activityService?: ActivityService;
  requireAuthMiddleware?: RequestHandler;
  requireWorkspaceMiddleware?: RequestHandler;
}

export function createActivityRouter(deps: ActivityRouterDeps = {}) {
  const router = Router();
  const controller = createActivityController(
    deps.activityService ?? defaultActivityService
  );
  const authGuard = deps.requireAuthMiddleware ?? requireAuth;
  const workspaceGuard = deps.requireWorkspaceMiddleware ?? requireWorkspace;

  router.use(authGuard, workspaceGuard);

  // Append-only public API: only read access is exposed over HTTP.
  router.get(
    '/',
    validateRequest({ query: activityListQuerySchema }),
    controller.list
  );

  return router;
}
