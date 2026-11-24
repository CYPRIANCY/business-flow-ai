import type { Request, Response } from 'express';
import { AppError } from '../../utils/AppError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { defaultCustomersService, type CustomersService } from './customers.service.js';
import type {
  CreateCustomerInput,
  CustomerListQuery,
  UpdateCustomerInput,
} from './customers.validation.js';

export function createCustomersController(
  customersService: CustomersService = defaultCustomersService
) {
  const create = asyncHandler(async (req: Request, res: Response) => {
    if (!req.auth) {
      throw new AppError('Authentication is required.', 401, 'UNAUTHORIZED');
    }

    const input = req.body as CreateCustomerInput;
    const customer = await customersService.create(
      req.auth.businessId,
      req.auth.userId,
      input
    );

    return res.status(201).json({
      success: true,
      data: customer,
    });
  });

  const list = asyncHandler(async (req: Request, res: Response) => {
    if (!req.auth) {
      throw new AppError('Authentication is required.', 401, 'UNAUTHORIZED');
    }

    const query = req.query as unknown as CustomerListQuery;
    const result = await customersService.list(req.auth.businessId, query);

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
    const customer = await customersService.getById(req.auth.businessId, id);

    return res.status(200).json({
      success: true,
      data: customer,
    });
  });

  const update = asyncHandler(async (req: Request, res: Response) => {
    if (!req.auth) {
      throw new AppError('Authentication is required.', 401, 'UNAUTHORIZED');
    }

    const { id } = req.params as { id: string };
    const input = req.body as UpdateCustomerInput;
    const customer = await customersService.update(
      req.auth.businessId,
      req.auth.userId,
      id,
      input
    );

    return res.status(200).json({
      success: true,
      data: customer,
    });
  });

  return {
    create,
    list,
    getById,
    update,
  };
}
