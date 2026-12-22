import type { UserRole, UserStatus } from '@prisma/client';
import AppError from '../../utils/AppError';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { UserService, type GetUsersQuery } from './user.service';

const getAllUsers = catchAsync(async (req, res) => {
  const result = await UserService.getAllUsers(req.query as GetUsersQuery);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Users retrieved successfully',
    meta: result.meta,
    data: result.data,
  });
});

const updateUserRole = catchAsync(async (req, res) => {
  if (!req.user) {
    throw new AppError(401, 'You are not authorized. Please login.');
  }

  const { role } = req.body as { role: UserRole };
  const user = await UserService.updateUserRole(req.user.id, req.params.id, role);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'User role updated successfully',
    data: user,
  });
});

const updateUserStatus = catchAsync(async (req, res) => {
  if (!req.user) {
    throw new AppError(401, 'You are not authorized. Please login.');
  }

  const { status } = req.body as { status: UserStatus };
  const user = await UserService.updateUserStatus(req.user.id, req.params.id, status);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'User status updated successfully',
    data: user,
  });
});

const softDeleteUser = catchAsync(async (req, res) => {
  if (!req.user) {
    throw new AppError(401, 'You are not authorized. Please login.');
  }

  const result = await UserService.softDeleteUser(req.user.id, req.params.id);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'User deleted successfully',
    data: result,
  });
});

export const UserController = {
  getAllUsers,
  updateUserRole,
  updateUserStatus,
  softDeleteUser,
};
