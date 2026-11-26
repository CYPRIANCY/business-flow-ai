import { Router, type RequestHandler } from 'express';
import { requireAuth, requireWorkspace } from '../../middleware/auth.js';
import { requireSameOrigin } from '../../middleware/csrfOrigin.js';
import { validateRequest } from '../../middleware/validateRequest.js';
import { createEnquiriesController } from './enquiries.controller.js';
import { defaultEnquiriesService, type EnquiriesService } from './enquiries.service.js';
import {
  convertEnquiryToCustomerBodySchema,
  createEnquiryBodySchema,
  enquiryIdParamSchema,
  enquiryListQuerySchema,
  updateEnquiryBodySchema,
} from './enquiries.validation.js';

export interface EnquiriesRouterDeps {
  enquiriesService?: EnquiriesService;
  requireAuthMiddleware?: RequestHandler;
  requireWorkspaceMiddleware?: RequestHandler;
}

export function createEnquiriesRouter(deps: EnquiriesRouterDeps = {}) {
  const router = Router();
  const controller = createEnquiriesController(
    deps.enquiriesService ?? defaultEnquiriesService
  );
  const authGuard = deps.requireAuthMiddleware ?? requireAuth;
  const workspaceGuard = deps.requireWorkspaceMiddleware ?? requireWorkspace;

  router.use(authGuard, workspaceGuard);

  router.post(
    '/',
    requireSameOrigin,
    validateRequest({ body: createEnquiryBodySchema }),
    controller.create
  );

  router.get(
    '/',
    validateRequest({ query: enquiryListQuerySchema }),
    controller.list
  );

  router.get(
    '/:id',
    validateRequest({ params: enquiryIdParamSchema }),
    controller.getById
  );

  router.patch(
    '/:id',
    requireSameOrigin,
    validateRequest({
      params: enquiryIdParamSchema,
      body: updateEnquiryBodySchema,
    }),
    controller.update
  );

  router.post(
    '/:id/convert-to-customer',
    requireSameOrigin,
    validateRequest({
      params: enquiryIdParamSchema,
      body: convertEnquiryToCustomerBodySchema,
    }),
    controller.convertToCustomer
  );

  return router;
}
