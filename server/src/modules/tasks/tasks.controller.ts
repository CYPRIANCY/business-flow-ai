import type { Request, Response } from 'express';
import { AppError } from '../../utils/AppError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { defaultTasksService, type TasksService } from './tasks.service.js';
import type { CreateTaskInput, TaskListQuery, UpdateTaskInput } from './tasks.validation.js';

export function createTasksController(tasksService: TasksService = defaultTasksService) {
  const create = asyncHandler(async (req: Request, res: Response) => {
    if (!req.auth) {
      throw new AppError('Authentication is required.', 401, 'UNAUTHORIZED');
    }

    const input = req.body as CreateTaskInput;
    const task = await tasksService.create(req.auth.businessId, req.auth.userId, input);

    return res.status(201).json({
      success: true,
      data: task,
    });
  });

  const list = asyncHandler(async (req: Request, res: Response) => {
    if (!req.auth) {
      throw new AppError('Authentication is required.', 401, 'UNAUTHORIZED');
    }

    const query = req.query as unknown as TaskListQuery;
    const result = await tasksService.list(req.auth.businessId, query);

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
    const task = await tasksService.getById(req.auth.businessId, id);

    return res.status(200).json({
      success: true,
      data: task,
    });
  });

  const update = asyncHandler(async (req: Request, res: Response) => {
    if (!req.auth) {
      throw new AppError('Authentication is required.', 401, 'UNAUTHORIZED');
    }

    const { id } = req.params as { id: string };
    const input = req.body as UpdateTaskInput;
    const task = await tasksService.update(
      req.auth.businessId,
      req.auth.userId,
      id,
      input
    );

    return res.status(200).json({
      success: true,
      data: task,
    });
  });

  return {
    create,
    list,
    getById,
    update,
  };
}
