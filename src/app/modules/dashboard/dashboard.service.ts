import type { BookingStatus, PaymentStatus, Prisma, UserRole } from '@prisma/client';
import type { AuthUser } from '../../../types';
import { appCache } from '../../utils/cache';
import prisma from '../../utils/prisma';
import type { ResponseMeta } from '../../utils/sendResponse';

const DASHBOARD_CACHE_TTL_MS = 30_000;
const REVENUE_STATUSES: BookingStatus[] = ['PAID', 'APPROVED', 'COMPLETED'];

export interface StatusCountItem {
  status: BookingStatus;
  count: number;
}

export interface RoleCountItem {
  role: UserRole;
  count: number;
}

export interface TurfRevenueItem {
  turfName: string;
  revenue: number;
  bookings: number;
}

export interface RevenueByDateItem {
  date: string;
  revenue: number;
  count: number;
}

export interface PlayerDashboardStats {
  totalBookings: number;
  activeBookings: number;
  completedBookings: number;
  totalSpent: number;
  bookingsByStatus: StatusCountItem[];
  recentBookings: Array<{
    id: string;
    bookingDate: string;
    timeSlot: string;
    totalAmount: number;
    status: BookingStatus;
    paymentStatus: PaymentStatus;
    createdAt: Date;
    turf: {
      id: string;
      name: string;
      location: string;
      sportType: string;
      imageUrl: string;
    };
  }>;
}

export interface OwnerDashboardStats {
  totalTurfs: number;
  totalBookings: number;
  pendingApprovals: number;
  totalRevenue: number;
  bookingsByStatus: StatusCountItem[];
  revenueByTurf: TurfRevenueItem[];
}

export interface AdminDashboardStats {
  totalUsers: number;
  usersByRole: RoleCountItem[];
  totalTurfs: number;
  totalBookings: number;
  totalRevenue: number;
  bookingsByStatus: StatusCountItem[];
  revenueByDate: RevenueByDateItem[];
}

export type DashboardStats = PlayerDashboardStats | OwnerDashboardStats | AdminDashboardStats;

export interface CachedResult<T> {
  data: T;
  cacheStatus: 'HIT' | 'MISS';
}

export interface PaymentsQuery {
  paymentStatus?: PaymentStatus;
  search?: string;
  page?: number | string;
  limit?: number | string;
}

const getPlayerStats = async (playerId: string): Promise<PlayerDashboardStats> => {
  const [
    totalBookings,
    activeBookings,
    completedBookings,
    spentAgg,
    statusGroups,
    recentBookings,
  ] = await Promise.all([
    prisma.booking.count({ where: { playerId } }),
    prisma.booking.count({ where: { playerId, status: { in: ['PAID', 'APPROVED'] } } }),
    prisma.booking.count({ where: { playerId, status: 'COMPLETED' } }),
    prisma.booking.aggregate({
      where: { playerId, paymentStatus: 'PAID' },
      _sum: { totalAmount: true },
    }),
    prisma.booking.groupBy({
      by: ['status'],
      where: { playerId },
      _count: { _all: true },
    }),
    prisma.booking.findMany({
      where: { playerId },
      orderBy: { createdAt: 'desc' },
      take: 5,
      select: {
        id: true,
        bookingDate: true,
        timeSlot: true,
        totalAmount: true,
        status: true,
        paymentStatus: true,
        createdAt: true,
        turf: {
          select: {
            id: true,
            name: true,
            location: true,
            sportType: true,
            imageUrl: true,
          },
        },
      },
    }),
  ]);

  return {
    totalBookings,
    activeBookings,
    completedBookings,
    totalSpent: spentAgg._sum.totalAmount ?? 0,
    bookingsByStatus: statusGroups.map((group) => ({
      status: group.status,
      count: group._count._all,
    })),
    recentBookings,
  };
};

const getOwnerStats = async (ownerId: string): Promise<OwnerDashboardStats> => {
  const ownerBookingWhere: Prisma.BookingWhereInput = {
    turf: { ownerId },
  };

  const [
    totalTurfs,
    totalBookings,
    pendingApprovals,
    revenueAgg,
    statusGroups,
    ownerTurfs,
    revenueBookingRows,
  ] = await Promise.all([
    prisma.turf.count({ where: { ownerId, isDeleted: false } }),
    prisma.booking.count({ where: ownerBookingWhere }),
    prisma.booking.count({ where: { ...ownerBookingWhere, status: 'PAID' } }),
    prisma.booking.aggregate({
      where: { ...ownerBookingWhere, status: { in: REVENUE_STATUSES } },
      _sum: { totalAmount: true },
    }),
    prisma.booking.groupBy({
      by: ['status'],
      where: ownerBookingWhere,
      _count: { _all: true },
    }),
    prisma.turf.findMany({
      where: { ownerId, isDeleted: false },
      select: { id: true, name: true },
    }),
    prisma.booking.findMany({
      where: { ...ownerBookingWhere, status: { in: REVENUE_STATUSES } },
      select: {
        turfId: true,
        totalAmount: true,
        turf: { select: { name: true } },
      },
    }),
  ]);

  const turfRevenueMap = new Map<string, TurfRevenueItem>();
  for (const turf of ownerTurfs) {
    turfRevenueMap.set(turf.id, { turfName: turf.name, revenue: 0, bookings: 0 });
  }
  for (const row of revenueBookingRows) {
    const existing = turfRevenueMap.get(row.turfId) ?? {
      turfName: row.turf.name,
      revenue: 0,
      bookings: 0,
    };
    existing.revenue += row.totalAmount;
    existing.bookings += 1;
    turfRevenueMap.set(row.turfId, existing);
  }

  return {
    totalTurfs,
    totalBookings,
    pendingApprovals,
    totalRevenue: revenueAgg._sum.totalAmount ?? 0,
    bookingsByStatus: statusGroups.map((group) => ({
      status: group.status,
      count: group._count._all,
    })),
    revenueByTurf: Array.from(turfRevenueMap.values()).sort((a, b) => b.revenue - a.revenue),
  };
};

const getAdminStats = async (): Promise<AdminDashboardStats> => {
  const [
    totalUsers,
    userRoleGroups,
    totalTurfs,
    totalBookings,
    revenueAgg,
    bookingStatusGroups,
    paidBookings,
  ] = await Promise.all([
    prisma.user.count({ where: { isDeleted: false } }),
    prisma.user.groupBy({
      by: ['role'],
      where: { isDeleted: false },
      _count: { _all: true },
    }),
    prisma.turf.count({ where: { isDeleted: false } }),
    prisma.booking.count(),
    prisma.booking.aggregate({
      where: { paymentStatus: 'PAID' },
      _sum: { totalAmount: true },
    }),
    prisma.booking.groupBy({
      by: ['status'],
      _count: { _all: true },
    }),
    prisma.booking.findMany({
      where: { paymentStatus: 'PAID' },
      select: {
        bookingDate: true,
        paidAt: true,
        totalAmount: true,
      },
      orderBy: { bookingDate: 'asc' },
    }),
  ]);

  const dateRevenueMap = new Map<string, RevenueByDateItem>();
  for (const booking of paidBookings) {
    const dateKey = booking.paidAt
      ? booking.paidAt.toISOString().slice(0, 10)
      : booking.bookingDate;
    const existing = dateRevenueMap.get(dateKey) ?? { date: dateKey, revenue: 0, count: 0 };
    existing.revenue += booking.totalAmount;
    existing.count += 1;
    dateRevenueMap.set(dateKey, existing);
  }

  return {
    totalUsers,
    usersByRole: userRoleGroups.map((group) => ({
      role: group.role,
      count: group._count._all,
    })),
    totalTurfs,
    totalBookings,
    totalRevenue: revenueAgg._sum.totalAmount ?? 0,
    bookingsByStatus: bookingStatusGroups.map((group) => ({
      status: group.status,
      count: group._count._all,
    })),
    revenueByDate: Array.from(dateRevenueMap.values()).sort((a, b) =>
      a.date.localeCompare(b.date),
    ),
  };
};

const getDashboardStats = async (user: AuthUser): Promise<CachedResult<DashboardStats>> => {
  const cacheKey = `dashboard:${user.role}:${user.id}`;
  const cached = appCache.get<DashboardStats>(cacheKey);
  if (cached) {
    return { data: cached, cacheStatus: 'HIT' };
  }

  let stats: DashboardStats;
  if (user.role === 'PLAYER') {
    stats = await getPlayerStats(user.id);
  } else if (user.role === 'OWNER') {
    stats = await getOwnerStats(user.id);
  } else {
    stats = await getAdminStats();
  }

  appCache.set(cacheKey, stats, DASHBOARD_CACHE_TTL_MS);
  return { data: stats, cacheStatus: 'MISS' };
};

const VALID_PAYMENT_STATUSES: PaymentStatus[] = ['UNPAID', 'PAID', 'FAILED'];

const paymentBookingInclude = {
  player: {
    select: {
      id: true,
      name: true,
      email: true,
    },
  },
  turf: {
    select: {
      id: true,
      name: true,
      location: true,
      sportType: true,
    },
  },
} satisfies Prisma.BookingInclude;

type PaymentLedgerItem = Prisma.BookingGetPayload<{ include: typeof paymentBookingInclude }>;

export interface PaymentsResult {
  meta: ResponseMeta;
  data: {
    summary: {
      totalPaidAmount: number;
      totalTransactions: number;
    };
    payments: PaymentLedgerItem[];
  };
}

const getAdminPayments = async (query: PaymentsQuery): Promise<PaymentsResult> => {
  const page = Math.max(Number(query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(query.limit) || 10, 1), 50);
  const skip = (page - 1) * limit;

  const basePaymentCondition: Prisma.BookingWhereInput = {
    OR: [{ stripeSessionId: { not: null } }, { paymentStatus: 'PAID' }],
  };

  const andConditions: Prisma.BookingWhereInput[] = [basePaymentCondition];

  if (query.paymentStatus && VALID_PAYMENT_STATUSES.includes(query.paymentStatus)) {
    andConditions.push({ paymentStatus: query.paymentStatus });
  }

  const trimmedSearch = typeof query.search === 'string' ? query.search.trim() : '';
  if (trimmedSearch.length > 0) {
    andConditions.push({
      OR: [
        { player: { name: { contains: trimmedSearch, mode: 'insensitive' } } },
        { player: { email: { contains: trimmedSearch, mode: 'insensitive' } } },
        { turf: { name: { contains: trimmedSearch, mode: 'insensitive' } } },
      ],
    });
  }

  const where: Prisma.BookingWhereInput = { AND: andConditions };

  const [payments, total, paidSummaryAgg, totalTransactions] = await Promise.all([
    prisma.booking.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
      include: paymentBookingInclude,
    }),
    prisma.booking.count({ where }),
    prisma.booking.aggregate({
      where: { paymentStatus: 'PAID' },
      _sum: { totalAmount: true },
    }),
    prisma.booking.count({ where: basePaymentCondition }),
  ]);

  return {
    meta: {
      page,
      limit,
      total,
      totalPage: Math.ceil(total / limit),
    },
    data: {
      summary: {
        totalPaidAmount: paidSummaryAgg._sum.totalAmount ?? 0,
        totalTransactions,
      },
      payments,
    },
  };
};

export const DashboardService = {
  getDashboardStats,
  getAdminPayments,
};
