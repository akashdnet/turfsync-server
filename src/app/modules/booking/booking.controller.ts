import AppError from '../../utils/AppError';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import {
  BookingService,
  type CreateBookingPayload,
  type GetBookingsQuery,
  type GetSlotsQuery,
  type UpdatableBookingStatus,
} from './booking.service';

const getSlots = catchAsync(async (req, res) => {
  const result = await BookingService.getSlots(req.query as unknown as GetSlotsQuery);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Time slots retrieved successfully',
    data: result,
  });
});

const createBooking = catchAsync(async (req, res) => {
  if (!req.user) {
    throw new AppError(401, 'You are not authorized. Please login.');
  }

  const result = await BookingService.createBooking(
    req.user.id,
    req.body as CreateBookingPayload,
  );

  sendResponse(res, {
    statusCode: 201,
    success: true,
    message: 'Booking created. Complete payment via Stripe checkout URL.',
    data: result,
  });
});

const verifyPayment = catchAsync(async (req, res) => {
  if (!req.user) {
    throw new AppError(401, 'You are not authorized. Please login.');
  }

  const { sessionId } = req.body as { sessionId: string };
  const booking = await BookingService.verifyPayment(req.user.id, sessionId);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Payment verified and booking confirmed',
    data: booking,
  });
});

const getMyBookings = catchAsync(async (req, res) => {
  if (!req.user) {
    throw new AppError(401, 'You are not authorized. Please login.');
  }

  const result = await BookingService.getMyBookings(req.user.id, req.query as GetBookingsQuery);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Your bookings retrieved successfully',
    meta: result.meta,
    data: result.data,
  });
});

const getOwnerBookings = catchAsync(async (req, res) => {
  if (!req.user) {
    throw new AppError(401, 'You are not authorized. Please login.');
  }

  const result = await BookingService.getOwnerBookings(req.user.id, req.query as GetBookingsQuery);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Incoming turf bookings retrieved successfully',
    meta: result.meta,
    data: result.data,
  });
});

const getAllBookings = catchAsync(async (req, res) => {
  const result = await BookingService.getAllBookings(req.query as GetBookingsQuery);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'All bookings retrieved successfully',
    meta: result.meta,
    data: result.data,
  });
});

const updateBookingStatus = catchAsync(async (req, res) => {
  if (!req.user) {
    throw new AppError(401, 'You are not authorized. Please login.');
  }

  const { status } = req.body as { status: UpdatableBookingStatus };
  const booking = await BookingService.updateBookingStatus(req.params.id, req.user, status);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Booking status updated successfully',
    data: booking,
  });
});

const deleteBooking = catchAsync(async (req, res) => {
  if (!req.user) {
    throw new AppError(401, 'You are not authorized. Please login.');
  }

  const result = await BookingService.deleteBooking(req.params.id, req.user);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Booking deleted successfully',
    data: result,
  });
});

export const BookingController = {
  getSlots,
  createBooking,
  verifyPayment,
  getMyBookings,
  getOwnerBookings,
  getAllBookings,
  updateBookingStatus,
  deleteBooking,
};
