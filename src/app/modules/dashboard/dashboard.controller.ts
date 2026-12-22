import AppError from '../../utils/AppError';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { DashboardService, type PaymentsQuery } from './dashboard.service';

const getDashboardStats = catchAsync(async (req, res) => {
  if (!req.user) {
    throw new AppError(401, 'You are not authorized. Please login.');
  }

  const result = await DashboardService.getDashboardStats(req.user);
  res.setHeader('X-Cache', result.cacheStatus);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Dashboard stats retrieved successfully',
    data: result.data,
  });
});

const getAdminPayments = catchAsync(async (req, res) => {
  const result = await DashboardService.getAdminPayments(req.query as PaymentsQuery);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Payments ledger retrieved successfully',
    meta: result.meta,
    data: result.data,
  });
});

export const DashboardController = {
  getDashboardStats,
  getAdminPayments,
};
