import type { Request, Response } from 'express';
import { AppError } from '../../utils/AppError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { defaultActivityService, type ActivityService } from './activity.service.js';
import type { ActivityListQuery } from './activity.validation.js';

export function createActivityController(
  activityService: ActivityService = defaultActivityService
) {
  const list = asyncHandler(async (req: Request, res: Response) => {
    if (!req.auth) {
      throw new AppError('Authentication is required.', 401, 'UNAUTHORIZED');
    }

    const query = req.query as unknown as ActivityListQuery;
    const result = await activityService.list(req.auth.businessId, query);

    return res.status(200).json({
      success: true,
      data: result,
    });
  });

  return {
    list,
  };
}
