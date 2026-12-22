import { Router } from 'express';
import authGuard from '../../middlewares/authGuard';
import { authSlidingWindowLimiter } from '../../middlewares/rateLimiter';
import validateRequest from '../../middlewares/validateRequest';
import { AuthController } from './auth.controller';
import { AuthValidation } from './auth.validation';

const router = Router();

router.post(
  '/signup',
  authSlidingWindowLimiter,
  validateRequest(AuthValidation.signupSchema),
  AuthController.signup,
);
router.post(
  '/login',
  authSlidingWindowLimiter,
  validateRequest(AuthValidation.loginSchema),
  AuthController.login,
);
router.post(
  '/google',
  authSlidingWindowLimiter,
  validateRequest(AuthValidation.googleLoginSchema),
  AuthController.googleLogin,
);
router.get('/me', authGuard('PLAYER', 'OWNER', 'ADMIN'), AuthController.getMe);

export const AuthRoutes = router;
