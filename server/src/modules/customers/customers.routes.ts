import { Router, type RequestHandler } from 'express';
import { requireAuth, requireWorkspace } from '../../middleware/auth.js';
import { requireSameOrigin } from '../../middleware/csrfOrigin.js';
import { validateRequest } from '../../middleware/validateRequest.js';
import { createCustomersController } from './customers.controller.js';
import { defaultCustomersService, type CustomersService } from './customers.service.js';
import {
  createCustomerBodySchema,
  customerIdParamSchema,
  customerListQuerySchema,
  updateCustomerBodySchema,
} from './customers.validation.js';

export interface CustomersRouterDeps {
  customersService?: CustomersService;
  requireAuthMiddleware?: RequestHandler;
  requireWorkspaceMiddleware?: RequestHandler;
}

export function createCustomersRouter(deps: CustomersRouterDeps = {}) {
  const router = Router();
  const controller = createCustomersController(
    deps.customersService ?? defaultCustomersService
  );
  const authGuard = deps.requireAuthMiddleware ?? requireAuth;
  const workspaceGuard = deps.requireWorkspaceMiddleware ?? requireWorkspace;

  router.use(authGuard, workspaceGuard);

  router.post(
    '/',
    requireSameOrigin,
    validateRequest({ body: createCustomerBodySchema }),
    controller.create
  );

  router.get(
    '/',
    validateRequest({ query: customerListQuerySchema }),
    controller.list
  );

  router.get(
    '/:id',
    validateRequest({ params: customerIdParamSchema }),
    controller.getById
  );

  router.patch(
    '/:id',
    requireSameOrigin,
    validateRequest({
      params: customerIdParamSchema,
      body: updateCustomerBodySchema,
    }),
    controller.update
  );

  return router;
}
