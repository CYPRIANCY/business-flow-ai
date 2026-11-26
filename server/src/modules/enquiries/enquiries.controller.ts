import type { Request, Response } from 'express';
import { AppError } from '../../utils/AppError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { defaultEnquiriesService, type EnquiriesService } from './enquiries.service.js';
import type {
  ConvertEnquiryToCustomerInput,
  CreateEnquiryInput,
  EnquiryListQuery,
  UpdateEnquiryInput,
} from './enquiries.validation.js';

export function createEnquiriesController(
  enquiriesService: EnquiriesService = defaultEnquiriesService
) {
  const create = asyncHandler(async (req: Request, res: Response) => {
    if (!req.auth) {
      throw new AppError('Authentication is required.', 401, 'UNAUTHORIZED');
    }

    const input = req.body as CreateEnquiryInput;
    const enquiry = await enquiriesService.create(
      req.auth.businessId,
      req.auth.userId,
      req.auth.workspace.defaultCurrency,
      input
    );

    return res.status(201).json({
      success: true,
      data: enquiry,
    });
  });

  const list = asyncHandler(async (req: Request, res: Response) => {
    if (!req.auth) {
      throw new AppError('Authentication is required.', 401, 'UNAUTHORIZED');
    }

    const query = req.query as unknown as EnquiryListQuery;
    const result = await enquiriesService.list(req.auth.businessId, query);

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
    const enquiry = await enquiriesService.getById(req.auth.businessId, id);

    return res.status(200).json({
      success: true,
      data: enquiry,
    });
  });

  const update = asyncHandler(async (req: Request, res: Response) => {
    if (!req.auth) {
      throw new AppError('Authentication is required.', 401, 'UNAUTHORIZED');
    }

    const { id } = req.params as { id: string };
    const input = req.body as UpdateEnquiryInput;
    const enquiry = await enquiriesService.update(
      req.auth.businessId,
      req.auth.userId,
      id,
      input
    );

    return res.status(200).json({
      success: true,
      data: enquiry,
    });
  });

  const convertToCustomer = asyncHandler(async (req: Request, res: Response) => {
    if (!req.auth) {
      throw new AppError('Authentication is required.', 401, 'UNAUTHORIZED');
    }

    const { id } = req.params as { id: string };
    const input = (req.body ?? {}) as ConvertEnquiryToCustomerInput;
    const result = await enquiriesService.convertToCustomer(
      req.auth.businessId,
      req.auth.userId,
      id,
      input
    );

    return res.status(201).json({
      success: true,
      data: result,
    });
  });

  return {
    create,
    list,
    getById,
    update,
    convertToCustomer,
  };
}
