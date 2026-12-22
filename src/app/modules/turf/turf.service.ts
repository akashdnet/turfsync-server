import type { Prisma, SportType } from '@prisma/client';
import type { AuthUser } from '../../../types';
import AppError from '../../utils/AppError';
import { appCache } from '../../utils/cache';
import prisma from '../../utils/prisma';
import type { ResponseMeta } from '../../utils/sendResponse';

const TURFS_CACHE_TTL_MS = 30_000;

export interface CachedPaginatedTurfsResult extends PaginatedTurfsResult {
  cacheStatus: 'HIT' | 'MISS';
}

export type TurfSortBy = 'newest' | 'price_asc' | 'price_desc';

export interface GetTurfsQuery {
  search?: string;
  sportType?: SportType;
  location?: string;
  minPrice?: number | string;
  maxPrice?: number | string;
  sortBy?: TurfSortBy;
  page?: number | string;
  limit?: number | string;
}

export interface CreateTurfPayload {
  name: string;
  location: string;
  sportType: SportType;
  pricePerHour: number;
  imageUrl: string;
  description: string;
}

export interface UpdateTurfPayload {
  name?: string;
  location?: string;
  sportType?: SportType;
  pricePerHour?: number;
  imageUrl?: string;
  description?: string;
  isActive?: boolean;
}

const turfInclude = {
  owner: {
    select: {
      id: true,
      name: true,
      email: true,
    },
  },
} satisfies Prisma.TurfInclude;

type TurfWithOwner = Prisma.TurfGetPayload<{ include: typeof turfInclude }>;

export interface PaginatedTurfsResult {
  meta: ResponseMeta;
  data: TurfWithOwner[];
}

const parseOptionalNumber = (value: number | string | undefined): number | undefined => {
  if (value === undefined || value === '') {
    return undefined;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
};

const buildOrderBy = (sortBy: TurfSortBy | undefined): Prisma.TurfOrderByWithRelationInput => {
  if (sortBy === 'price_asc') {
    return { pricePerHour: 'asc' };
  }
  if (sortBy === 'price_desc') {
    return { pricePerHour: 'desc' };
  }
  return { createdAt: 'desc' };
};

const buildTurfFilterWhere = (
  query: GetTurfsQuery,
  baseWhere: Prisma.TurfWhereInput,
): Prisma.TurfWhereInput => {
  const where: Prisma.TurfWhereInput = { ...baseWhere };

  const trimmedSearch = typeof query.search === 'string' ? query.search.trim() : '';
  if (trimmedSearch.length > 0) {
    where.OR = [
      { name: { contains: trimmedSearch, mode: 'insensitive' } },
      { location: { contains: trimmedSearch, mode: 'insensitive' } },
      { description: { contains: trimmedSearch, mode: 'insensitive' } },
    ];
  }

  if (query.sportType) {
    where.sportType = query.sportType;
  }

  const trimmedLocation = typeof query.location === 'string' ? query.location.trim() : '';
  if (trimmedLocation.length > 0) {
    where.location = { contains: trimmedLocation, mode: 'insensitive' };
  }

  const minPrice = parseOptionalNumber(query.minPrice);
  const maxPrice = parseOptionalNumber(query.maxPrice);
  if (minPrice !== undefined || maxPrice !== undefined) {
    where.pricePerHour = {
      ...(minPrice !== undefined ? { gte: minPrice } : {}),
      ...(maxPrice !== undefined ? { lte: maxPrice } : {}),
    };
  }

  return where;
};

const buildTurfListCacheKey = (query: GetTurfsQuery, page: number, limit: number): string => {
  const normalized = {
    search: typeof query.search === 'string' ? query.search.trim().toLowerCase() : '',
    sportType: query.sportType ?? '',
    location: typeof query.location === 'string' ? query.location.trim().toLowerCase() : '',
    minPrice: query.minPrice ?? '',
    maxPrice: query.maxPrice ?? '',
    sortBy: query.sortBy ?? 'newest',
    page,
    limit,
  };
  return `turfs:${JSON.stringify(normalized)}`;
};

const invalidateTurfCaches = (): void => {
  appCache.invalidateByPrefix('turfs:');
  appCache.invalidateByPrefix('dashboard:');
};

const getAllTurfs = async (query: GetTurfsQuery): Promise<CachedPaginatedTurfsResult> => {
  const page = Math.max(Number(query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(query.limit) || 6, 1), 50);
  const skip = (page - 1) * limit;

  const cacheKey = buildTurfListCacheKey(query, page, limit);
  const cached = appCache.get<PaginatedTurfsResult>(cacheKey);
  if (cached) {
    return { ...cached, cacheStatus: 'HIT' };
  }

  const where = buildTurfFilterWhere(query, {
    isDeleted: false,
    isActive: true,
  });

  const orderBy = buildOrderBy(query.sortBy);

  const [data, total] = await Promise.all([
    prisma.turf.findMany({
      where,
      orderBy,
      skip,
      take: limit,
      include: turfInclude,
    }),
    prisma.turf.count({ where }),
  ]);

  const result: PaginatedTurfsResult = {
    meta: {
      page,
      limit,
      total,
      totalPage: Math.ceil(total / limit),
    },
    data,
  };

  appCache.set(cacheKey, result, TURFS_CACHE_TTL_MS);
  return { ...result, cacheStatus: 'MISS' };
};

const getMyTurfs = async (
  ownerId: string,
  query: GetTurfsQuery,
): Promise<PaginatedTurfsResult> => {
  const page = Math.max(Number(query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(query.limit) || 6, 1), 50);
  const skip = (page - 1) * limit;

  // Include both active and inactive turfs so owners can manage visibility.
  const where = buildTurfFilterWhere(query, {
    ownerId,
    isDeleted: false,
  });

  const orderBy = buildOrderBy(query.sortBy);

  const [data, total] = await Promise.all([
    prisma.turf.findMany({
      where,
      orderBy,
      skip,
      take: limit,
      include: turfInclude,
    }),
    prisma.turf.count({ where }),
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

const getTurfById = async (id: string): Promise<TurfWithOwner> => {
  const turf = await prisma.turf.findFirst({
    where: {
      id,
      isDeleted: false,
    },
    include: turfInclude,
  });

  if (!turf) {
    throw new AppError(404, 'Turf not found.');
  }

  return turf;
};

const createTurf = async (
  ownerId: string,
  payload: CreateTurfPayload,
): Promise<TurfWithOwner> => {
  // Always derive ownerId from authenticated req.user rather than client body.
  const createdTurf = await prisma.turf.create({
    data: {
      name: payload.name.trim(),
      location: payload.location.trim(),
      sportType: payload.sportType,
      pricePerHour: payload.pricePerHour,
      imageUrl: payload.imageUrl.trim(),
      description: payload.description.trim(),
      ownerId,
    },
    include: turfInclude,
  });

  invalidateTurfCaches();
  return createdTurf;
};

const updateTurf = async (
  id: string,
  user: AuthUser,
  payload: UpdateTurfPayload,
): Promise<TurfWithOwner> => {
  const existingTurf = await prisma.turf.findFirst({
    where: { id, isDeleted: false },
    select: { id: true, ownerId: true },
  });

  if (!existingTurf) {
    throw new AppError(404, 'Turf not found.');
  }

  // Enforce ownership so an OWNER cannot mutate another owner's turf.
  if (user.role !== 'ADMIN' && existingTurf.ownerId !== user.id) {
    throw new AppError(403, 'You can only edit your own turfs.');
  }

  const updateData: Prisma.TurfUpdateInput = {};
  if (payload.name !== undefined) {
    updateData.name = payload.name.trim();
  }
  if (payload.location !== undefined) {
    updateData.location = payload.location.trim();
  }
  if (payload.sportType !== undefined) {
    updateData.sportType = payload.sportType;
  }
  if (payload.pricePerHour !== undefined) {
    updateData.pricePerHour = payload.pricePerHour;
  }
  if (payload.imageUrl !== undefined) {
    updateData.imageUrl = payload.imageUrl.trim();
  }
  if (payload.description !== undefined) {
    updateData.description = payload.description.trim();
  }
  if (payload.isActive !== undefined) {
    updateData.isActive = payload.isActive;
  }

  const updatedTurf = await prisma.turf.update({
    where: { id },
    data: updateData,
    include: turfInclude,
  });

  invalidateTurfCaches();
  return updatedTurf;
};

const deleteTurf = async (id: string, user: AuthUser): Promise<{ id: string }> => {
  const existingTurf = await prisma.turf.findFirst({
    where: { id, isDeleted: false },
    select: { id: true, ownerId: true },
  });

  if (!existingTurf) {
    throw new AppError(404, 'Turf not found.');
  }

  if (user.role !== 'ADMIN' && existingTurf.ownerId !== user.id) {
    throw new AppError(403, 'You can only delete your own turfs.');
  }

  // Soft-delete preserves historical booking records tied to this turf.
  const deletedTurf = await prisma.turf.update({
    where: { id },
    data: {
      isDeleted: true,
      isActive: false,
    },
    select: { id: true },
  });

  invalidateTurfCaches();
  return deletedTurf;
};

export const TurfService = {
  getAllTurfs,
  getMyTurfs,
  getTurfById,
  createTurf,
  updateTurf,
  deleteTurf,
};
