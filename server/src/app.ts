import cookieParser from 'cookie-parser';
import express, { type Express, type RequestHandler, type Router } from 'express';
import helmet from 'helmet';
import { checkDatabaseConnection } from './config/prisma.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { apiRateLimiter } from './middleware/rateLimiter.js';
import { createActivityRouter } from './modules/activity/activity.routes.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createCustomersRouter } from './modules/customers/customers.routes.js';
import { createEnquiriesRouter } from './modules/enquiries/enquiries.routes.js';
import { createFollowUpsRouter } from './modules/follow-ups/followUps.routes.js';
import { createTasksRouter } from './modules/tasks/tasks.routes.js';
import { asyncHandler } from './utils/asyncHandler.js';

export interface CreateAppOptions {
  attachErrorHandler?: boolean;
  authRouter?: Router;
  activityRouter?: Router;
  customerRouter?: Router;
  enquiryRouter?: Router;
  taskRouter?: Router;
  followUpRouter?: Router;
  extraApiRouter?: Router;
  apiLimiter?: RequestHandler;
  cookieSecret?: string;
}

export function createApiRouter(
  options: {
    authRouter?: Router;
    activityRouter?: Router;
    customerRouter?: Router;
    enquiryRouter?: Router;
    taskRouter?: Router;
    followUpRouter?: Router;
    extraApiRouter?: Router;
    apiLimiter?: RequestHandler;
  } = {}
) {
  const api = express.Router();

  // Health endpoints are exempt from general API rate limiting so uptime probes remain reliable
  api.get('/health', (_req, res) => {
    res.status(200).json({
      success: true,
      data: {
        status: 'ok',
        service: 'businessflow-ai',
        timestamp: new Date().toISOString(),
        databaseConfigured: Boolean(process.env.DATABASE_URL?.trim()),
      },
    });
  });

  api.get(
    '/health/db',
    asyncHandler(async (_req, res) => {
      const dbStatus = await checkDatabaseConnection();
      if (!dbStatus.connected) {
        return res.status(503).json({
          success: false,
          error: {
            code: 'DATABASE_UNAVAILABLE',
            message: 'PostgreSQL database is not connected yet.',
            category: dbStatus.errorCategory,
            prismaCode: dbStatus.errorCode,
            metadata: dbStatus.metadata,
          },
        });
      }

      return res.status(200).json({
        success: true,
        data: {
          database: 'connected',
          metadata: dbStatus.metadata,
          timestamp: new Date().toISOString(),
        },
      });
    })
  );

  api.use(options.apiLimiter ?? apiRateLimiter);

  api.use('/auth', options.authRouter ?? createAuthRouter());
  api.use('/activity', options.activityRouter ?? createActivityRouter());
  api.use('/customers', options.customerRouter ?? createCustomersRouter());
  api.use('/enquiries', options.enquiryRouter ?? createEnquiriesRouter());
  api.use('/tasks', options.taskRouter ?? createTasksRouter());
  api.use('/follow-ups', options.followUpRouter ?? createFollowUpsRouter());

  if (options.extraApiRouter) {
    api.use(options.extraApiRouter);
  }

  // Remaining Milestone 3+ domain modules will be mounted here upon stage approval:
  // api.use('/dashboard', dashboardRouter);
  // api.use('/business', businessRouter);

  api.use(notFoundHandler);
  return api;
}

export function getProductionCspDirectives() {
  return {
    defaultSrc: ["'self'"],
    baseUri: ["'self'"],
    fontSrc: ["'self'"],
    formAction: ["'self'"],
    frameAncestors: ["'self'"],
    imgSrc: ["'self'", 'data:', 'blob:'],
    objectSrc: ["'none'"],
    scriptSrc: ["'self'"],
    scriptSrcAttr: ["'none'"],
    styleSrc: ["'self'"],
    connectSrc: ["'self'"],
    upgradeInsecureRequests: [],
  };
}

export function createApp(options: CreateAppOptions = {}): Express {
  const {
    attachErrorHandler = true,
    authRouter,
    activityRouter,
    customerRouter,
    enquiryRouter,
    taskRouter,
    followUpRouter,
    extraApiRouter,
    apiLimiter,
    cookieSecret,
  } = options;
  const app = express();
  const isProduction = process.env.NODE_ENV === 'production';

  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: isProduction
        ? { directives: getProductionCspDirectives() }
        : false,
      crossOriginEmbedderPolicy: false,
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  const resolvedCookieSecret = cookieSecret ?? process.env.SESSION_SECRET;
  app.use(cookieParser(resolvedCookieSecret));

  app.use(
    '/api/v1',
    createApiRouter({
      authRouter,
      activityRouter,
      customerRouter,
      enquiryRouter,
      taskRouter,
      followUpRouter,
      extraApiRouter,
      apiLimiter,
    })
  );

  // Catch any unmatched /api/* routes outside /api/v1 so they never fall back to the SPA HTML
  app.use('/api', notFoundHandler);

  if (attachErrorHandler) {
    app.use(errorHandler);
  }

  return app;
}
