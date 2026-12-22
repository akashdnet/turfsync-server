import Stripe from 'stripe';
import AppError from './AppError';

let stripeInstance: Stripe | null = null;

// Lazily initialize Stripe so the server can boot even if STRIPE_SECRET_KEY
// is configured later or missing in non-payment routes/tests.
export const getStripe = (): Stripe => {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey || secretKey.trim().length === 0) {
    throw new AppError(500, 'STRIPE_SECRET_KEY is not configured.');
  }

  if (!stripeInstance) {
    stripeInstance = new Stripe(secretKey);
  }

  return stripeInstance;
};
