import type { Prisma, UserRole, UserStatus } from '@prisma/client';
import AppError from '../../utils/AppError';
import { appCache } from '../../utils/cache';
import prisma from '../../utils/prisma';
import type { ResponseMeta } from '../../utils/sendResponse';

export interface GetUsersQuery {
  search?: string;
  role?: UserRole;
  status?: UserStatus;
  page?: number | string;
  limit?: number | string;
}

export interface SanitizedUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  avatarUrl: string | null;
  createdAt: Date;
}

export interface UserWithCounts extends SanitizedUser {
  _count: {
    turfs: number;
    bookings: number;
  };
}

export interface PaginatedUsersResult {
  meta: ResponseMeta;
  data: UserWithCounts[];
}

const sanitizedUserSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  status: true,
  avatarUrl: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

const ensureActiveTargetUser = async (targetUserId: string): Promise<void> => {
  const targetUser = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: { id: true, isDeleted: true },
  });

  if (!targetUser || targetUser.isDeleted) {
    throw new AppError(404, 'User not found.');
  }
};

const getAllUsers = async (query: GetUsersQuery): Promise<PaginatedUsersResult> => {
  const page = Math.max(Number(query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(query.limit) || 10, 1), 50);
  const skip = (page - 1) * limit;

  const where: Prisma.UserWhereInput = {
    isDeleted: false,
  };

  const trimmedSearch = typeof query.search === 'string' ? query.search.trim() : '';
  if (trimmedSearch.length > 0) {
    where.OR = [
      { name: { contains: trimmedSearch, mode: 'insensitive' } },
      { email: { contains: trimmedSearch, mode: 'insensitive' } },
    ];
  }

  if (query.role) {
    where.role = query.role;
  }

  if (query.status) {
    where.status = query.status;
  }

  const [data, total] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
      select: {
        ...sanitizedUserSelect,
        _count: {
          select: {
            turfs: true,
            bookings: true,
          },
        },
      },
    }),
    prisma.user.count({ where }),
  ]);

  return {
    meta: {
      page,
      limit,
      total,
      totalPage: Math.ceil(total / limit),
    },
    data,
  };
};

const updateUserRole = async (
  adminId: string,
  targetUserId: string,
  role: UserRole,
): Promise<SanitizedUser> => {
  // Prevent an admin from accidentally locking themselves out of admin privileges.
  if (adminId === targetUserId) {
    throw new AppError(400, 'You cannot change your own role.');
  }

  await ensureActiveTargetUser(targetUserId);

  const updatedUser = await prisma.user.update({
    where: { id: targetUserId },
    data: { role },
    select: sanitizedUserSelect,
  });

  appCache.invalidateByPrefix('dashboard:');
  return updatedUser;
};

const updateUserStatus = async (
  adminId: string,
  targetUserId: string,
  status: UserStatus,
): Promise<SanitizedUser> => {
  if (adminId === targetUserId) {
    throw new AppError(400, 'You cannot block or unblock your own account.');
  }

  await ensureActiveTargetUser(targetUserId);

  const updatedUser = await prisma.user.update({
    where: { id: targetUserId },
    data: { status },
    select: sanitizedUserSelect,
  });

  appCache.invalidateByPrefix('dashboard:');
  return updatedUser;
};

const softDeleteUser = async (
  adminId: string,
  targetUserId: string,
): Promise<{ id: string }> => {
  if (adminId === targetUserId) {
    throw new AppError(400, 'You cannot delete your own account.');
  }

  await ensureActiveTargetUser(targetUserId);

  // Soft-delete preserves historical booking/turf references while blocking access immediately.
  const deletedUser = await prisma.user.update({
    where: { id: targetUserId },
    data: {
      isDeleted: true,
      status: 'BLOCKED',
    },
    select: { id: true },
  });

  appCache.invalidateByPrefix('dashboard:');
  return deletedUser;
};

export const UserService = {
  getAllUsers,
  updateUserRole,
  updateUserStatus,
  softDeleteUser,
};
