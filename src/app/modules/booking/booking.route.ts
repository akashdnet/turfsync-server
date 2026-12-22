import { Router } from 'express';
import authGuard from '../../middlewares/authGuard';
import { bookingSlidingWindowLimiter } from '../../middlewares/rateLimiter';
import validateRequest from '../../middlewares/validateRequest';
import { BookingController } from './booking.controller';
import { BookingValidation } from './booking.validation';

const router = Router();

// Register static routes before /:id so Express does not treat them as booking UUIDs.
router.get('/slots', validateRequest(BookingValidation.getSlotsQuerySchema), BookingController.getSlots);

router.post(
  '/verify-payment',
  authGuard('PLAYER'),
  validateRequest(BookingValidation.verifyPaymentSchema),
  BookingController.verifyPayment,
);

router.get(
  '/my',
  authGuard('PLAYER'),
  validateRequest(BookingValidation.getBookingsQuerySchema),
  BookingController.getMyBookings,
);

router.get(
  '/owner',
  authGuard('OWNER'),
  validateRequest(BookingValidation.getBookingsQuerySchema),
  BookingController.getOwnerBookings,
);

router.post(
  '/',
  authGuard('PLAYER'),
  bookingSlidingWindowLimiter,
  validateRequest(BookingValidation.createBookingSchema),
  BookingController.createBooking,
);

router.get(
  '/',
  authGuard('ADMIN'),
  validateRequest(BookingValidation.getBookingsQuerySchema),
  BookingController.getAllBookings,
);

router.patch(
  '/:id/status',
  authGuard('PLAYER', 'OWNER', 'ADMIN'),
  validateRequest(BookingValidation.updateBookingStatusSchema),
  BookingController.updateBookingStatus,
);

router.delete(
  '/:id',
  authGuard('PLAYER', 'ADMIN'),
  validateRequest(BookingValidation.bookingIdParamSchema),
  BookingController.deleteBooking,
);

export const BookingRoutes = router;
