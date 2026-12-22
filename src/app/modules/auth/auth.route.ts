import { Router } from 'express';
import authGuard from '../../middlewares/authGuard';
import validateRequest from '../../middlewares/validateRequest';
import { AuthController } from './auth.controller';
import { AuthValidation } from './auth.validation';

const router = Router();

router.post('/signup', validateRequest(AuthValidation.signupSchema), AuthController.signup);
router.post('/login', validateRequest(AuthValidation.loginSchema), AuthController.login);
router.post(
  '/google',
  validateRequest(AuthValidation.googleLoginSchema),
  AuthController.googleLogin,
);
router.get('/me', authGuard('PLAYER', 'OWNER', 'ADMIN'), AuthController.getMe);

export const AuthRoutes = router;
