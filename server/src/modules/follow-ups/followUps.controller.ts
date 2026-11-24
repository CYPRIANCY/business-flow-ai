import type { Request, Response } from 'express';
import { AppError } from '../../utils/AppError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { defaultFollowUpsService, type FollowUpsService } from './followUps.service.js';
import type {
  CreateFollowUpInput,
  FollowUpListQuery,
  UpdateFollowUpInput,
} from './followUps.validation.js';

export function createFollowUpsController(
  followUpsService: FollowUpsService = defaultFollowUpsService
) {
  const create = asyncHandler(async (req: Request, res: Response) => {
    if (!req.auth) {
      throw new AppError('Authentication is required.', 401, 'UNAUTHORIZED');
    }

    const input = req.body as CreateFollowUpInput;
    const followUp = await followUpsService.create(
      req.auth.businessId,
      req.auth.userId,
      input
    );

    return res.status(201).json({
      success: true,
      data: followUp,
    });
  });

  const list = asyncHandler(async (req: Request, res: Response) => {
    if (!req.auth) {
      throw new AppError('Authentication is required.', 401, 'UNAUTHORIZED');
    }

    const query = req.query as unknown as FollowUpListQuery;
    const result = await followUpsService.list(req.auth.businessId, query);

    return res.status(200).json({
      success: true,
      data: result,
    });
  });

  const getById = asyncHandler(async (req: Request, res: Response) => {
    if (!req.auth) {
      throw new AppError('Authentication is required.', 401, 'UNAUTHORIZED');
    }

    const { id } = req.params as { id: string };
    const followUp = await followUpsService.getById(req.auth.businessId, id);

    return res.status(200).json({
      success: true,
      data: followUp,
    });
  });

  const update = asyncHandler(async (req: Request, res: Response) => {
    if (!req.auth) {
      throw new AppError('Authentication is required.', 401, 'UNAUTHORIZED');
    }

    const { id } = req.params as { id: string };
    const input = req.body as UpdateFollowUpInput;
    const followUp = await followUpsService.update(
      req.auth.businessId,
      req.auth.userId,
      id,
      input
    );

    return res.status(200).json({
      success: true,
      data: followUp,
    });
  });

  return {
    create,
    list,
    getById,
    update,
  };
}
