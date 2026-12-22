import AppError from '../../utils/AppError';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import {
  TurfService,
  type CreateTurfPayload,
  type GetTurfsQuery,
  type UpdateTurfPayload,
} from './turf.service';

const getAllTurfs = catchAsync(async (req, res) => {
  const result = await TurfService.getAllTurfs(req.query as GetTurfsQuery);
  res.setHeader('X-Cache', result.cacheStatus);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Turfs retrieved successfully',
    meta: result.meta,
    data: result.data,
  });
});

const getMyTurfs = catchAsync(async (req, res) => {
  if (!req.user) {
    throw new AppError(401, 'You are not authorized. Please login.');
  }

  const result = await TurfService.getMyTurfs(req.user.id, req.query as GetTurfsQuery);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Your turfs retrieved successfully',
    meta: result.meta,
    data: result.data,
  });
});

const getTurfById = catchAsync(async (req, res) => {
  const turf = await TurfService.getTurfById(req.params.id);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Turf retrieved successfully',
    data: turf,
  });
});

const createTurf = catchAsync(async (req, res) => {
  if (!req.user) {
    throw new AppError(401, 'You are not authorized. Please login.');
  }

  const turf = await TurfService.createTurf(req.user.id, req.body as CreateTurfPayload);

  sendResponse(res, {
    statusCode: 201,
    success: true,
    message: 'Turf created successfully',
    data: turf,
  });
});

const updateTurf = catchAsync(async (req, res) => {
  if (!req.user) {
    throw new AppError(401, 'You are not authorized. Please login.');
  }

  const turf = await TurfService.updateTurf(
    req.params.id,
    req.user,
    req.body as UpdateTurfPayload,
  );

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Turf updated successfully',
    data: turf,
  });
});

const deleteTurf = catchAsync(async (req, res) => {
  if (!req.user) {
    throw new AppError(401, 'You are not authorized. Please login.');
  }

  const result = await TurfService.deleteTurf(req.params.id, req.user);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Turf deleted successfully',
    data: result,
  });
});

export const TurfController = {
  getAllTurfs,
  getMyTurfs,
  getTurfById,
  createTurf,
  updateTurf,
  deleteTurf,
};
