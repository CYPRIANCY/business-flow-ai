import { Router, type RequestHandler } from 'express';
import { requireAuth, requireWorkspace } from '../../middleware/auth.js';
import { requireSameOrigin } from '../../middleware/csrfOrigin.js';
import { validateRequest } from '../../middleware/validateRequest.js';
import { createFollowUpsController } from './followUps.controller.js';
import { defaultFollowUpsService, type FollowUpsService } from './followUps.service.js';
import {
  createFollowUpBodySchema,
  followUpIdParamSchema,
  followUpListQuerySchema,
  updateFollowUpBodySchema,
} from './followUps.validation.js';

export interface FollowUpsRouterDeps {
  followUpsService?: FollowUpsService;
  requireAuthMiddleware?: RequestHandler;
  requireWorkspaceMiddleware?: RequestHandler;
}

export function createFollowUpsRouter(deps: FollowUpsRouterDeps = {}) {
  const router = Router();
  const controller = createFollowUpsController(
    deps.followUpsService ?? defaultFollowUpsService
  );
  const authGuard = deps.requireAuthMiddleware ?? requireAuth;
  const workspaceGuard = deps.requireWorkspaceMiddleware ?? requireWorkspace;

  router.use(authGuard, workspaceGuard);

  router.post(
    '/',
    requireSameOrigin,
    validateRequest({ body: createFollowUpBodySchema }),
    controller.create
  );

  router.get(
    '/',
    validateRequest({ query: followUpListQuerySchema }),
    controller.list
  );

  router.get(
    '/:id',
    validateRequest({ params: followUpIdParamSchema }),
    controller.getById
  );

  router.patch(
    '/:id',
    requireSameOrigin,
    validateRequest({
      params: followUpIdParamSchema,
      body: updateFollowUpBodySchema,
    }),
    controller.update
  );

  return router;
}
