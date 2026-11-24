import { Prisma } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../utils/AppError.js';

export function notFoundHandler(_req: Request, res: Response) {
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: 'The requested API endpoint does not exist.',
    },
  });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    });
  }

  if (err instanceof ZodError) {
    const details: Record<string, string[]> = {};
    for (const issue of err.issues) {
      const key = issue.path.join('.') || 'body';
      if (!details[key]) details[key] = [];
      details[key].push(issue.message);
    }
    return res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request data provided.',
        details,
      },
    });
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      return res.status(409).json({
        success: false,
        error: {
          code: 'CONFLICT',
          message: 'A record with this unique value already exists.',
        },
      });
    }

    if (err.code === 'P2025') {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'The requested record was not found.',
        },
      });
    }

    if (err.code === 'P2003') {
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_REFERENCE',
          message: 'The referenced record does not exist or cannot be linked.',
        },
      });
    }

    if (err.code === 'P2000') {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'One or more input values exceed the maximum allowed length.',
        },
      });
    }

    if (err.code === 'P2004') {
      const metaMessage =
        typeof err.meta?.message === 'string' ? err.meta.message : err.message;
      if (
        metaMessage.includes('enquiries_estimated_value_non_negative') ||
        metaMessage.includes('23514')
      ) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'CONSTRAINT_VIOLATION',
            message: 'Monetary amount must be greater than or equal to zero.',
          },
        });
      }

      return res.status(400).json({
        success: false,
        error: {
          code: 'CONSTRAINT_VIOLATION',
          message: 'The submitted data violates a database integrity constraint.',
        },
      });
    }

    if (err.code === 'P2010') {
      const sqlState = typeof err.meta?.code === 'string' ? err.meta.code : '';
      const metaMessage =
        typeof err.meta?.message === 'string' ? err.meta.message : err.message;

      if (sqlState === '23505') {
        return res.status(409).json({
          success: false,
          error: {
            code: 'CONFLICT',
            message: 'A record with this unique value already exists.',
          },
        });
      }

      if (sqlState === '23503') {
        return res.status(400).json({
          success: false,
          error: {
            code: 'INVALID_REFERENCE',
            message: 'The referenced record does not exist or cannot be linked.',
          },
        });
      }

      if (
        sqlState === '23514' ||
        metaMessage.includes('enquiries_estimated_value_non_negative')
      ) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'CONSTRAINT_VIOLATION',
            message: metaMessage.includes('enquiries_estimated_value_non_negative')
              ? 'Monetary amount must be greater than or equal to zero.'
              : 'The submitted data violates a database integrity constraint.',
          },
        });
      }
    }
  }

  if (err instanceof Prisma.PrismaClientValidationError) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid query or request data provided.',
      },
    });
  }

  if (process.env.NODE_ENV !== 'test') {
    console.error('[Server Error]', err instanceof Error ? err.message : 'Unknown error');
  }

  return res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred. Please try again later.',
    },
  });
}
