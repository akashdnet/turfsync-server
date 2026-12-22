import { z } from 'zod';
import { VALID_TIME_SLOTS } from '../../../types';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const isValidCalendarDate = (dateStr: string): boolean => {
  if (!DATE_REGEX.test(dateStr)) {
    return false;
  }
  const [year, month, day] = dateStr.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
};

const getTodayUtc = (): string => new Date().toISOString().slice(0, 10);

const dateFormatSchema = z
  .string({ required_error: 'Date is required' })
  .regex(DATE_REGEX, 'Date must be in YYYY-MM-DD format')
  .refine(isValidCalendarDate, 'Please provide a valid calendar date');

const futureOrTodayDateSchema = dateFormatSchema.refine(
  (value) => value >= getTodayUtc(),
  'Booking date cannot be in the past',
);

const timeSlotSchema = z.enum(VALID_TIME_SLOTS, {
  errorMap: () => ({ message: 'Invalid time slot. Must be between 06:00-07:00 and 22:00-23:00.' }),
});

const getSlotsQuerySchema = z.object({
  query: z.object({
    turfId: z.string({ required_error: 'turfId is required' }).uuid('Invalid turf ID format'),
    date: dateFormatSchema,
  }),
});

const createBookingSchema = z.object({
  body: z.object({
    turfId: z.string({ required_error: 'turfId is required' }).uuid('Invalid turf ID format'),
    bookingDate: futureOrTodayDateSchema,
    timeSlot: timeSlotSchema,
  }),
});

const verifyPaymentSchema = z.object({
  body: z.object({
    sessionId: z
      .string({ required_error: 'Stripe sessionId is required' })
      .trim()
      .min(1, 'Stripe sessionId is required'),
  }),
});

const updateBookingStatusSchema = z.object({
  params: z.object({
    id: z.string({ required_error: 'Booking ID is required' }).uuid('Invalid booking ID format'),
  }),
  body: z.object({
    status: z.enum(['APPROVED', 'COMPLETED', 'CANCELLED'], {
      required_error: 'Status is required',
    }),
  }),
});

const getBookingsQuerySchema = z.object({
  query: z.object({
    status: z.enum(['PENDING', 'PAID', 'APPROVED', 'COMPLETED', 'CANCELLED']).optional(),
    paymentStatus: z.enum(['UNPAID', 'PAID', 'FAILED']).optional(),
    page: z.coerce.number().int().min(1, 'Page must be at least 1').optional().default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1, 'Limit must be at least 1')
      .max(50, 'Limit must be at most 50')
      .optional()
      .default(10),
  }),
});

const bookingIdParamSchema = z.object({
  params: z.object({
    id: z.string({ required_error: 'Booking ID is required' }).uuid('Invalid booking ID format'),
  }),
});

export const BookingValidation = {
  getSlotsQuerySchema,
  createBookingSchema,
  verifyPaymentSchema,
  updateBookingStatusSchema,
  getBookingsQuerySchema,
  bookingIdParamSchema,
};
