import type { BookingStatus, PaymentStatus, Prisma } from '@prisma/client';
import { VALID_TIME_SLOTS, type AuthUser, type TimeSlot } from '../../../types';
import AppError from '../../utils/AppError';
import { appCache } from '../../utils/cache';
import prisma from '../../utils/prisma';
import type { ResponseMeta } from '../../utils/sendResponse';
import { getStripe } from '../../utils/stripe';

const invalidateDashboardCaches = (): void => {
  appCache.invalidateByPrefix('dashboard:');
};

const PENDING_HOLD_MINUTES = 15;
const CONFIRMED_STATUSES: BookingStatus[] = ['PAID', 'APPROVED', 'COMPLETED'];

export interface GetSlotsQuery {
  turfId: string;
  date: string;
}

export interface SlotsResult {
  allSlots: readonly TimeSlot[];
  bookedSlots: string[];
  availableSlots: TimeSlot[];
}

export interface CreateBookingPayload {
  turfId: string;
  bookingDate: string;
  timeSlot: TimeSlot;
}

export interface GetBookingsQuery {
  status?: BookingStatus;
  paymentStatus?: PaymentStatus;
  page?: number | string;
  limit?: number | string;
}

export type UpdatableBookingStatus = 'APPROVED' | 'COMPLETED' | 'CANCELLED';

export interface PaginatedResult<T> {
  meta: ResponseMeta;
  data: T[];
}

const buildActiveSlotWhere = (
  turfId: string,
  bookingDate: string,
  timeSlot?: string,
): Prisma.BookingWhereInput => {
  const holdCutoff = new Date(Date.now() - PENDING_HOLD_MINUTES * 60 * 1000);

  return {
    turfId,
    bookingDate,
    ...(timeSlot ? { timeSlot } : {}),
    OR: [
      { status: { in: CONFIRMED_STATUSES } },
      { status: 'PENDING', createdAt: { gte: holdCutoff } },
    ],
  };
};

const getSlots = async (query: GetSlotsQuery): Promise<SlotsResult> => {
  const turf = await prisma.turf.findFirst({
    where: { id: query.turfId, isDeleted: false },
    select: { id: true },
  });

  if (!turf) {
    throw new AppError(404, 'Turf not found.');
  }

  const activeBookings = await prisma.booking.findMany({
    where: buildActiveSlotWhere(query.turfId, query.date),
    select: { timeSlot: true },
  });

  const bookedSet = new Set<string>(activeBookings.map((b) => b.timeSlot));
  const bookedSlots = VALID_TIME_SLOTS.filter((slot) => bookedSet.has(slot));
  const availableSlots = VALID_TIME_SLOTS.filter((slot) => !bookedSet.has(slot));

  return {
    allSlots: VALID_TIME_SLOTS,
    bookedSlots,
    availableSlots,
  };
};

const bookingCreateInclude = {
  turf: {
    select: {
      id: true,
      name: true,
      location: true,
      sportType: true,
      imageUrl: true,
    },
  },
} satisfies Prisma.BookingInclude;

type BookingWithTurfSummary = Prisma.BookingGetPayload<{ include: typeof bookingCreateInclude }>;

export interface CreateBookingResult {
  booking: BookingWithTurfSummary;
  checkoutUrl: string | null;
}

const createBooking = async (
  playerId: string,
  payload: CreateBookingPayload,
): Promise<CreateBookingResult> => {
  const clientUrl = (process.env.CLIENT_URL || 'http://localhost:3000').replace(/\/$/, '');

  // Keep slot conflict check, booking creation, and Stripe session creation atomic
  // so failed Stripe calls roll back the PENDING hold and concurrent requests cannot double-book.
  const result = await prisma.$transaction(
    async (tx) => {
      const turf = await tx.turf.findFirst({
        where: {
          id: payload.turfId,
          isDeleted: false,
          isActive: true,
        },
        select: {
          id: true,
          name: true,
          pricePerHour: true,
        },
      });

      if (!turf) {
        throw new AppError(404, 'Turf not found or unavailable.');
      }

      const conflictingBooking = await tx.booking.findFirst({
        where: buildActiveSlotWhere(payload.turfId, payload.bookingDate, payload.timeSlot),
        select: { id: true },
      });

      if (conflictingBooking) {
        throw new AppError(409, 'This time slot is already booked or reserved.');
      }

      // Server always calculates totalAmount from the database price.
      const totalAmount = turf.pricePerHour;

      const pendingBooking = await tx.booking.create({
        data: {
          turfId: turf.id,
          playerId,
          bookingDate: payload.bookingDate,
          timeSlot: payload.timeSlot,
          totalAmount,
          status: 'PENDING',
          paymentStatus: 'UNPAID',
        },
        select: { id: true },
      });

      const stripe = getStripe();
      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        payment_method_types: ['card'],
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: 'bdt',
              unit_amount: totalAmount * 100,
              product_data: {
                name: `${turf.name} — ${payload.bookingDate} (${payload.timeSlot})`,
              },
            },
          },
        ],
        success_url: `${clientUrl}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${clientUrl}/payment/cancel?booking_id=${pendingBooking.id}`,
        metadata: {
          bookingId: pendingBooking.id,
          playerId,
          turfId: turf.id,
        },
      });

      const booking = await tx.booking.update({
        where: { id: pendingBooking.id },
        data: { stripeSessionId: session.id },
        include: bookingCreateInclude,
      });

      return {
        booking,
        checkoutUrl: session.url,
      };
    },
    { timeout: 15000 },
  );

  invalidateDashboardCaches();
  return result;
};

const verifyPayment = async (
  playerId: string,
  sessionId: string,
): Promise<BookingWithTurfSummary> => {
  const stripe = getStripe();

  let session;
  try {
    session = await stripe.checkout.sessions.retrieve(sessionId);
  } catch {
    throw new AppError(400, 'Invalid or expired Stripe session ID.');
  }

  // Always verify payment state directly with Stripe rather than trusting client callbacks.
  if (session.payment_status !== 'paid') {
    throw new AppError(400, 'Payment has not been completed for this session.');
  }

  const booking = await prisma.booking.findUnique({
    where: { stripeSessionId: sessionId },
    include: bookingCreateInclude,
  });

  if (!booking) {
    throw new AppError(404, 'Booking not found for this payment session.');
  }

  if (booking.playerId !== playerId) {
    throw new AppError(403, 'You are not authorized to verify this booking payment.');
  }

  // Idempotent return if this session was already verified and processed.
  if (CONFIRMED_STATUSES.includes(booking.status)) {
    return booking;
  }

  const updatedBooking = await prisma.$transaction(async (tx) => {
    const conflictingConfirmed = await tx.booking.findFirst({
      where: {
        id: { not: booking.id },
        turfId: booking.turfId,
        bookingDate: booking.bookingDate,
        timeSlot: booking.timeSlot,
        status: { in: CONFIRMED_STATUSES },
      },
      select: { id: true },
    });

    if (conflictingConfirmed) {
      throw new AppError(409, 'This time slot has already been confirmed by another booking.');
    }

    return tx.booking.update({
      where: { id: booking.id },
      data: {
        status: 'PAID',
        paymentStatus: 'PAID',
        paidAt: new Date(),
      },
      include: bookingCreateInclude,
    });
  });

  invalidateDashboardCaches();
  return updatedBooking;
};

const parsePagination = (query: GetBookingsQuery): { page: number; limit: number; skip: number } => {
  const page = Math.max(Number(query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(query.limit) || 10, 1), 50);
  return { page, limit, skip: (page - 1) * limit };
};

const buildBookingFilterWhere = (
  query: GetBookingsQuery,
  baseWhere: Prisma.BookingWhereInput,
): Prisma.BookingWhereInput => ({
  ...baseWhere,
  ...(query.status ? { status: query.status } : {}),
  ...(query.paymentStatus ? { paymentStatus: query.paymentStatus } : {}),
});

const getMyBookings = async (
  playerId: string,
  query: GetBookingsQuery,
): Promise<PaginatedResult<BookingWithTurfSummary>> => {
  const { page, limit, skip } = parsePagination(query);
  const where = buildBookingFilterWhere(query, { playerId });

  const [data, total] = await Promise.all([
    prisma.booking.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
      include: bookingCreateInclude,
    }),
    prisma.booking.count({ where }),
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

const ownerBookingInclude = {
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
    },
  },
} satisfies Prisma.BookingInclude;

type OwnerBookingView = Prisma.BookingGetPayload<{ include: typeof ownerBookingInclude }>;

const getOwnerBookings = async (
  ownerId: string,
  query: GetBookingsQuery,
): Promise<PaginatedResult<OwnerBookingView>> => {
  const { page, limit, skip } = parsePagination(query);
  const where = buildBookingFilterWhere(query, {
    turf: { ownerId },
  });

  const [data, total] = await Promise.all([
    prisma.booking.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
      include: ownerBookingInclude,
    }),
    prisma.booking.count({ where }),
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

const adminBookingInclude = {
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
      ownerId: true,
    },
  },
} satisfies Prisma.BookingInclude;

type AdminBookingView = Prisma.BookingGetPayload<{ include: typeof adminBookingInclude }>;

const getAllBookings = async (
  query: GetBookingsQuery,
): Promise<PaginatedResult<AdminBookingView>> => {
  const { page, limit, skip } = parsePagination(query);
  const where = buildBookingFilterWhere(query, {});

  const [data, total] = await Promise.all([
    prisma.booking.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
      include: adminBookingInclude,
    }),
    prisma.booking.count({ where }),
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

const isValidOwnerOrAdminTransition = (
  currentStatus: BookingStatus,
  nextStatus: UpdatableBookingStatus,
): boolean => {
  if (nextStatus === 'APPROVED') {
    return currentStatus === 'PAID';
  }
  if (nextStatus === 'COMPLETED') {
    return currentStatus === 'APPROVED';
  }
  if (nextStatus === 'CANCELLED') {
    return ['PENDING', 'PAID', 'APPROVED'].includes(currentStatus);
  }
  return false;
};

const updateBookingStatus = async (
  bookingId: string,
  user: AuthUser,
  nextStatus: UpdatableBookingStatus,
): Promise<AdminBookingView> => {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: {
      id: true,
      playerId: true,
      status: true,
      turf: {
        select: { ownerId: true },
      },
    },
  });

  if (!booking) {
    throw new AppError(404, 'Booking not found.');
  }

  if (user.role === 'PLAYER') {
    if (booking.playerId !== user.id) {
      throw new AppError(403, 'You can only cancel your own bookings.');
    }
    if (nextStatus !== 'CANCELLED') {
      throw new AppError(403, 'Players can only cancel their bookings.');
    }
    if (booking.status !== 'PENDING' && booking.status !== 'PAID') {
      throw new AppError(
        400,
        `Cannot cancel a booking with status ${booking.status}.`,
      );
    }
  } else if (user.role === 'OWNER') {
    if (booking.turf.ownerId !== user.id) {
      throw new AppError(403, 'You can only manage bookings for your own turfs.');
    }
    if (!isValidOwnerOrAdminTransition(booking.status, nextStatus)) {
      throw new AppError(
        400,
        `Invalid status transition from ${booking.status} to ${nextStatus}.`,
      );
    }
  } else {
    if (!isValidOwnerOrAdminTransition(booking.status, nextStatus)) {
      throw new AppError(
        400,
        `Invalid status transition from ${booking.status} to ${nextStatus}.`,
      );
    }
  }

  const updatedBooking = await prisma.booking.update({
    where: { id: bookingId },
    data: { status: nextStatus },
    include: adminBookingInclude,
  });

  invalidateDashboardCaches();
  return updatedBooking;
};

const deleteBooking = async (bookingId: string, user: AuthUser): Promise<{ id: string }> => {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: {
      id: true,
      playerId: true,
      status: true,
    },
  });

  if (!booking) {
    throw new AppError(404, 'Booking not found.');
  }

  if (user.role === 'PLAYER' && booking.playerId !== user.id) {
    throw new AppError(403, 'You can only delete your own bookings.');
  }

  if (booking.status !== 'PENDING' && booking.status !== 'CANCELLED') {
    throw new AppError(
      400,
      'Only PENDING or CANCELLED bookings can be deleted.',
    );
  }

  await prisma.booking.delete({ where: { id: bookingId } });
  invalidateDashboardCaches();
  return { id: bookingId };
};

export const BookingService = {
  getSlots,
  createBooking,
  verifyPayment,
  getMyBookings,
  getOwnerBookings,
  getAllBookings,
  updateBookingStatus,
  deleteBooking,
};
